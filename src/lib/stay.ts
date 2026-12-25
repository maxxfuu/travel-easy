import { distanceKm } from "./geo"
import { areaAt, type Nearby, placesNear, useGeoapify } from "./geoapify"
import { isFoodCategory } from "./meals"
import type { Deal } from "./hotels"
import { groupByBase, middleOf, sharedDates, splitWide, widthOf } from "./stay-bases"
import type { Candidate, Category, Day, Place } from "./types"
import { count, dayName, getLang, msg, t, tr, type Message } from "./i18n"

/**
 * Suggests areas to stay in, from where the saved places are and when they're planned.
 * Stations, stays and area names are OpenStreetMap data, through Geoapify when there is a key.
 * Photon needs none, but turns some sites away (any on vercel.app, for one).
 */
const PHOTON = "https://photon.komoot.io/reverse"
/** Outlines come from Valhalla, run for everyone by FOSSGIS (free, no key). */
const ISOCHRONE = "https://valhalla1.openstreetmap.de/isochrone"
/** An area is everywhere this many minutes' walk from its station reaches. */
const WALK_MINUTES = 12
/** The furthest that can be in a straight line. */
const REGION_KM = 0.95
const WALKABLE_KM = 1.2
/** Where people drive, as in most of California, an area is this many minutes by car instead. */
const DRIVE_MINUTES = 6
const DRIVE_KM = 4
/** Places this close together don't need a car, with or without trains. */
const COMPACT_KM = 10
/** The furthest apart that places can be and still share a base. By train that's quicker, so day trips can go further. */
const WIDEST_KM = { train: 60, car: 40 }
const PER_BASE = 3
const MAX_BASES = 6
/** An area with fewer places to stay than this isn't worth suggesting. */
const MIN_STAYS = 3
/** Cards per area. */
const MAX_STAYS = 24
const STAY_TAGS = ["hotel", "hostel", "guest_house", "apartment", "motel"].map((t) => `tourism:${t}`)
const STAY_KIND: Record<string, string> = { hotel: "Hotel", hostel: "Hostel", guest_house: "Guest house", apartment: "Apartment", motel: "Motel" }

type Point = { lat: number; lng: number }

export type Stay = Candidate & { id: string; kind: string; /** From the middle of the area. */ km: number
  /** From trivago, cheapest first. */
  deals?: Deal[]
  /** Guests' score out of 10. */
  rating?: number
  reviews?: number
  photo?: string
  amenities?: string
  stars?: number
}

/** "Hostel" or "4-star hotel" */
export const kindOf = ({ stars, kind }: Stay) => (stars ? t("{n}-star hotel", { n: stars }) : tr(kind))

export type Region = Point & {
  id: string
  /** Shared by the areas suggested for the same city. */
  base: string
  name: string
  city: string
  /** Average trip to the places in the same city. */
  minutes: number
  /** What it's better at than the other suggestions for the same city. */
  headline: Message
  /** Written out when shown, so they follow the language. */
  reasons: (() => string)[]
  /** The edge of the area, following the real streets. */
  outline: Point[]
  stays: Stay[]
  checkIn?: string
  checkOut?: string
}

/** What suggestions are based on: everything saved except the stays themselves. */
export const destinationsOf = (places: Place[]) => places.filter((p) => p.categoryId !== "stays")

/** Whether a suggested stay is already one of the saved places. */
export const isSaved = (stay: Stay, places: Place[]) => places.some((p) => p.name === stay.name && distanceKm(p, stay) < 0.1)

/** The days whose night would be spent there. A day that already has somewhere to stay keeps it. */
export const nightsOf = ({ checkIn, checkOut }: Region, places: Place[], days: Day[]) => {
  if (!checkIn || !checkOut) return []
  const stays = new Set(places.filter((p) => p.categoryId === "stays").map((p) => p.id))
  return days.filter((d) => d.date >= checkIn && d.date < checkOut && !d.placeIds.some((id) => stays.has(id)))
}

