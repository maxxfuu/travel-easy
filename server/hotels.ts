import { valueAmong } from "../shared/hotel-value.js"
import { SkyHotel, TRIVAGO_HOST, type Language } from "../shared/api.js"

/**
 * Hotels with live prices, from trivago's public search service (https://mcp.trivago.com/docs, free, no key).
 * api/stays.ts passes them on to Stay, and Sky picks from them with `findHotels`.
 */
const TRIVAGO = "https://mcp.trivago.com/mcp"

export const AMENITIES = ["breakfastIncluded", "freeCancellation", "freeWiFi", "gym", "kitchen", "parking", "pool", "spa"]
export const LANGUAGES: Record<string, string> = { zh: "ZH_HANS_CN", es: "ES_ES" }
export const RATINGS = ["70", "75", "80", "85"]

type Deal = { advertiser: string; price_per_night: string; price_per_stay: string; deal_url: string; price_attributes?: { id: string }[] }
type Hotel = {
  accommodation_id: string
  accommodation_name: string
  hotel_rating?: number
  country_city?: string
  review_rating?: string
  review_count?: string
  top_amenities?: string
  latitude: number
  longitude: number
  main_image?: string
  deals?: Deal[]
}

/** The currencies trivago knows. It refuses a search in any other. */
export const CURRENCIES = new Set(
  "AED ARS AUD AZN BGN BHD BRL CAD CHF CLP CNY COP CZK DKK DZD EGP EUR GBP HKD HRK HUF IDR ILS INR JOD JPY KRW KWD KZT LBP MAD MDL MXN MYR NGN NOK NZD OMR PEN PHP PLN QAR RON RSD RUB SAR SEK SGD THB TND TRY TWD UAH USD UYU VND ZAR".split(" "),
)

/** Prices and scores come written the way each country does: "$1,218", "1.218 €", "90,50 €", "8,5". */
export function amount(s = "") {
  const digits = s.replace(/[^\d.,]/g, "").replace(/^[.,]+|[.,]+$/g, "")
  const cents = /[.,](\d{1,2})$/.exec(digits)
  const whole = (cents ? digits.slice(0, cents.index) : digits).replace(/\D/g, "")
  return Number(`${whole}.${cents?.[1] ?? 0}`) || 0
}

/** Only links and photos that really are trivago's. */
export const trivagoUrl = (s = "") => {
  const url = URL.canParse(s) ? new URL(s) : null
  return url?.protocol === "https:" && TRIVAGO_HOST.test(url.hostname) ? url.href : undefined
}

export async function searchTrivago(args: object, signal: AbortSignal): Promise<Hotel[]> {
  const res = await fetch(TRIVAGO, {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "trivago-accommodation-radius-search", arguments: args } }),
  })
  if (!res.ok) throw new Error(`trivago ${res.status}`)
  const text = await res.text()
  let found: { accommodations?: Hotel[]; error?: string } | undefined
  try {
    found = JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text).result?.structuredContent
  } catch {
    // Only our own words from here on: errors are logged, and what trivago says may repeat the search.
    throw new Error("trivago's answer can't be read")
  }
  if (found?.accommodations) return found.accommodations
  if (/^no accommodations/i.test(found?.error ?? "")) return []
  throw new Error(found?.error ? "trivago refused the search" : "trivago gave no answer")
}

/** Sky has 55 seconds for everything, and may look twice. */
const TIMEOUT_MS = 12_000
const AT_MOST = 10
/** What trivago takes. */
export const MAX_ROOMS = 6
export const MAX_IN_ROOM = 8
const DAY_MS = 24 * 60 * 60_000

export type HotelSearch = {
  lat: number
  lng: number
  /** Like "2027-04-02". */
  checkIn: string
  checkOut: string
  adults: number
  rooms: number
  currency: string
  /** Where they're booking from, like "US". */
  country: string
  language: Language
  /** The most a night may cost, for everyone, in `currency`. */
  maxNight?: number
  /** Out of 10. Leaves out hotels nobody rated. */
  minRating?: number
}

