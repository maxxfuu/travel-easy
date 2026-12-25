import { distanceKm } from "./geo"
import type { MealTime } from "./meal-guess"
import type { Place, TravelLeg, TravelStep } from "./types"
import { getLang, msg, t, tr } from "./i18n"

/**
 * Finds the best order to visit a day's stops, with meals at sensible times, and how to travel between them.
 * Walking and cycling times come from OSRM and public transport from Transitous. Both are free community
 * services over open data, so requests go out one at a time and answers are cached.
 */
const STREET_API = "https://routing.openstreetmap.de/routed"
const TRANSIT_API = "https://api.transitous.org/api/v5/plan"
const REQUEST_GAP_MS = 1200
/** Below this, walking is used without looking up trains. */
const SHORT_WALK_MIN = 15
/** Finding and parking a (shared) bike. */
const BIKE_PARKING_MIN = 5
const MAX_BIKE_MIN = 45
/** Up to this many pairs are looked up for real; beyond it, estimates pick the order. */
const MAX_PAIRS = 15
export const MAX_ROUTE_STOPS = 12

export type RoutePlan = {
  order: Place[]
  legs: TravelLeg[]
  /** Rough arrival at each stop, in minutes after midnight. */
  arrivals: number[]
  minutes: number
  currentMinutes: number
  /** The stops were already in the best order found. */
  unchanged: boolean
}

type Itinerary = {
  duration: number
  legs: {
    mode: string
    duration: number
    from: { name: string }
    to: { name: string }
    headsign?: string
    routeShortName?: string
    routeLongName?: string
    agencyName?: string
  }[]
}

/** Operators whose names the timetable only gives in Japanese. */
const OPERATORS: [string, string][] = [
  ["京阪", "Keihan Railway"],
  ["阪急", "Hankyu Railway"],
  ["阪神", "Hanshin Railway"],
  ["近畿日本", "Kintetsu Railway"],
  ["近鉄", "Kintetsu Railway"],
  ["南海", "Nankai Railway"],
  ["京都市", "Kyoto City Subway/Bus"],
  ["叡山", "Eizan Railway"],
  ["京福", "Randen (Keifuku) tram"],
  ["東京都交通局", "Toei"],
  ["東京地下鉄", "Tokyo Metro"],
]

const titleCase = (s: string) =>
  s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s\-(])\p{L}/gu, (m) => m.toUpperCase()) : s

function modeOf(mode: string): TravelStep["mode"] {
  if (mode === "WALK") return "walk"
  if (/BUS|COACH/.test(mode)) return "bus"
  if (/FERRY/.test(mode)) return "ferry"
  if (/TRAM|FUNICULAR|AERIAL|CABLE/.test(mode)) return "tram"
  if (/SUBWAY|METRO/.test(mode)) return "subway"
  return /AIRPLANE/.test(mode) ? "flight" : "train"
}

function lineName(leg: Itinerary["legs"][number], mode: string): string {
  if (leg.routeLongName) return leg.routeLongName
  const agency = leg.agencyName ?? ""
  const operator = OPERATORS.find(([jp]) => agency.includes(jp))?.[1] ?? agency
  // Some feeds put internal trip numbers ("16116004") or Japanese service names here.
  const short = leg.routeShortName ?? ""
  const usable = /^[\x20-\x7e]+$/.test(short) && !/^\d{5,}$/.test(short)
  return [operator, usable ? short : mode].filter(Boolean).join(" ")
}

const toStep = (leg: Itinerary["legs"][number]): TravelStep => {
  const mode = modeOf(leg.mode)
  const minutes = Math.max(1, Math.round(leg.duration / 60))
  const to = leg.to.name === "END" ? undefined : titleCase(leg.to.name)
  if (mode === "walk") return { mode, minutes, to }
  return {
    mode,
    minutes,
    line: lineName(leg, mode),
    from: titleCase(leg.from.name),
    to,
    toward: leg.headsign ? titleCase(leg.headsign) : undefined,
  }
}

const isoDate = (d: Date) => d.toISOString().slice(0, 10)
const addDays = (iso: string, n: number) => isoDate(new Date(Date.parse(`${iso}T00:00:00Z`) + n * 86_400_000))