/** Rough door-to-door minutes: on foot when close, otherwise by train including the walk and the wait. */
export function estimateMinutes(km: number) {
  const walk = (km * 1.3 * 60) / 4.5
  return Math.min(walk, 10 + (km * 1.3 * 60) / 25)
}

/** The same by car, with the parking. */
export function estimateDrive(km: number) {
  const walk = (km * 1.3 * 60) / 4.5
  return Math.min(walk, 6 + (km * 1.3 * 60) / 50)
}

/** The first and last stops of a day count double: those are the trips from and to the bed. */
export function weightsOf(places: Place[], days: Day[]): Map<string, number> {
  const weights = new Map(places.map((p) => [p.id, 1]))
  for (const d of days) {
    const stops = d.placeIds.filter((id) => weights.has(id))
    for (const id of new Set([stops[0], stops.at(-1)])) if (id) weights.set(id, weights.get(id)! + 1)
  }
  return weights
}

const averageMinutes = (at: Point, places: Place[], weights: Map<string, number>, byCar: boolean) => {
  const estimate = byCar ? estimateDrive : estimateMinutes
  let sum = 0
  let total = 0
  for (const p of places) {
    const w = weights.get(p.id) ?? 1
    sum += w * estimate(distanceKm(at, p))
    total += w
  }
  return sum / total
}

/** Theme parks' own trains are on the map as stations too. "maybe" has nothing that says either way. */
type Ride = "yes" | "maybe" | "no"
export function rideOf(p: Nearby): Ride {
  const raw = p.datasource?.raw
  if (!raw) return "maybe"
  if (raw.network || [raw.train, raw.subway, raw.light_rail].includes("yes") || raw.station === "subway") return "no"
  if (raw.tourism === "attraction" || raw.usage === "tourism" || /disney|\/(attractions?|rides[^/]*)\//i.test(raw.website ?? "")) return "yes"
  return raw.operator ? "no" : "maybe"
}

type Feature = {
  geometry: { coordinates: [number, number] }
  properties: { osm_type: string; osm_id: number; osm_value: string; website?: string; /** For stations. */ ride?: Ride; name?: string; street?: string; locality?: string; district?: string; city?: string; state?: string; country?: string }
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const answers = new Map<string, Feature[]>()
let queue: Promise<unknown> = Promise.resolve()

async function fromPhoton(url: string, signal: AbortSignal) {
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error(`Photon ${res.status}`)
  return ((await res.json()) as { features: Feature[] }).features
}

/** Free services turn away bursts, so requests go one at a time, with one retry. */
function ask(key: string, load: (signal: AbortSignal) => Promise<Feature[]>, signal: AbortSignal): Promise<Feature[]> {
  const run = async () => {
    signal.throwIfAborted()
    const known = answers.get(key)
    if (known) return known
    const get = () => load(AbortSignal.any([signal, AbortSignal.timeout(12_000)]))
    const features = await get().catch(async () => {
      await wait(2500)
      signal.throwIfAborted()
      return get()
    })
    answers.set(key, features)
    return features
  }
  const result = queue.then(run)
  queue = result.catch(() => {})
  return result
}

const fromGeoapify = (p: Nearby): Feature => {
  const raw = p.datasource?.raw
  return {
    geometry: { coordinates: [p.lon, p.lat] },
    properties: {
      osm_type: raw?.osm_type?.toUpperCase() ?? "",
      osm_id: raw?.osm_id ?? 0,
      osm_value: raw?.tourism ?? raw?.railway ?? "",
      name: p.name && ((getLang() === "zh" ? (raw?.["name:zh-Hant"] ?? raw?.["name:zh"]) : ((getLang() === "es" && raw?.["name:es"]) || raw?.["name:en"])) ?? p.address_line1 ?? p.name),
      street: p.street,
      district: p.suburb,
      city: p.city,
      state: p.state,
      country: p.country,
      website: p.website,
      ride: rideOf(p),
    },
  }
}

const GEOAPIFY_KINDS: Record<string, string[]> = {
  stations: ["public_transport.train", "public_transport.subway"],
  stays: ["hotel", "hostel", "guest_house", "apartment", "motel"].map((t) => `accommodation.${t}`),
}
const PHOTON_KINDS: Record<string, string[]> = { stations: ["railway:station"], stays: STAY_TAGS }

async function nearby(at: Point, km: number, kind: "stations" | "stays", limit: number, signal: AbortSignal): Promise<Feature[]> {
  if (useGeoapify) {
    const load = async (s: AbortSignal) => (await placesNear(at, km, GEOAPIFY_KINDS[kind], limit, s)).map(fromGeoapify)
    return ask(`${getLang()} ${kind} ${at.lat},${at.lng} ${km}`, load, signal)
  }
  return photonNear(at, km, PHOTON_KINDS[kind], limit, signal)
}

/** The neighbourhood a place is in. */
async function areaOf(at: Point, signal: AbortSignal): Promise<{ name?: string; city?: string } | undefined> {
  if (useGeoapify) {
    const area = await areaAt(at, AbortSignal.any([signal, AbortSignal.timeout(12_000)]))
    return area && { name: area.suburb ?? area.city, city: area.city }
  }
  const tags = ["place:suburb", "place:quarter", "place:neighbourhood", "place:village", "place:town"]
  return (await photonNear(at, 3, tags, 1, signal))[0]?.properties
}

async function photonNear(at: Point, km: number, tags: string[], limit: number, signal: AbortSignal): Promise<Feature[]> {
  const params = new URLSearchParams({ lat: at.lat.toFixed(5), lon: at.lng.toFixed(5), radius: String(km), limit: String(limit), lang: "en" })
  for (const t of tags) params.append("osm_tag", t)
  const url = `${PHOTON}?${params}`
  return ask(url, (s) => fromPhoton(url, s), signal)
}

const pointOf = (f: Feature): Point => ({ lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0] })
const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "")

