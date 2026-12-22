import type { Candidate } from "./types"

export type YelpPhoto = { image: string; yelpUrl: string }

/** Set once the server says there's no key, so it isn't asked again until the page reloads. */
let disabled = false

/** A restaurant's main Yelp photo, through /api/yelp-photo (see server/yelp.ts). */
export async function findYelpPhoto(place: Candidate, signal: AbortSignal): Promise<YelpPhoto | null> {
  if (disabled) return null
  const params = new URLSearchParams({ name: place.name, lat: String(place.lat), lng: String(place.lng) })
  const res = await fetch(`/api/yelp-photo?${params}`, { signal, cache: "no-store" })
  // A site hosted without the proxy answers with its own page instead of JSON.
  if (!res.headers.get("content-type")?.includes("json")) {
    disabled = true
    return null
  }
  if (!res.ok) throw new Error(`Yelp ${res.status}`)
  const data = (await res.json()) as { enabled: boolean; photo?: { image: string; url: string } | null }
  if (!data.enabled) disabled = true
  return data.photo ? { image: data.photo.image, yelpUrl: data.photo.url } : null
}
