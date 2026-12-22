import { ApiFailure } from "./http.js"

/**
 * A restaurant's photo from Yelp, so its key stays out of the browser.
 * Yelp's terms cap storage at 24 hours, so nothing here is cached or logged.
 */
type Business = {
  name: string
  image_url?: string
  url: string
  distance?: number
}

const plain = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]+/gu, "")

/** Yelp's search is fuzzy, so only a business with the same name counts; the wrong photo is worse than none. */
export function pickBusiness(name: string, businesses: Business[]): Business | null {
  const wanted = plain(name)
  if (wanted.length < 3) return null
  const same = businesses.filter((b) => {
    const other = plain(b.name)
    return b.image_url && other.length > 2 && (wanted.includes(other) || other.includes(wanted))
  })
  return same.sort((a, b) => (a.distance ?? Infinity) - (b.distance ?? Infinity))[0] ?? null
}

/** `enabled` is false without a key; the page then stops asking. */
export async function findYelpPhoto(query: URLSearchParams): Promise<{ enabled: boolean; photo?: { image?: string; url: string } | null }> {
  const key = process.env.YELP_API_KEY
  if (!key) return { enabled: false }
  const name = (query.get("name") ?? "").trim().slice(0, 100)
  const lat = Number(query.get("lat") || NaN)
  const lng = Number(query.get("lng") || NaN)
  if (!name || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) throw new ApiFailure("bad_request", "Invalid place.")

  const params = new URLSearchParams({ term: name, latitude: String(lat), longitude: String(lng), radius: "500", limit: "10" })
  const r = await fetch(`https://api.yelp.com/v3/businesses/search?${params}`, {
    headers: { Authorization: `Bearer ${key}` },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null)
  if (!r?.ok) {
    // Say why in the log: in the app, the card just falls back to another photo.
    if (r) console.warn(`yelp: ${r.status}, ${r.status === 429 ? "request limit reached" : "check YELP_API_KEY and your Yelp plan"}`)
    throw new ApiFailure("unavailable", "Yelp isn't answering.")
  }
  const { businesses } = (await r.json()) as { businesses?: Business[] }
  const found = pickBusiness(name, businesses ?? [])
  return { enabled: true, photo: found && { image: found.image_url, url: found.url } }
}