type Spot = Point & { name: string; city: string; /** Station entries on the map there: roughly one per line or operator. */ lines: number }

/** Where to look for stations: the middle, then the places furthest from anywhere looked so far. */
function samplesOf(places: Place[], most: number): Point[] {
  const around: Point[] = [middleOf(places)]
  while (around.length < most) {
    const gap = (p: Point) => Math.min(...around.map((a) => distanceKm(a, p)))
    const next = places.reduce((a, b) => (gap(b) > gap(a) ? b : a))
    if (gap(next) < 2) break
    around.push(next)
  }
  return around
}

/** A "maybe" this close to a theme park's train is one too. */
const PARK_KM = 1.2

/** Station areas around these points. */
async function findStations(around: Point[], signal: AbortSignal): Promise<Spot[]> {
  // The searches overlap.
  const found = new Map<number, Feature>()
  for (const at of around) for (const f of await nearby(at, 3, "stations", 50, signal)) found.set(f.properties.osm_id, f)
  const rides = [...found.values()].filter((f) => f.properties.ride === "yes").map(pointOf)
  const spots: Spot[] = []
  for (const f of found.values()) {
    const { name, city, district, state, ride } = f.properties
    const p = pointOf(f)
    if (!name || ride === "yes" || (ride === "maybe" && rides.some((r) => distanceKm(r, p) < PARK_KM))) continue
    const same = spots.find((s) => plain(s.name) === plain(name) && distanceKm(s, p) < 0.8)
    if (!same) spots.push({ ...p, name, city: city ?? state ?? district ?? "", lines: 1 })
    else same.lines++
  }
  return spots
}

/** Whether most places have no station to walk to, or only a lone one. The middle isn't a place, so it doesn't count. */
export function needsCar(places: Point[], stations: Point[]) {
  if (widthOf(places) < COMPACT_KM) return false
  const served = places.filter((p) => {
    const near = stations.map((s) => distanceKm(p, s)).filter((km) => km <= 3)
    return near.length > 1 && Math.min(...near) <= 1.5
  })
  return served.length < places.length / 2
}

