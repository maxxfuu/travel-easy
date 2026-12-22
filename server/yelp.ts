import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"

/**
 * Serves /api/yelp-photo while Vite runs (dev and preview), so the Yelp key stays out of the browser.
 * Hosting the built site elsewhere needs the same small proxy there.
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

async function handle(req: IncomingMessage, res: ServerResponse, key: string | undefined) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
    res.end(JSON.stringify(body))
  }
  // Other websites open in the same browser mustn't be able to spend the quota.
  const site = req.headers["sec-fetch-site"]
  if (req.method !== "GET" || (site && site !== "same-origin")) return send(403, { error: "Not allowed." })
  if (!key) return send(200, { enabled: false })

  const query = new URL(req.url ?? "/", "http://localhost").searchParams
  const name = (query.get("name") ?? "").trim().slice(0, 100)
  const lat = Number(query.get("lat") || NaN)
  const lng = Number(query.get("lng") || NaN)
  if (!name || !(Math.abs(lat) <= 90) || !(Math.abs(lng) <= 180)) return send(400, { error: "Invalid place." })

  try {
    const params = new URLSearchParams({
      term: name,
      latitude: String(lat),
      longitude: String(lng),
      radius: "500",
      limit: "10",
    })
    const r = await fetch(`https://api.yelp.com/v3/businesses/search?${params}`, {
      headers: { Authorization: `Bearer ${key}` },
      signal: AbortSignal.timeout(10_000),
    })
    if (!r.ok) {
      // Say why in the terminal: in the app, the card just falls back to another photo.
      console.warn(`[yelp] ${r.status}: ${r.status === 429 ? "request limit reached" : "check YELP_API_KEY and your Yelp plan"}`)
      return send(502, { error: `Yelp couldn't answer (error ${r.status}).` })
    }
    const { businesses } = (await r.json()) as { businesses?: Business[] }
    const found = pickBusiness(name, businesses ?? [])
    send(200, { enabled: true, photo: found && { image: found.image_url, url: found.url } })
  } catch {
    send(502, { error: "Couldn't reach Yelp." })
  }
}

export function yelpProxy(key: string | undefined): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse) => void handle(req, res, key)
  return {
    name: "travel-easy:yelp",
    configureServer: (server) => void server.middlewares.use("/api/yelp-photo", middleware),
    configurePreviewServer: (server) => void server.middlewares.use("/api/yelp-photo", middleware),
  }
}
