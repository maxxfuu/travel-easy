import { useEffect, useState } from "react"
import { distanceKm } from "./geo"
import { useGoogle } from "./google"
import { findGooglePhoto } from "./google-photos"
import type { Candidate } from "./types"
import { findYelpPhoto } from "./yelp-photos"

/** What a lookup needs, so search results can show a photo before they're saved. */
type Place = Candidate

/** Photo + short description for a place: Wikipedia first, then Wikimedia Commons, then Google (if configured). */
export type PlaceInfo = {
  image: string | null
  /** Who to credit for the photo, when the source asks for it. */
  credit?: string
  /** The business's Yelp page, when the photo is Yelp's: it must be linked with their logo. */
  yelpUrl?: string
  description: string | null
  /** Short Wikidata-style blurb, e.g. "National garden in Tokyo, Japan". */
  tagline: string | null
  url: string | null
}

const EMPTY: PlaceInfo = { image: null, description: null, tagline: null, url: null }
const CACHE_KEY = "travel-easy:place-info:v2"
const API = "https://en.wikipedia.org/w/api.php"

type WikiPage = {
  title: string
  description?: string
  extract?: string
  thumbnail?: { source: string }
  coordinates?: { lat: number; lon: number }[]
}

const normalize = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()

/**
 * How well an article title matches the place name, 0–1. Strict on purpose: "Tokyo" must not
 * match "Park Hyatt Tokyo", nor "Meiji Jingu Stadium" match "Meiji Jingu".
 */
function nameMatch(placeName: string, title: string) {
  const a = normalize(placeName)
  const b = normalize(title)
  if (!a || !b) return 0
  if (a.replace(/ /g, "") === b.replace(/ /g, "")) return 1
  const ta = new Set(a.split(" ").filter((t) => t.length > 1))
  const tb = new Set(b.split(" ").filter((t) => t.length > 1))
  if (ta.size === 0 || tb.size === 0) return 0
  const shared = [...tb].filter((t) => ta.has(t)).length
  // Every extra word on either side counts against the match.
  return shared / Math.max(ta.size, tb.size)
}

const PAGE_PROPS =
  "prop=pageimages%7Cextracts%7Cdescription%7Ccoordinates&piprop=thumbnail&pithumbsize=480&exintro=1&explaintext=1&exsentences=2&exlimit=max&format=json&formatversion=2&origin=*"

async function query(params: string, signal: AbortSignal): Promise<WikiPage[]> {
  const res = await fetch(`${API}?action=query&${params}&${PAGE_PROPS}`, { signal })
  if (!res.ok) return []
  const data = (await res.json()) as { query?: { pages?: WikiPage[] } }
  return data.query?.pages ?? []
}

function best(place: Place, pages: WikiPage[], maxKm: number) {
  let found: WikiPage | null = null
  let score = 0
  for (const p of pages) {
    const c = p.coordinates?.[0]
    if (c && distanceKm(place, { lat: c.lat, lng: c.lon }) > maxKm) continue
    const s = nameMatch(place.name, p.title)
    if (s > score) {
      score = s
      found = p
    }
  }
  // Only accept a real name match: a neighbouring article's photo would be misleading.
  return score >= 0.75 ? found : null
}

/** English Wikipedia title for a Wikidata item, if it has one. */
async function enwikiTitle(wikidata: string, signal: AbortSignal): Promise<string | null> {
  const res = await fetch(
    `https://www.wikidata.org/w/api.php?action=wbgetentities&ids=${encodeURIComponent(wikidata)}&props=sitelinks&sitefilter=enwiki&format=json&origin=*`,
    { signal },
  )
  if (!res.ok) return null
  const data = (await res.json()) as { entities?: Record<string, { sitelinks?: { enwiki?: { title: string } } }> }
  return data.entities?.[wikidata]?.sitelinks?.enwiki?.title ?? null
}

function toInfo(page: WikiPage): PlaceInfo {
  return {
    image: page.thumbnail?.source ?? null,
    description: page.extract?.trim() || null,
    tagline: page.description ?? null,
    url: `https://en.wikipedia.org/wiki/${encodeURIComponent(page.title.replace(/ /g, "_"))}`,
  }
}

async function fetchWikipedia(place: Place, signal: AbortSignal): Promise<PlaceInfo> {
  // 0. Exact link from OpenStreetMap, when the place was saved from search.
  if (place.wikidata) {
    const title = await enwikiTitle(place.wikidata, signal)
    if (title) {
      const [page] = await query(`titles=${encodeURIComponent(title)}`, signal)
      if (page && !("missing" in page)) return toInfo(page)
    }
  }
  // 1. Articles geotagged near the pin, matched by name.
  const nearby = await query(
    `generator=geosearch&ggscoord=${place.lat}%7C${place.lng}&ggsradius=1000&ggslimit=20`,
    signal,
  )
  let page = best(place, nearby, 1.5)
  // 2. Search by name, but only accept results close to the pin.
  if (!page) {
    const searched = await query(`generator=search&gsrsearch=${encodeURIComponent(place.name)}&gsrlimit=5`, signal)
    page = best(place, searched, 5)
  }
  return page ? toInfo(page) : EMPTY
}

type CommonsFile = {
  title: string
  imageinfo?: {
    thumburl?: string
    mime?: string
    extmetadata?: { Artist?: { value: string }; LicenseShortName?: { value: string } }
  }[]
}