/** A place itself as the middle of an area, for where there are no trains. Its name is looked up once it's needed. */
const spotAt = ({ lat, lng }: Point): Spot => ({ lat, lng, name: "", city: "", lines: 0 })

async function named(spot: Spot, places: Place[], signal: AbortSignal): Promise<Spot> {
  if (spot.name) return spot
  const area = await areaOf(spot, signal)
  const place = places.find((p) => p.lat === spot.lat && p.lng === spot.lng)
  return { ...spot, name: area?.name ?? place?.name ?? "", city: area?.city ?? "" }
}

const OSM_LISTS: Record<string, string> = { N: "nodes", W: "ways" }

/** Adds websites where the search left them out, and puts stays that have one first: those can show a real photo. */
async function withWebsites(stays: Stay[], signal: AbortSignal): Promise<Stay[]> {
  const sites = new Map<string, string>()
  const add = (id: string, site?: string) => {
    const url = site && URL.parse(site.includes("://") ? site : `https://${site}`)
    if (url && /^https?:$/.test(url.protocol)) sites.set(id, url.href)
  }
  for (const s of stays) add(s.id, s.website)
  if (!useGeoapify) await Promise.all(
    Object.entries(OSM_LISTS).map(async ([type, list]) => {
      const ids = stays.filter((s) => s.id[0] === type).map((s) => s.id.slice(1))
      if (ids.length === 0) return
      const res = await fetch(`https://api.openstreetmap.org/api/0.6/${list}.json?${list}=${ids.join(",")}`, {
        signal: AbortSignal.any([signal, AbortSignal.timeout(8000)]),
      })
      if (!res.ok) return
      const { elements } = (await res.json()) as { elements: { id: number; tags?: Record<string, string> }[] }
      for (const { id, tags } of elements) {
        add(`${type}${id}`, tags?.website ?? tags?.["contact:website"] ?? tags?.url)
      }
    }),
  ).catch(() => signal.throwIfAborted()) // photos are a bonus
  const all = stays.map((s) => ({ ...s, website: sites.get(s.id) }))
  return [...all.filter((s) => s.website), ...all.filter((s) => !s.website)].slice(0, MAX_STAYS)
}

async function findStays(spot: Spot, km: number, signal: AbortSignal): Promise<Stay[]> {
  const seen = new Set<string>()
  return (await nearby(spot, km, "stays", 50, signal)).flatMap((f) => {
    const { name, street, locality, district, city, country, osm_type, osm_id, osm_value, website } = f.properties
    if (!name || seen.has(plain(name))) return []
    seen.add(plain(name))
    const p = pointOf(f)
    const address = [...new Set([street, locality, district, city, country].filter(Boolean))].join(", ")
    return [{ ...p, id: `${osm_type}${osm_id}`, name, address, kind: STAY_KIND[osm_value] ?? "Stay", km: distanceKm(spot, p), website }]
  })
}

/** Smallest shape around the points, for when the outline service is down. */
function hull(points: Point[]): Point[] {
  const sorted = [...points].sort((a, b) => a.lng - b.lng || a.lat - b.lat)
  const half = (list: Point[]) => {
    const out: Point[] = []
    for (const p of list) {
      for (;;) {
        const [a, b] = out.slice(-2)
        if (!b || (b.lng - a.lng) * (p.lat - a.lat) - (b.lat - a.lat) * (p.lng - a.lng) > 0) break
        out.pop()
      }
      out.push(p)
    }
    return out.slice(0, -1)
  }
  return [...half(sorted), ...half(sorted.reverse())]
}

