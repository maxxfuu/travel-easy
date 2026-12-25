import type { Candidate } from "./types"
import { getLang, msg, searchLanguage } from "./i18n"

/**
 * Geoapify: OpenStreetMap search that any site can call with a free key (VITE_GEOAPIFY_API_KEY).
 * The key is part of the page, so limit it to your site's address in Geoapify's settings.
 */
const KEY: string = import.meta.env.VITE_GEOAPIFY_API_KEY ?? ""
export const useGeoapify = KEY.length > 0

const API = "https://api.geoapify.com"

async function get<T>(path: string, params: Record<string, string>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(`${API}${path}?${new URLSearchParams({ ...params, apiKey: KEY })}`, { signal })
  if (!res.ok) throw new Error(msg("Search failed"))
  return (await res.json()) as T
}

type Found = { place_id: string; name?: string; address_line1?: string; address_line2?: string; lat: number; lon: number; category?: string }

/** Search as you type, places near `near` first. */
export async function autocomplete(text: string, near: { lat: number; lng: number } | null, signal?: AbortSignal) {
  const params: Record<string, string> = { text, limit: "10", format: "json", lang: searchLanguage().slice(0, 2) }
  if (near) params.bias = `proximity:${near.lng},${near.lat}`
  const { results } = await get<{ results: Found[] }>("/v1/geocode/autocomplete", params, signal)
  return results.flatMap((r) => {
    const name = r.name || r.address_line1
    // Bus stops share a landmark's name but are never what someone is looking for.
    if (!name || r.category?.startsWith("public_transport.bus")) return []
    const candidate: Candidate = { name, address: r.address_line2 || name, lat: r.lat, lng: r.lon }
    return [{ key: r.place_id, candidate }]
  })
}

/** What finds a photo of a place: its Wikidata entry and its own website. */
export async function photoSources(placeId: string): Promise<Pick<Candidate, "wikidata" | "website">> {
  type Details = { features: { properties: { website?: string; wiki_and_media?: { wikidata?: string } } }[] }
  const { features } = await get<Details>("/v2/place-details", { id: placeId }, AbortSignal.timeout(3000))
  const p = features[0]?.properties
  return { wikidata: p?.wiki_and_media?.wikidata, website: p?.website }
}

export type Nearby = {
  name?: string
  address_line1?: string
  street?: string
  suburb?: string
  city?: string
  state?: string
  country?: string
  lat: number
  lon: number
  website?: string
  datasource?: { raw?: { osm_type?: string; osm_id?: number; railway?: string; tourism?: string; train?: string; subway?: string; light_rail?: string; station?: string; network?: string; operator?: string; usage?: string; website?: string; "name:en"?: string; "name:es"?: string; "name:zh"?: string; "name:zh-Hant"?: string } }
}

/** Places of some kinds around a point, nearest first. Every 20 found cost one credit. */
export async function placesNear(at: { lat: number; lng: number }, km: number, categories: string[], limit: number, signal: AbortSignal) {
  const point = `${at.lng.toFixed(5)},${at.lat.toFixed(5)}`
  const { features } = await get<{ features: { properties: Nearby }[] }>(
    "/v2/places",
    { categories: categories.join(","), filter: `circle:${point},${Math.round(km * 1000)}`, bias: `proximity:${point}`, limit: String(limit), lang: getLang() },
    signal,
  )
  return features.map((f) => f.properties)
}

/** The suburb and city at a point. */
export async function areaAt(at: { lat: number; lng: number }, signal: AbortSignal) {
  const { results } = await get<{ results: Nearby[] }>(
    "/v1/geocode/reverse",
    { lat: at.lat.toFixed(5), lon: at.lng.toFixed(5), format: "json", lang: getLang() },
    signal,
  )
  return results[0]
}