/** A freely licensed photo taken at the pin whose title names the place. */
async function fetchCommonsPhoto(place: Place, signal: AbortSignal): Promise<Pick<PlaceInfo, "image" | "credit"> | null> {
  const name = normalize(place.name)
  // Very short names would match unrelated titles.
  if (name.length < 5) return null
  const params = new URLSearchParams({
    action: "query",
    generator: "geosearch",
    ggsnamespace: "6",
    ggsradius: "500",
    ggslimit: "100",
    ggscoord: `${place.lat}|${place.lng}`,
    prop: "imageinfo",
    iiprop: "url|mime|extmetadata",
    iiurlwidth: "576",
    iiextmetadatafilter: "Artist|LicenseShortName",
    format: "json",
    formatversion: "2",
    origin: "*",
  })
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { signal })
  if (!res.ok) throw new Error(`Commons ${res.status}`)
  const data = (await res.json()) as { query?: { pages?: CommonsFile[] } }
  for (const { title, imageinfo } of data.query?.pages ?? []) {
    const info = imageinfo?.[0]
    if (info?.mime !== "image/jpeg" || !info.thumburl) continue
    if (!` ${normalize(title)} `.includes(` ${name} `)) continue
    // The artist field is HTML; keep only its text.
    const artist = new DOMParser().parseFromString(info.extmetadata?.Artist?.value ?? "", "text/html").body.textContent?.trim()
    const credit = [artist, info.extmetadata?.LicenseShortName?.value, "Wikimedia Commons"].filter(Boolean).join(" · ")
    return { image: info.thumburl, credit }
  }
  return null
}

/** `cacheable` is false for Google photos (their links expire) and when a source failed, so it's tried again. */
async function fetchPlaceInfo(place: Place, signal: AbortSignal): Promise<{ info: PlaceInfo; cacheable: boolean }> {
  const info = await fetchWikipedia(place, signal)
  if (info.image) return { info, cacheable: true }
  let cacheable = true
  const sources = useGoogle ? [fetchCommonsPhoto, findGooglePhoto] : [fetchCommonsPhoto]
  for (const source of sources) {
    try {
      const photo = await source(place, signal)
      if (photo) return { info: { ...info, ...photo }, cacheable: cacheable && source !== findGooglePhoto }
    } catch {
      signal.throwIfAborted()
      cacheable = false
    }
  }
  return { info, cacheable: cacheable && !useGoogle }
}

/** Restaurants try Yelp first, and fall back to the other sources. */
async function fetchRestaurantInfo(place: Place, signal: AbortSignal): Promise<{ info: PlaceInfo; cacheable: boolean }> {
  const yelp = await findYelpPhoto(place, signal).catch(() => {
    signal.throwIfAborted()
    return null
  })
  if (!yelp) return { ...(await fetchPlaceInfo(place, signal)), cacheable: false }
  const info = await fetchWikipedia(place, signal).catch(() => {
    signal.throwIfAborted()
    return EMPTY
  })
  return { info: { ...info, ...yelp }, cacheable: false }
}

/** Yelp's terms allow keeping its content for at most 24 hours. */
const SESSION_MS = 23 * 3_600_000
/** Uncacheable results, kept only in memory so a card doesn't look its photo up twice. */
const session = new Map<string, { info: PlaceInfo; at: number }>()

function readSession(key: string): PlaceInfo | undefined {
  const hit = session.get(key)
  if (hit && Date.now() - hit.at < SESSION_MS) return hit.info
  session.delete(key)
  return undefined
}

function readCache(): Record<string, PlaceInfo> {
  try {
    return JSON.parse(localStorage.getItem(CACHE_KEY) ?? "{}")
  } catch {
    return {}
  }
}

/** Cache by name + rounded position, so renaming a place looks it up again. */
const cacheKey = (p: Place) => `${p.name}@${p.lat.toFixed(4)},${p.lng.toFixed(4)}${p.wikidata ? `#${p.wikidata}` : ""}`

/** Looks up (and caches) a photo and description for a place. `undefined` while loading. */
export function usePlaceInfo(place: Place, { restaurant = false } = {}): PlaceInfo | undefined {
  const key = cacheKey(place) + (restaurant ? "#restaurant" : "")
  const [state, setState] = useState<{ key: string; info: PlaceInfo | undefined }>(() => ({
    key,
    info: readSession(key) ?? readCache()[key],
  }))
  const info = state.key === key ? state.info : (readSession(key) ?? readCache()[key])

  useEffect(() => {
    if (readSession(key) || readCache()[key]) return
    const ctrl = new AbortController()
    const lookUp = restaurant ? fetchRestaurantInfo : fetchPlaceInfo
    lookUp(place, ctrl.signal)
      .then(({ info: result, cacheable }) => {
        if (cacheable) {
          const cache = readCache()
          cache[key] = result
          localStorage.setItem(CACHE_KEY, JSON.stringify(cache))
        } else {
          session.set(key, { info: result, at: Date.now() })
        }
        setState({ key, info: result })
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setState({ key, info: EMPTY })
      })
    return () => ctrl.abort()
    // `restaurant` and the `place` fields that matter are all in `key`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])

  return info
}

/** An OpenStreetMap tile around the place, used when there's no photo. */
export function mapPreviewTile(lat: number, lng: number, zoom = 16) {
  const n = 2 ** zoom
  const x = Math.floor(((lng + 180) / 360) * n)
  const latRad = (lat * Math.PI) / 180
  const y = Math.floor(((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n)
  return `https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`
}