/** Everywhere within a short walk, or drive: an odd shape, as rivers, railways and long blocks get in the way. */
async function findOutline(spot: Spot, byCar: boolean, signal: AbortSignal): Promise<Point[] | null> {
  const json = JSON.stringify({
    // By car from a real street: the closest road can be one inside a theme park, which leads nowhere.
    locations: [{ lat: spot.lat, lon: spot.lng, ...(byCar && { search_filter: { min_road_class: "tertiary", max_road_class: "primary" } }) }],
    costing: byCar ? "auto" : "pedestrian",
    contours: [{ time: byCar ? DRIVE_MINUTES : WALK_MINUTES }],
    polygons: true,
    denoise: 1,
    generalize: byCar ? 60 : 15,
  })
  try {
    const res = await fetch(`${ISOCHRONE}?${new URLSearchParams({ json })}`, { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) })
    if (!res.ok) return null
    const { features } = (await res.json()) as { features: { geometry: { type: string; coordinates: [number, number][][] } }[] }
    const shape = features.find((f) => f.geometry.type === "Polygon")
    return shape ? shape.geometry.coordinates[0].map(([lng, lat]) => ({ lat, lng })) : null
  } catch {
    signal.throwIfAborted()
    return null
  }
}

export function isInside(p: Point, outline: Point[]) {
  let inside = false
  for (let i = 0, j = outline.length - 1; i < outline.length; j = i++) {
    const a = outline[i]
    const b = outline[j]
    if (a.lat > p.lat !== b.lat > p.lat && p.lng < ((b.lng - a.lng) * (p.lat - a.lat)) / (b.lat - a.lat) + a.lng) inside = !inside
  }
  return inside
}

export const boundsOf = (points: Point[]) => ({
  north: Math.max(...points.map((p) => p.lat)),
  south: Math.min(...points.map((p) => p.lat)),
  east: Math.max(...points.map((p) => p.lng)),
  west: Math.min(...points.map((p) => p.lng)),
})

