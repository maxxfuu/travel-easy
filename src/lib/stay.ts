import { distanceKm, nextIsoDate, todayIso } from "./geo"
import { areaAt, type Nearby, placesNear, useGeoapify } from "./geoapify"
import { isFoodCategory } from "./meals"
import type { Deal } from "./hotels"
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
/** Places further apart than this need separate stays, e.g. Tokyo and Kyoto. */
const SAME_BASE_KM = 25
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

/** Groups places that can share one base; each is within reach of another in its group. */
export function groupByBase<T extends Point>(places: T[]): T[][] {
  const groups: T[][] = []
  for (const p of places) {
    const near = groups.filter((g) => g.some((q) => distanceKm(p, q) <= SAME_BASE_KM))
    for (const g of near) groups.splice(groups.indexOf(g), 1)
    groups.push([...near.flat(), p])
  }
  return groups
}

/** Rough door-to-door minutes: on foot when close, otherwise by train including the walk and the wait. */
export function estimateMinutes(km: number) {
  const walk = (km * 1.3 * 60) / 4.5
  return Math.min(walk, 10 + (km * 1.3 * 60) / 25)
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

const averageMinutes = (at: Point, places: Place[], weights: Map<string, number>) => {
  let sum = 0
  let total = 0
  for (const p of places) {
    const w = weights.get(p.id) ?? 1
    sum += w * estimateMinutes(distanceKm(at, p))
    total += w
  }
  return sum / total
}

type Feature = {
  geometry: { coordinates: [number, number] }
  properties: { osm_type: string; osm_id: number; osm_value: string; website?: string; name?: string; street?: string; locality?: string; district?: string; city?: string; state?: string; country?: string }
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

/** Station areas around the places, or the places themselves where there are no trains. */
async function findSpots(places: Place[], signal: AbortSignal): Promise<Spot[]> {
  // Search around the middle, then around the places furthest from anything searched so far.
  const middle = { lat: places.reduce((s, p) => s + p.lat, 0) / places.length, lng: places.reduce((s, p) => s + p.lng, 0) / places.length }
  const around: Point[] = [middle]
  while (around.length < 5) {
    const gap = (p: Point) => Math.min(...around.map((a) => distanceKm(a, p)))
    const next = places.reduce((a, b) => (gap(b) > gap(a) ? b : a))
    if (gap(next) < 2) break
    around.push(next)
  }
  const spots: Spot[] = []
  // The searches overlap.
  const seen = new Set<number>()
  for (const at of around) {
    for (const f of await nearby(at, 3, "stations", 50, signal)) {
      const { name, city, district, state, osm_id } = f.properties
      if (!name || seen.has(osm_id)) continue
      seen.add(osm_id)
      const p = pointOf(f)
      const same = spots.find((s) => plain(s.name) === plain(name) && distanceKm(s, p) < 0.8)
      if (!same) spots.push({ ...p, name, city: city ?? state ?? district ?? "", lines: 1 })
      else same.lines++
    }
  }
  if (spots.length > 0) return spots
  for (const p of places.slice(0, 5)) {
    const area = await areaOf(p, signal)
    spots.push({ lat: p.lat, lng: p.lng, name: area?.name ?? p.name, city: area?.city ?? "", lines: 0 })
  }
  return spots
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

async function findStays(spot: Spot, signal: AbortSignal): Promise<Stay[]> {
  const seen = new Set<string>()
  return (await nearby(spot, REGION_KM, "stays", 50, signal)).flatMap((f) => {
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

/** Everywhere within a short walk of the station: an odd shape, as rivers, railways and long blocks get in the way. */
async function findOutline(spot: Spot, signal: AbortSignal): Promise<Point[] | null> {
  const json = JSON.stringify({
    locations: [{ lat: spot.lat, lon: spot.lng }],
    costing: "pedestrian",
    contours: [{ time: WALK_MINUTES }],
    polygons: true,
    denoise: 1,
    generalize: 15,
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

/** Dates of the days that visit these places, when they're still ahead. */
function datesFor(places: Place[], days: Day[]) {
  const ids = new Set(places.map((p) => p.id))
  const dates = days.filter((d) => d.date && d.placeIds.some((id) => ids.has(id))).map((d) => d.date).sort()
  if (!dates.length || dates[0] < todayIso()) return {}
  return { checkIn: dates[0], checkOut: nextIsoDate(dates.at(-1)!) }
}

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
  const bases = groupByBase(places)
    .sort((a, b) => b.length - a.length)
    .slice(0, MAX_BASES)
    .sort((a, b) => (order(a) === order(b) ? 0 : order(a) - order(b)))

  const regionsFor = async (base: Place[]) => {
    onProgress(msg("Weighing up neighbourhoods…"))
    const regions: Region[] = []
    const minutes = (s: Point) => averageMinutes(s, base, weights)
    const ranked = (await findSpots(base, signal))
      .map((spot) => ({ spot, minutes: minutes(spot) }))
      // Each extra line saves about a minute of changing trains, up to a point.
      .sort((a, b) => a.minutes - Math.min(a.spot.lines, 4) - (b.minutes - Math.min(b.spot.lines, 4)))
    const chosen: { spot: Spot; minutes: number; stays: Stay[]; outline: Point[] }[] = []
    // Usually one round; another only when an area turns out to have too few stays.
    for (let round = 0; chosen.length < PER_BASE && round < 3; round++) {
      const picks: typeof ranked = []
      while (chosen.length + picks.length < PER_BASE) {
        const next = ranked.find((r) => [...chosen, ...picks].every((c) => distanceKm(c.spot, r.spot) > REGION_KM * 1.6))
        if (!next) break
        ranked.splice(ranked.indexOf(next), 1)
        picks.push(next)
      }
      if (picks.length === 0) break
      onProgress(t("Finding places to stay around {names}…", { names: picks.map((p) => p.spot.name).join(t(", ")) }))
      const stays = await Promise.all(picks.map((p) => findStays(p.spot, signal)))
      for (const [i, p] of picks.entries()) {
        if (stays[i].length < MIN_STAYS) continue
        const outline = await findOutline(p.spot, signal)
        const inside = outline ? stays[i].filter((s) => isInside(s, outline)) : stays[i]
        if (inside.length >= MIN_STAYS) chosen.push({ ...p, stays: inside, outline: outline ?? hull(stays[i]) })
      }
    }

    const listed = await Promise.all(chosen.map((c) => withWebsites(c.stays, signal)))
    const facts = chosen.map((c, i) => {
      const near = base.map((p) => ({ p, km: distanceKm(c.spot, p) })).sort((a, b) => a.km - b.km)
      const walkable = near.filter((n) => n.km <= WALKABLE_KM)
      return { ...c, listed: listed[i], near, walkable, food: walkable.filter((n) => isFood(n.p)) }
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
      if (f.walkable.length > 0) {
        const names = f.walkable.slice(0, 2).map((n) => n.p.name)
        const more = f.walkable.length - names.length
        const list = () =>
          more
            ? t("{names}, {n} more", { names: names.join(t(", ")), n: more })
            : names.length === 2
              ? t("{a} and {b}", { a: names[0], b: names[1] })
              : names[0]
        reasons.push(() => t("Walk to {names}", { names: list() }))
      } else reasons.push(() => t("Nearest of your places: {name}", { name: f.near[0].p.name }))
      if (f.food.length > 0)
        reasons.push(() => t("{restaurants} on your list within walking distance", { restaurants: count(f.food.length, "restaurant") }))
      const starts = days.filter((d) => {
        const stops = d.placeIds.filter((id) => base.some((p) => p.id === id))
        return [stops[0], stops.at(-1)].some((id) => f.walkable.some((n) => n.p.id === id))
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
        ...datesFor(base, days),
      })
    }
    return regions
  }

  const found: Region[] = []
  for (const base of bases) {
    found.push(...(await regionsFor(base)))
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
  `https://www.google.com/travel/search?${new URLSearchParams({ q: stay ? `${stay.name} ${r.city || r.name}` : `hotels near ${r.name} ${r.city}`.trim() })}`
