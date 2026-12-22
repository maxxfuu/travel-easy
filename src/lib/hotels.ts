import { distanceKm } from "./geo"
import { isInside, type Region, type Stay } from "./stay"

/** Hotels with live prices from trivago, through /api/stays. */

export const CURRENCIES: Record<string, { max: number; step: number }> = {
  USD: { max: 500, step: 10 },
  EUR: { max: 500, step: 10 },
  GBP: { max: 400, step: 10 },
  JPY: { max: 75_000, step: 1_000 },
  CAD: { max: 700, step: 10 },
  AUD: { max: 750, step: 10 },
  SGD: { max: 650, step: 10 },
  CNY: { max: 3_500, step: 50 },
}
const EURO = new Set(["AT", "BE", "CY", "DE", "EE", "ES", "FI", "FR", "GR", "HR", "IE", "IT", "LT", "LU", "LV", "MT", "NL", "PT", "SI", "SK"])
const LOCAL: Record<string, string> = { GB: "GBP", JP: "JPY", CA: "CAD", AU: "AUD", SG: "SGD", CN: "CNY" }
const country = /-([A-Z]{2})\b/.exec(navigator.language)?.[1] ?? "US"

export const PERKS = [
  ["freeCancellation", "Free cancellation"],
  ["breakfastIncluded", "Breakfast included"],
  ["freeWiFi", "Free Wi-Fi"],
  ["kitchen", "Kitchen"],
  ["parking", "Parking"],
  ["gym", "Gym"],
  ["pool", "Pool"],
  ["spa", "Spa"],
] as const

export const RATINGS = [
  [0, "Any"],
  [70, "7+"],
  [80, "8+"],
  [85, "8.5+"],
] as const

export const SORTS = { best: "Best match", price: "Lowest price", rating: "Highest rated", near: "Nearest" }

export type StayFilters = {
  currency: string
  /** A night. 0 and the currency's `max` mean no limit. */
  price: [number, number]
  rating: number
  stars: number[]
  perks: string[]
  adults: number
  rooms: number
  sort: keyof typeof SORTS
}

const homeCurrency = EURO.has(country) ? "EUR" : (LOCAL[country] ?? "USD")
export const NO_FILTERS: StayFilters = {
  currency: homeCurrency,
  price: [0, CURRENCIES[homeCurrency].max],
  rating: 0,
  stars: [],
  perks: [],
  adults: 2,
  rooms: 1,
  sort: "best",
}

const KEY = "travel-easy:stay-filters"
export function loadFilters(): StayFilters {
  try {
    const f = { ...NO_FILTERS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<StayFilters>) }
    if (CURRENCIES[f.currency] && f.sort in SORTS && f.price.length === 2 && Array.isArray(f.stars) && Array.isArray(f.perks)) return f
  } catch {
    // Unreadable: start again.
  }
  return NO_FILTERS
}
export const saveFilters = (f: StayFilters) => localStorage.setItem(KEY, JSON.stringify(f))

/** How many are narrowing the results. */
export const countFilters = (f: StayFilters) =>
  Number(f.price[0] > 0 || f.price[1] < CURRENCIES[f.currency].max) + Number(f.rating > 0) + Number(f.stars.length > 0) + f.perks.length

/** Everything off, keeping the currency, guests and order. */
export const clearFilters = (f: StayFilters): StayFilters => ({ ...f, price: [0, CURRENCIES[f.currency].max], rating: 0, stars: [], perks: [] })

export const formatPrice = (n: number, currency: string) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency, maximumFractionDigits: 0 }).format(n)

export type Deal = { site: string; night: number; total: number; url: string; perks: string[] }
type Found = {
  id: string
  name: string
  address: string
  lat: number
  lng: number
  stars?: number
  rating?: number
  reviews?: number
  photo?: string
  amenities: string
  deals: Deal[]
}

const answers = new Map<string, Found[]>()
/** Prices older than this are asked for again. */
const FRESH_MS = 10 * 60_000

/** What a search depends on, or null without dates. Sorting happens here, so it isn't part of it. */
export function hotelQuery(region: Region, f: StayFilters): string | null {
  if (!region.checkIn || !region.checkOut) return null
  const q = new URLSearchParams({
    lat: region.lat.toFixed(4),
    lng: region.lng.toFixed(4),
    in: region.checkIn,
    out: region.checkOut,
    adults: String(f.adults),
    rooms: String(f.rooms),
    currency: f.currency,
    country,
  })
  if (f.price[0] > 0) q.set("min", String(f.price[0]))
  if (f.price[1] < CURRENCIES[f.currency].max) q.set("max", String(f.price[1]))
  if (f.rating) q.set("rating", String(f.rating))
  if (f.stars.length) q.set("stars", [...f.stars].sort().join())
  if (f.perks.length) q.set("with", [...f.perks].sort().join())
  return q.toString()
}

export async function findHotels(query: string, signal: AbortSignal): Promise<Found[]> {
  const known = answers.get(query)
  if (known) return known
  const res = await fetch(`/api/stays?${query}`, { signal })
  if (!res.ok || !res.headers.get("content-type")?.includes("json")) throw new Error("Couldn't get prices")
  const { stays } = (await res.json()) as { stays: Found[] }
  answers.set(query, stays)
  setTimeout(() => answers.delete(query), FRESH_MS)
  return stays
}

/** Hotels this close count as in the area, even just past its edge. */
const AREA_KM = 0.6
/** At least this many are shown, even if some are outside it. */
const AT_LEAST = 6

/** A few glowing reviews say less than thousands of good ones, so small counts pull towards the average. */
const trusted = (h: { rating?: number; reviews?: number }) => ((h.rating ?? 7.5) * (h.reviews ?? 0) + 8.2 * 400) / ((h.reviews ?? 0) + 400)

/** The hotels in the area, in the chosen order. */
export function rankHotels(found: Found[], region: Region, sort: StayFilters["sort"]): Stay[] {
  const byKm = found.map((h) => ({ ...h, km: distanceKm(region, h) })).sort((a, b) => a.km - b.km)
  const near = byKm.filter((h, i) => i < AT_LEAST || h.km <= AREA_KM || isInside(h, region.outline))
  const stays = near.map((h): Stay => {
    const deals = [...h.deals].sort((a, b) => a.night - b.night)
    return { ...h, kind: h.stars ? `${h.stars}-star hotel` : "Place to stay", deals }
  })
  const price = (s: Stay) => s.deals?.[0]?.night ?? Infinity
  const prices = stays.map(price).filter(Number.isFinite).sort((a, b) => a - b)
  const usual = prices[Math.floor(prices.length / 2)] ?? 1
  // Mostly how good guests found it, then a fair price for the area, then how close it is.
  const score = (s: Stay) => trusted(s) - 0.45 * Math.max(-1.5, Math.min(2.5, Math.log2(price(s) / usual))) - 0.4 * s.km
  const orders: Record<StayFilters["sort"], (a: Stay, b: Stay) => number> = {
    best: (a, b) => score(b) - score(a),
    price: (a, b) => price(a) - price(b),
    rating: (a, b) => trusted(b) - trusted(a),
    near: (a, b) => a.km - b.km,
  }
  return stays.sort(orders[sort])
}