export async function suggestRegions(
  allPlaces: Place[],
  days: Day[],
  categories: Category[],
  signal: AbortSignal,
  onProgress: (message: string) => void,
  /** Everything found so far, each time another city is done. */
  onFound: (regions: Region[]) => void,
): Promise<void> {
  const places = destinationsOf(allPlaces)
  const weights = weightsOf(places, days)
  const isFood = (p: Place) => isFoodCategory(categories.find((c) => c.id === p.categoryId))
  const firstDay = (g: Place[]) => days.findIndex((d) => d.placeIds.some((id) => g.some((p) => p.id === id)))
  const order = (g: Place[]) => (firstDay(g) === -1 ? Infinity : firstDay(g))
  const groups = groupByBase(places)
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_BASES)
    .sort((a, b) => (order(a) === order(b) ? 0 : order(a) - order(b)))

  /** One base for a city. A whole region, like Orange County, gets a few, each with its own nights. */
  const basesIn = async (group: Place[], most: number) => {
    // A wide one is looked at in more places, to tell whether trains really go everywhere.
    const around = samplesOf(group, widthOf(group) < COMPACT_KM ? 5 : 9)
    const byCar = needsCar(around.slice(1), await findStations(around, signal))
    const parts = splitWide(group, byCar ? WIDEST_KM.car : WIDEST_KM.train, most)
    const dates = sharedDates(parts, days)
    const start = (i: number) => dates[i].checkIn ?? "9"
    return parts
      .map((base, i) => ({ base, byCar, dates: dates[i], start: start(i) }))
      .sort((a, b) => a.start.localeCompare(b.start) || (order(a.base) === order(b.base) ? 0 : order(a.base) - order(b.base)))
  }

  const regionsFor = async ({ base, byCar, dates }: Awaited<ReturnType<typeof basesIn>>[number]) => {
    onProgress(msg("Weighing up neighbourhoods…"))
    const regions: Region[] = []
    const minutes = (s: Point) => averageMinutes(s, base, weights, byCar)
    const stations = await findStations(samplesOf(base, 5), signal)
    const spots = byCar ? [...base.map(spotAt), ...stations] : stations.length > 0 ? stations : base.slice(0, 5).map(spotAt)
    const reach = byCar ? DRIVE_KM : REGION_KM
    // Changing trains doesn't matter to a driver.
    const bonus = (s: Spot) => (byCar ? 0 : Math.min(s.lines, 4))
    const ranked = spots
      .map((spot) => ({ spot, minutes: minutes(spot) }))
      // Each extra line saves about a minute of changing trains, up to a point.
      .sort((a, b) => a.minutes - bonus(a.spot) - (b.minutes - bonus(b.spot)))
    const chosen: { spot: Spot; minutes: number; stays: Stay[]; outline: Point[] }[] = []
    // Usually one round; another only when an area turns out to have too few stays.
    for (let round = 0; chosen.length < PER_BASE && round < 3; round++) {
      const picks: typeof ranked = []
      while (chosen.length + picks.length < PER_BASE) {
        const next = ranked.find((r) => [...chosen, ...picks].every((c) => distanceKm(c.spot, r.spot) > reach * 1.6))
        if (!next) break
        ranked.splice(ranked.indexOf(next), 1)
        picks.push(next)
      }
      if (picks.length === 0) break
      for (const p of picks) p.spot = await named(p.spot, base, signal)
      onProgress(t("Finding places to stay around {names}…", { names: picks.map((p) => p.spot.name).join(t(", ")) }))
      const stays = await Promise.all(picks.map((p) => findStays(p.spot, reach, signal)))
      for (const [i, p] of picks.entries()) {
        if (stays[i].length < MIN_STAYS) continue
        const outline = await findOutline(p.spot, byCar, signal)
        const inside = outline ? stays[i].filter((s) => isInside(s, outline)) : stays[i]
        if (inside.length >= MIN_STAYS) chosen.push({ ...p, stays: inside, outline: outline ?? hull(stays[i]) })
      }
    }

    // By car an area is most of a town, so it goes by the town's name, unless two are in the same one.
    if (byCar)
      for (const { spot } of chosen)
        if (spot.lines === 0 && spot.city && chosen.filter((c) => c.spot.city === spot.city).length === 1) spot.name = spot.city

    const listed = await Promise.all(chosen.map((c) => withWebsites(c.stays, signal)))
    const facts = chosen.map((c, i) => {
      const near = base.map((p) => ({ p, km: distanceKm(c.spot, p) })).sort((a, b) => a.km - b.km)
      const walkable = near.filter((n) => n.km <= WALKABLE_KM)
      /** What's in the area, for the first and last stop of a day. */
      const close = byCar ? near.filter((n) => n.km <= DRIVE_KM) : walkable
      return { ...c, listed: listed[i], near, walkable, close, food: walkable.filter((n) => isFood(n.p)) }
    })
    /** Strictly better than every other suggestion here. */
    const leads = (f: (typeof facts)[number], score: (x: (typeof facts)[number]) => number) =>
      facts.length > 1 && facts.every((o) => o === f || score(f) > score(o))
    for (const f of facts) {
      const headline: Message = leads(f, (x) => -Math.round(x.minutes))
        ? "Closest to everything"
        : f.food.length > 1 && leads(f, (x) => x.food.length)
          ? "Best for eating out"
          : leads(f, (x) => x.walkable.length)
            ? "Most on foot"
            : leads(f, (x) => x.spot.lines)
              ? "Best connected"
              : leads(f, (x) => x.stays.length)
                ? "Most choice of stays"
                : f === facts[0]
                  ? "Best overall"
                  : "A good alternative"
      const reasons = [() => t("About {n} min on average to your {places} here", { n: Math.max(1, Math.round(f.minutes)), places: count(base.length, "place") })]
      const around = f.walkable.length > 0 ? f.walkable : f.close
      if (around.length > 0) {
        const names = around.slice(0, 2).map((n) => n.p.name)
        const more = around.length - names.length
        const list = () =>
          more
            ? t("{names}, {n} more", { names: names.join(t(", ")), n: more })
            : names.length === 2
              ? t("{a} and {b}", { a: names[0], b: names[1] })
              : names[0]
        reasons.push(() => t(f.walkable.length > 0 ? "Walk to {names}" : "Short drive to {names}", { names: list() }))
      } else reasons.push(() => t("Nearest of your places: {name}", { name: f.near[0].p.name }))
      if (f.food.length > 0)
        reasons.push(() => t("{restaurants} on your list within walking distance", { restaurants: count(f.food.length, "restaurant") }))
      const starts = days.filter((d) => {
        const stops = d.placeIds.filter((id) => base.some((p) => p.id === id))
        return [stops[0], stops.at(-1)].some((id) => f.close.some((n) => n.p.id === id))
      })
      if (starts.length > 0) {
        const names = () => starts.slice(0, 3).map((d) => dayName(d.name)).join(t(", "))
        reasons.push(() => t(starts.length === 1 ? "{days} starts or ends nearby" : "{days} start or end nearby", { days: names() }))
      }
      if (f.spot.lines > 2) reasons.push(() => t("Several train lines at {name}", { name: f.spot.name }))
      regions.push({
        id: `${f.spot.name}@${f.spot.lat},${f.spot.lng}`,
        lat: f.spot.lat,
        lng: f.spot.lng,
        name: f.spot.name,
        city: f.spot.city,
        headline,
        reasons,
        base: base[0].id,
        minutes: Math.max(1, Math.round(f.minutes)),
        outline: f.outline,
        stays: f.listed,
        ...dates,
      })
    }
    return regions
  }

  const found: Region[] = []
  let left = MAX_BASES - groups.length
  for (const group of groups) {
    const bases = await basesIn(group, 1 + left)
    left -= bases.length - 1
    const some: Place[][] = []
    const none: Place[] = []
    for (const b of bases) {
      const regions = await regionsFor(b)
      if (regions.length > 0) some.push(b.base)
      else none.push(...b.base)
      found.push(...regions)
      onFound([...found])
    }
    if (none.length === 0 || some.length === 0) continue
    // Part of it has nowhere to stay, so its nights go to the closest part that does.
    const wider = some.map((base) => [...base])
    for (const p of none) {
      const km = some.map((base) => Math.min(...base.map((q) => distanceKm(p, q))))
      wider[km.indexOf(Math.min(...km))].push(p)
    }
    const dates = sharedDates(wider, days)
    for (const [i, r] of found.entries()) {
      const part = some.findIndex((base) => base[0].id === r.base)
      if (part !== -1) found[i] = { ...r, checkIn: undefined, checkOut: undefined, ...dates[part] }
    }
    onFound([...found])
  }
}

const areaName = (r: Region) => [r.name, r.city].filter((s, i, a) => s && a.indexOf(s) === i).join(", ")

/** Airbnb has no public listings data, so this opens its own search on exactly this area. */
export function airbnbUrl(r: Region) {
  const { north, south, east, west } = boundsOf(r.outline)
  const params = new URLSearchParams({
    ne_lat: north.toFixed(5),
    ne_lng: east.toFixed(5),
    sw_lat: south.toFixed(5),
    sw_lng: west.toFixed(5),
    zoom: "15",
    search_by_map: "true",
  })
  if (r.checkIn && r.checkOut) {
    params.set("checkin", r.checkIn)
    params.set("checkout", r.checkOut)
  }
  return `https://www.airbnb.com/s/${encodeURIComponent(areaName(r))}/homes?${params}`
}

/** Google Hotels compares prices across booking sites. It has no documented way to set dates in a link. */
export const hotelsUrl = (r: Region, stay?: Stay) =>
  `https://www.google.com/travel/search?${new URLSearchParams({ q: stay ? `${stay.name} ${r.city || r.name}` : `hotels near ${areaName(r)}` })}`
