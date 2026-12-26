import type { Db } from "./db/client.js"
import { AMENITIES, amount, LANGUAGES, RATINGS, searchTrivago, trivagoUrl } from "./hotels.js"
import { ApiFailure } from "./http.js"
import { dailyLimit, sharedLimit } from "./usage.js"

/**
 * Hotels around a point with tonight-to-checkout prices, from trivago (hotels.ts). Browsers can't call it themselves,
 * and its answers are huge, so this passes on only what the cards show.
 */

/** Suggesting stays looks up a handful of areas, and each filter looks up one again. */
const spend = dailyLimit("stays", 500, "That's a lot of hotel searches for one day. Try again tomorrow.")
/** All of them come from our server, and trivago could turn it away. */
const share = sharedLimit("stays", 10_000, "Hotel prices aren't available right now.")

/** Turns the page's query into trivago's arguments, or null if something is missing or odd. */
export function readQuery(q: URLSearchParams) {
  const num = (key: string, min: number, max: number) => {
    const v = Number(q.get(key) || NaN)
    return v >= min && v <= max ? v : null
  }
  const whole = (key: string, min: number, max: number) => {
    const v = num(key, min, max)
    return v === null ? null : Math.round(v)
  }
  const [latitude, longitude] = [num("lat", -90, 90), num("lng", -180, 180)]
  const [arrival, departure] = [q.get("in") ?? "", q.get("out") ?? ""]
  const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s)
  if (latitude === null || longitude === null || !isDate(arrival) || !isDate(departure) || arrival >= departure) return null
  const adults = whole("adults", 1, 16) ?? 2
  const pick = (key: string, allowed: string[]) => (q.get(key) ?? "").split(",").filter((v) => allowed.includes(v))
  const [stars, amenities, [rating]] = [pick("stars", ["1", "2", "3", "4", "5"]), pick("with", AMENITIES), pick("rating", RATINGS)]
  const [minPrice, maxPrice] = [whole("min", 1, 10_000_000), whole("max", 1, 10_000_000)]
  const code = (key: string, letters: number, other: string) => (new RegExp(`^[A-Z]{${letters}}$`).test(q.get(key) ?? "") ? q.get(key)! : other)
  return {
    latitude,
    longitude,
    arrival,
    departure,
    adults,
    rooms: Math.min(whole("rooms", 1, 6) ?? 1, adults),
    country: code("country", 2, "US"),
    currency: code("currency", 3, "USD"),
    language: LANGUAGES[q.get("lang") ?? ""] ?? "EN_US",
    ...(stars.length > 0 && { hotel_rating: Object.fromEntries(stars.map((s) => [`${s}star`, true])) }),
    ...(rating && { review_rating: { [`rating${rating}`]: true } }),
    ...(amenities.length > 0 && { filters: Object.fromEntries(amenities.map((a) => [a, true])) }),
    ...((minPrice || maxPrice) && { price_range: { budgetType: "PRICE_PER_NIGHT", ...(minPrice && { minPrice }), ...(maxPrice && { maxPrice }) } }),
  }
}

export async function findStays(db: Db, query: URLSearchParams, userId: string) {
  const args = readQuery(query)
  if (!args) throw new ApiFailure("bad_request", "Needs a place and dates.")
  await spend(db, userId)
  await share(db)
  const hotels = await searchTrivago(args, AbortSignal.timeout(25_000)).catch((e: Error) => {
    console.error("stays:", e.message)
    throw new ApiFailure("unavailable", "Couldn't get prices.")
  })
  return {
    stays: hotels.map((h) => ({
      id: h.accommodation_id,
      name: h.accommodation_name,
      address: h.country_city ?? "",
      lat: h.latitude,
      lng: h.longitude,
      stars: h.hotel_rating || undefined,
      rating: amount(h.review_rating) || undefined,
      reviews: amount(h.review_count) || undefined,
      photo: trivagoUrl(h.main_image),
      amenities: h.top_amenities ?? "",
      deals: (h.deals ?? [])
        .map((d) => ({
          site: d.advertiser,
          night: amount(d.price_per_night),
          total: amount(d.price_per_stay),
          url: trivagoUrl(d.deal_url),
          perks: (d.price_attributes ?? []).map((a) => a.id),
        }))
        .filter((d) => d.url && d.night > 0),
    })),
  }
}