/** How many nights, or null for dates that don't exist, are over or are the wrong way round. */
export function nightsBetween(checkIn: string, checkOut: string): number | null {
  const time = (date: string) => {
    const at = /^\d{4}-\d{2}-\d{2}$/.test(date) ? Date.parse(`${date}T00:00:00Z`) : NaN
    // Some impossible dates, like February 30, would roll over to the next month.
    return !Number.isNaN(at) && new Date(at).toISOString().startsWith(date) ? at : NaN
  }
  const nights = (time(checkOut) - time(checkIn)) / DAY_MS
  // It can still be yesterday where they're going, but nowhere is more than 12 hours behind UTC.
  const today = new Date(Date.now() - DAY_MS / 2).toISOString().slice(0, 10)
  return nights >= 1 && nights <= 366 && checkIn >= today ? nights : null
}

/** Good enough within a city. */
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const lng = ((b.lng - a.lng + 540) % 360) - 180
  return 111.2 * Math.hypot(b.lat - a.lat, lng * Math.cos((a.lat * Math.PI) / 180))
}

/**
 * At most 10 hotels around a point, each at its cheapest price, and the best value first. None is an empty list.
 * It throws for wrong dates and when trivago doesn't answer, so whoever calls it must go on without prices then.
 */
export async function findHotels(args: HotelSearch, signal: AbortSignal): Promise<SkyHotel[]> {
  const { lat, lng, checkIn, checkOut, currency, maxNight, minRating } = args
  const nights = nightsBetween(checkIn, checkOut)
  if (!nights) throw new RangeError("These dates can't be booked.")
  // Prices for fewer rooms would look like prices for all of them.
  if (args.rooms > MAX_ROOMS) throw new RangeError(`Prices are for at most ${MAX_ROOMS} rooms.`)
  const rating = RATINGS.findLast((r) => Number(r) <= (minRating ?? 0) * 10)

  const found = await searchTrivago(
    {
      latitude: lat,
      longitude: lng,
      arrival: checkIn,
      departure: checkOut,
      adults: args.adults,
      rooms: Math.min(args.rooms, args.adults),
      country: args.country,
      currency,
      language: LANGUAGES[args.language] ?? "EN_US",
      ...(rating && { review_rating: { [`rating${rating}`]: true } }),
      ...(maxNight && { price_range: { budgetType: "PRICE_PER_NIGHT", maxPrice: Math.ceil(maxNight) } }),
    },
    AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
  )

  const hotels = found.flatMap((h) => {
    const [deal] = (h.deals ?? [])
      .map((d) => ({ site: d.advertiser, night: amount(d.price_per_night), total: amount(d.price_per_stay), url: trivagoUrl(d.deal_url) }))
      .filter((d) => d.url && d.night > 0 && d.total > 0 && d.night <= (maxNight || Infinity))
      .sort((a, b) => a.night - b.night)
    const score = amount(h.review_rating) || undefined
    if (!deal || (minRating && (score ?? 0) < minRating)) return []
    // One odd hotel shouldn't cost them the others.
    const { data } = SkyHotel.safeParse({
      ...deal,
      name: h.accommodation_name,
      address: h.country_city ?? "",
      lat: h.latitude,
      lng: h.longitude,
      stars: h.hotel_rating ? Math.round(h.hotel_rating) : undefined,
      rating: score,
      nights,
      currency,
      checkIn,
      checkOut,
      photo: trivagoUrl(h.main_image),
    })
    return data ? [{ hotel: data, reviews: amount(h.review_count) }] : []
  })
  const value = valueAmong(hotels.map(({ hotel }) => hotel.night))
  return hotels
    .map(({ hotel, reviews }) => ({ hotel, score: value({ ...hotel, reviews, km: kmBetween(args, hotel) }) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, AT_MOST)
    .map(({ hotel }) => hotel)
}