/** 10:00 at the place on `date`, using its longitude to approximate the time zone. */
function midMorning(date: string, lng: number) {
  const utc = Date.parse(`${date}T10:00:00Z`) - Math.round(lng / 15) * 3_600_000
  return new Date(utc).toISOString()
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const onAbort = () => {
      clearTimeout(t)
      reject(signal.reason)
    }
    const t = setTimeout(() => {
      signal.removeEventListener("abort", onAbort)
      resolve()
    }, ms)
    signal.addEventListener("abort", onAbort, { once: true })
  })

let lastRequest = 0
const cache = new Map<string, Itinerary | null>()

async function fetchTransit(a: Place, b: Place, date: string, signal: AbortSignal): Promise<Itinerary | null> {
  const params = new URLSearchParams({
    fromPlace: `${a.lat},${a.lng}`,
    toPlace: `${b.lat},${b.lng}`,
    time: midMorning(date, a.lng),
    numItineraries: "3",
    maxPreTransitTime: "2400",
    maxPostTransitTime: "2400",
    language: "en",
  })
  const key = params.toString()
  const hit = cache.get(key)
  if (hit !== undefined) return hit

  for (let attempt = 0; ; attempt++) {
    await sleep(Math.max(0, lastRequest + REQUEST_GAP_MS - Date.now()), signal)
    lastRequest = Date.now()
    const res = await fetch(`${TRANSIT_API}?${params}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(20_000)]) })
    if (res.status === 429 && attempt < 2) {
      await sleep(3000 * (attempt + 1), signal)
      continue
    }
    // Too far ahead: no timetable has that day yet.
    if (res.status === 400 && (await res.text()).includes("timetable window")) {
      cache.set(key, null)
      return null
    }
    if (!res.ok) throw new Error(msg("The timetable service is busy. Try again in a minute."))
    const { itineraries } = (await res.json()) as { itineraries: Itinerary[] }
    const rides = itineraries.filter((it) => it.legs.some((l) => l.mode !== "WALK"))
    const best = rides.reduce<Itinerary | null>((m, it) => (!m || it.duration < m.duration ? it : m), null)
    cache.set(key, best)
    return best
  }
}

/** Timetables are only published some weeks ahead, so fall back to the same weekday in the coming week. */
async function transit(a: Place, b: Place, date: string, tomorrow: string, signal: AbortSignal) {
  const found = await fetchTransit(a, b, date, signal)
  const daysAhead = Math.round((Date.parse(date) - Date.parse(tomorrow)) / 86_400_000)
  if (found || daysAhead < 7) return found
  return fetchTransit(a, b, addDays(tomorrow, daysAhead % 7), signal)
}

const streetCache = new Map<string, number[][]>()

/** Minutes on foot or by bike between every pair, estimated from distance where no path is known. */
async function streetMinutes(stops: Place[], mode: "foot" | "bike", signal: AbortSignal): Promise<number[][]> {
  const kmh = mode === "foot" ? 4.5 : 14
  const estimate = stops.map((a) => stops.map((b) => (distanceKm(a, b) * 1.3 * 60) / kmh))
  const url = `${STREET_API}-${mode}/table/v1/driving/${stops.map((p) => `${p.lng},${p.lat}`).join(";")}?annotations=duration`
  const hit = streetCache.get(url)
  if (hit) return hit
  try {
    const res = await fetch(url, { signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]) })
    if (!res.ok) return estimate
    const { durations } = (await res.json()) as { durations: (number | null)[][] }
    const minutes = estimate.map((row, i) => row.map((e, j) => (durations[i][j] === null ? e : durations[i][j]! / 60)))
    streetCache.set(url, minutes)
    return minutes
  } catch {
    signal.throwIfAborted()
    return estimate
  }
}

/** What a stop is, as far as the shape of the day goes. */
export type StopKind = "stay" | "sight" | "night" | MealTime

/** Typical time spent, in minutes. */
const DURATION: Record<StopKind, number> = { stay: 0, sight: 75, breakfast: 45, lunch: 60, dinner: 90, night: 120 }
const TYPICAL_LEG = 20
const LUNCH: [number, number] = [11 * 60 + 15, 13 * 60 + 30]
const DINNER_FROM = 17 * 60 + 30
const NIGHT_FROM = 20 * 60 + 30
/** Cost of a meal at the wrong end of the day: more than any detour. */
const WRONG_ORDER = 1000

const dayStart = (kinds: StopKind[]) => (kinds.includes("breakfast") ? 8 * 60 : 9 * 60 + 30)

/**
 * How badly visiting `next` after the stops in `visited` (a bit set) fits the day, in minutes of
 * travel it would be worth to avoid. Breakfast comes before anything else, dinner after everything
 * else but a night out, and lunch as near midday as the number of stops allows.
 */
export function mealPenalty(kinds: StopKind[], visited: number, next: number): number {
  const kind = kinds[next]
  const has = (i: number) => (visited & (1 << i)) !== 0
  if (kind === "breakfast") return kinds.some((k, i) => has(i) && k !== "stay" && k !== "breakfast") ? WRONG_ORDER : 0
  if (kind === "dinner" || kind === "night")
    return kinds.some((k, i) => !has(i) && i !== next && k !== "stay" && k !== "night" && !(kind === "dinner" && k === "dinner")) ? WRONG_ORDER : 0
  if (kind !== "lunch") return 0
  const clock = kinds.reduce((t, k, i) => (has(i) ? t + DURATION[k] + TYPICAL_LEG : t), dayStart(kinds))
  return Math.max(0, LUNCH[0] - clock, clock - LUNCH[1])
}

/** Cheapest path through every stop (exact, by dynamic programming over visited sets). */
export function bestOrder(cost: number[][], kinds: StopKind[], fixedStart: boolean, fixedEnd: boolean): number[] {
  const n = cost.length
  const full = (1 << n) - 1
  const best = Array.from({ length: 1 << n }, () => Array<number>(n).fill(Infinity))
  const prev = Array.from({ length: 1 << n }, () => Array<number>(n).fill(-1))
  for (let i = 0; i < n; i++) {
    if ((fixedStart && i !== 0) || (fixedEnd && i === n - 1 && n > 1)) continue
    best[1 << i][i] = mealPenalty(kinds, 0, i)
  }
  for (let set = 1; set <= full; set++) {
    for (let next = 0; next < n; next++) {
      if (set & (1 << next)) continue
      const to = set | (1 << next)
      if (fixedEnd && next === n - 1 && to !== full) continue
      const penalty = mealPenalty(kinds, set, next)
      for (let last = 0; last < n; last++) {
        const total = best[set][last] + cost[last][next] + penalty
        if (total < best[to][next]) {
          best[to][next] = total
          prev[to][next] = last
        }
      }
    }
  }
  let last = best[full].indexOf(Math.min(...best[full]))
  const order: number[] = []
  for (let set = full; last !== -1; ) {
    order.unshift(last)
    const p = prev[set][last]
    set &= ~(1 << last)
    last = p
  }
  return order
}

/** Whether two stops could ever be visited back to back, e.g. not breakfast and dinner with sights to see between. */
export function canBeAdjacent(kinds: StopKind[], i: number, j: number): boolean {
  const phase = (k: number) => {
    if (kinds[k] === "stay") return k === 0 ? -1 : k === kinds.length - 1 ? 4 : null
    return kinds[k] === "breakfast" ? 0 : kinds[k] === "dinner" ? 2 : kinds[k] === "night" ? 3 : 1
  }
  const a = phase(i)
  const b = phase(j)
  if (a === null || b === null) return true
  return !kinds.some((_, k) => {
    const p = phase(k)
    return p !== null && p > Math.min(a, b) && p < Math.max(a, b)
  })
}

/** Rough arrival times (minutes after midnight), waiting for lunch, dinner and the night where needed. */
export function arrivalTimes(kinds: StopKind[], legMinutes: number[]): number[] {
  let clock = dayStart(kinds)
  return kinds.map((kind, i) => {
    if (i > 0) clock += legMinutes[i - 1]
    if (kind === "lunch") clock = Math.max(clock, LUNCH[0])
    if (kind === "dinner") clock = Math.max(clock, DINNER_FROM)
    if (kind === "night") clock = Math.max(clock, NIGHT_FROM)
    const at = clock
    clock += DURATION[kind]
    return at
  })
}

/** Looks up how to get from one stop to another. `walk` and `ride` are the minutes between all of them. */
async function legFinder(stops: Place[], { date, bikes, signal }: { date: string; bikes: boolean; signal: AbortSignal }) {
  const tomorrow = addDays(isoDate(new Date()), 1)
  const travelDate = date > tomorrow ? date : tomorrow
  const [walk, ride] = await Promise.all([streetMinutes(stops, "foot", signal), streetMinutes(stops, "bike", signal)])

  /** The quickest way from stop i to stop j, with the slower ones listed alongside. */
  const legBetween = async (i: number, j: number): Promise<TravelLeg> => {
    const ids = { fromId: stops[i].id, toId: stops[j].id }
    const walkMin = Math.max(1, Math.round(walk[i][j]))
    const onFoot: TravelLeg = { ...ids, minutes: walkMin, steps: [{ mode: "walk", minutes: walkMin }] }
    if (walkMin <= SHORT_WALK_MIN) return onFoot

    const options: { mode: "walk" | "bike" | "transit"; leg: TravelLeg }[] = [{ mode: "walk", leg: onFoot }]
    const bikeMin = Math.round(ride[i][j]) + BIKE_PARKING_MIN
    if (bikes && bikeMin <= MAX_BIKE_MIN) {
      options.push({ mode: "bike", leg: { ...ids, minutes: bikeMin, steps: [{ mode: "bike", minutes: bikeMin, line: "Bike" }] } })
    }
    const trip = await transit(stops[i], stops[j], travelDate, tomorrow, signal)
    if (trip) {
      // Zero-length walks at either end are just the platform.
      const steps = trip.legs.filter((l) => l.mode !== "WALK" || l.duration >= 60).map(toStep)
      options.push({ mode: "transit", leg: { ...ids, minutes: Math.round(trip.duration / 60), steps } })
    }
    options.sort((a, b) => a.leg.minutes - b.leg.minutes)
    const [quickest, ...rest] = options
    return {
      ...quickest.leg,
      ...(trip ? {} : { noTransit: true }),
      others: rest.map((o) => ({ mode: o.mode, minutes: o.leg.minutes })),
    }
  }
  return { walk, ride, legBetween }
}

/** How to get around on a day whose order is right already. */
export async function legsInOrder(stops: Place[], options: { date: string; bikes: boolean; signal: AbortSignal }): Promise<TravelLeg[]> {
  const { legBetween } = await legFinder(stops, options)
  const legs: TravelLeg[] = []
  for (let i = 1; i < stops.length; i++) legs.push(await legBetween(i - 1, i))
  return legs
}

export async function planRoute(
  stops: Place[],
  {
    date,
    kinds,
    bikes,
    signal,
    onProgress,
  }: { date: string; kinds: StopKind[]; bikes: boolean; signal: AbortSignal; onProgress: (message: string) => void },
): Promise<RoutePlan> {
  onProgress(msg("Working out walking and cycling times…"))
  const n = stops.length
  const { walk, ride, legBetween } = await legFinder(stops, { date, bikes, signal })

  const street = (i: number, j: number) => (bikes ? Math.min(walk[i][j], ride[i][j] + BIKE_PARKING_MIN) : walk[i][j])
  const pairs: [number, number][] = []
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (walk[i][j] > SHORT_WALK_MIN && canBeAdjacent(kinds, i, j)) pairs.push([i, j])

  // Trips take about as long in both directions, so one lookup per pair is enough to choose the order.
  const cost = walk.map((row, i) =>
    row.map((w, j) => (w <= SHORT_WALK_MIN ? w : Math.min(street(i, j), 15 + (distanceKm(stops[i], stops[j]) * 60) / 30))),
  )
  if (n > 2 && pairs.length <= MAX_PAIRS) {
    for (const [k, [i, j]] of pairs.entries()) {
      onProgress(t("Comparing trains, subways and buses… {i} of {n}", { i: k + 1, n: pairs.length }))
      cost[i][j] = cost[j][i] = (await legBetween(i, j)).minutes
    }
  }

  onProgress(msg("Fitting the day together…"))
  const legsFor = async (order: number[]) => {
    const legs: TravelLeg[] = []
    for (let k = 1; k < order.length; k++) legs.push(await legBetween(order[k - 1], order[k]))
    const minutes = legs.reduce((sum, l) => sum + l.minutes, 0)
    let visited = 0
    let penalty = 0
    for (const i of order) {
      penalty += mealPenalty(kinds, visited, i)
      visited |= 1 << i
    }
    return { order, legs, minutes, score: minutes + penalty }
  }
  const current = await legsFor(stops.map((_, i) => i))
  const candidate = await legsFor(bestOrder(cost, kinds, kinds[0] === "stay", n > 1 && kinds[n - 1] === "stay"))
  // Compare real directions, so the suggestion is never worse than what's already planned.
  const chosen = candidate.score < current.score ? candidate : current
  return {
    order: chosen.order.map((i) => stops[i]),
    legs: chosen.legs,
    arrivals: arrivalTimes(chosen.order.map((i) => kinds[i]), chosen.legs.map((l) => l.minutes)),
    minutes: chosen.minutes,
    currentMinutes: current.minutes,
    unchanged: chosen === current,
  }
}

/** 750 → "12:30", rounded to a quarter of an hour because it's only an estimate. */
export function formatClock(min: number) {
  const t = Math.round(min / 15) * 15
  return `${Math.floor(t / 60) % 24}:${String(t % 60).padStart(2, "0")}`
}

const OTHER_LABEL = { walk: "walk {time}", bike: "bike {time}", transit: "public transport {time}" } as const
/** "Or walk 41 min, bike 17 min" */
export const describeOthers = (leg: TravelLeg) =>
  leg.others?.length ? t("Or {ways}", { ways: leg.others.map((o) => t(OTHER_LABEL[o.mode], { time: formatMinutes(o.minutes) })).join(t(", ")) }) : null

export function formatMinutes(min: number) {
  if (min < 60) return t("{n} min", { n: min })
  return t(min % 60 ? "{h} h {n} min" : "{h} h", { h: Math.floor(min / 60), n: min % 60 })
}

/** Line names are proper names, but some end in what kind of transport it is, like "Toei bus". */
const showLine = (line = "") =>
  getLang() !== "en" ? line.replace(/(^| )(Bike|train|subway|tram|bus|ferry|flight)$/, (_, gap: string, kind: string) => gap + tr(kind)) : line

/** "Keihan Railway train → JR Nara Line", or "Walk". */
export const legSummary = (leg: TravelLeg) =>
  leg.steps
    .filter((s) => s.mode !== "walk")
    .map((s) => showLine(s.line))
    .join(" → ") || t("Walk")

export function describeStep(s: TravelStep) {
  if (s.mode === "bike") return t("Cycle {time}, including parking", { time: formatMinutes(s.minutes) })
  if (s.mode === "walk") return s.to ? t("Walk {time} to {place}", { time: formatMinutes(s.minutes), place: s.to }) : t("Walk {time}", { time: formatMinutes(s.minutes) })
  const values = { line: showLine(s.line), from: s.from ?? "", to: s.to ?? t("your stop"), time: formatMinutes(s.minutes) }
  return s.toward && s.toward !== s.to
    ? t("{line} (toward {toward}): {from} to {to}, {time}", { ...values, toward: s.toward })
    : t("{line}: {from} to {to}, {time}", values)
}

/** The same trip in Google Maps, which also knows buses and live times. */
export const directionsUrl = (a: Place, b: Place, leg: TravelLeg) =>
  `https://www.google.com/maps/dir/?api=1&origin=${a.lat},${a.lng}&destination=${b.lat},${b.lng}&travelmode=${
    leg.steps[0].mode === "bike" ? "bicycling" : leg.noTransit || leg.steps.some((s) => s.mode !== "walk") ? "transit" : "walking"
  }`
