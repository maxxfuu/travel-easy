/**
 * /api/stays: hotels around a point with tonight-to-checkout prices, from trivago's public search service
 * (https://mcp.trivago.com/docs, free, no key). Browsers can't call it themselves, and its answers are huge,
 * so this passes on only what the cards show. Vercel runs it as a function; vite.config.ts serves it locally.
 */
const TRIVAGO = "https://mcp.trivago.com/mcp"

export const AMENITIES = ["breakfastIncluded", "freeCancellation", "freeWiFi", "gym", "kitchen", "parking", "pool", "spa"]
const LANGUAGES: Record<string, string> = { zh: "ZH_HANS_CN", es: "ES_ES" }
const RATINGS = ["70", "75", "80", "85"]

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

const reply = (status: number, body: unknown, cache = "no-store") =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", "Cache-Control": cache } })

/** Prices come written out, like "$1,218". */
const amount = (s = "") => Number(s.replace(/[^\d.]/g, "")) || 0

/** Only links and photos that really are trivago's. */
const trivagoUrl = (s = "") => {
  const url = URL.canParse(s) ? new URL(s) : null
  return url?.protocol === "https:" && /(^|\.)trivago\.com$/.test(url.hostname) ? url.href : undefined
}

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

async function search(args: object): Promise<Hotel[]> {
  const res = await fetch(TRIVAGO, {
    method: "POST",
    signal: AbortSignal.timeout(25_000),
    headers: { "Content-Type": "application/json", Accept: "application/json, text/event-stream", "MCP-Protocol-Version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "trivago-accommodation-radius-search", arguments: args } }),
  })
  if (!res.ok) throw new Error(`trivago ${res.status}`)
  const text = await res.text()
  const { result } = JSON.parse(text.match(/^data: (.*)$/m)?.[1] ?? text)
  const found = result?.structuredContent
  if (found?.accommodations) return found.accommodations
  if (/^no accommodations/i.test(found?.error ?? "")) return []
  throw new Error(found?.error ?? "trivago gave no answer")
}

export async function GET(request: Request): Promise<Response> {
  const site = request.headers.get("sec-fetch-site")
  if (site && site !== "same-origin") return reply(403, { error: "Not allowed." })
  const args = readQuery(new URL(request.url).searchParams)
  if (!args) return reply(400, { error: "Needs a place and dates." })
  try {
    const hotels = await search(args)
    const stays = hotels.map((h) => ({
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
    }))
    // Prices move, but not between two people looking a few minutes apart.
    return reply(200, { stays }, "public, max-age=300, s-maxage=600")
  } catch (e) {
    console.error("stays:", (e as Error).message)
    return reply(502, { error: "Couldn't get prices." })
  }
}
