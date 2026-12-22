import type { IncomingMessage, ServerResponse } from "node:http"
import type { Plugin } from "vite"

/**
 * Serves /api/fares while Vite runs (dev and preview), so the NAVITIME key stays out of the browser.
 * Hosting the built site elsewhere needs the same small proxy there.
 * NAVITIME's terms don't allow storing its data, so nothing here is cached or logged.
 */
const HOST = "navitime-route-totalnavi.p.rapidapi.com"
const POINT = /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/

const ERRORS: Record<number, string> = {
  401: "NAVITIME didn't accept the API key. Check NAVITIME_API_KEY in .env.local.",
  403: "NAVITIME refused the request. Check the API key, and that you've subscribed to a plan on RapidAPI.",
  429: "NAVITIME is limiting requests right now. Try again in a minute.",
}

async function handle(req: IncomingMessage, res: ServerResponse, key: string | undefined) {
  const send = (status: number, body: unknown) => {
    res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" })
    res.end(JSON.stringify(body))
  }
  // Other websites open in the same browser mustn't be able to spend the quota.
  const site = req.headers["sec-fetch-site"]
  if (req.method !== "GET" || (site && site !== "same-origin")) return send(403, { error: "Not allowed." })
  if (!key) return send(503, { error: "Fares need a free NAVITIME key. See the README, under “Fares in Japan”." })

  const query = new URL(req.url ?? "/", "http://localhost").searchParams
  const start = query.get("start") ?? ""
  const goal = query.get("goal") ?? ""
  const startTime = query.get("start_time") ?? ""
  if (!POINT.test(start) || !POINT.test(goal) || !TIME.test(startTime)) return send(400, { error: "Invalid trip." })

  try {
    const items: unknown[] = []
    // "fare" makes NAVITIME look for cheaper routes, rather than only sorting the quick ones.
    // One at a time, because it sometimes turns away simultaneous requests.
    for (const order of ["time", "fare"]) {
      const params = new URLSearchParams({ start, goal, start_time: startTime, order, limit: "5" })
      const ask = () =>
        fetch(`https://${HOST}/route_transit?${params}`, {
          headers: { "x-rapidapi-key": key, "x-rapidapi-host": HOST },
          signal: AbortSignal.timeout(20_000),
        })
      let r = await ask()
      const usedUp = r.headers.get("x-ratelimit-requests-remaining") === "0"
      if (r.status === 429 && !usedUp) {
        await new Promise((resolve) => setTimeout(resolve, 2000))
        r = await ask()
      }
      if (!r.ok) {
        const known = r.status === 429 && usedUp ? "This month's NAVITIME requests are used up." : ERRORS[r.status]
        return send(502, { error: known ?? `NAVITIME couldn't answer (error ${r.status}).` })
      }
      items.push(...(((await r.json()) as { items?: unknown[] }).items ?? []))
    }
    send(200, { items })
  } catch {
    send(502, { error: "Couldn't reach NAVITIME. Try again in a minute." })
  }
}

export function faresProxy(key: string | undefined): Plugin {
  const middleware = (req: IncomingMessage, res: ServerResponse) => void handle(req, res, key)
  return {
    name: "travel-easy:fares",
    configureServer: (server) => void server.middlewares.use("/api/fares", middleware),
    configurePreviewServer: (server) => void server.middlewares.use("/api/fares", middleware),
  }
}
