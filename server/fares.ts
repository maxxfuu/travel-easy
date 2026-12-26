import type { Db } from "./db/client.js"
import { ApiFailure } from "./http.js"
import { dailyLimit, sharedLimit } from "./usage.js"

/**
 * Compares train routes in Japan through NAVITIME, so its key stays out of the browser.
 * NAVITIME's terms don't allow storing its data, so nothing here is cached or logged.
 */
const HOST = "navitime-route-totalnavi.p.rapidapi.com"
const POINT = /^-?\d{1,2}(\.\d+)?,-?\d{1,3}(\.\d+)?$/
const TIME = /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d$/
/** Vercel stops the function after 30 seconds. */
const TIMEOUT_MS = 25_000

const NOT_SET_UP = "Fares aren't available right now."
const BUSY = "NAVITIME isn't answering. Try again in a minute."
const USED_UP = "This month's fare lookups are used up."

/** Everyone shares the plan's monthly requests. */
const spend = dailyLimit("fares", 20, "That's a lot of fares for one day. Try again tomorrow.")
/** Each asks NAVITIME two to four times. Change it with the plan on RapidAPI. */
const share = sharedLimit("fares", 100, NOT_SET_UP)

export async function findFares(db: Db, query: URLSearchParams, userId: string): Promise<{ items: unknown[] }> {
  const key = process.env.NAVITIME_API_KEY
  if (!key) throw new ApiFailure("unavailable", NOT_SET_UP)
  const start = query.get("start") ?? ""
  const goal = query.get("goal") ?? ""
  const startTime = query.get("start_time") ?? ""
  if (!POINT.test(start) || !POINT.test(goal) || !TIME.test(startTime)) throw new ApiFailure("bad_request", "Invalid trip.")
  await spend(db, userId)
  await share(db)

  const signal = AbortSignal.timeout(TIMEOUT_MS)
  try {
    const items: unknown[] = []
    // "fare" makes NAVITIME look for cheaper routes, rather than only sorting the quick ones.
    // One at a time, because it sometimes turns away simultaneous requests.
    for (const order of ["time", "fare"]) {
      const params = new URLSearchParams({ start, goal, start_time: startTime, order, limit: "5" })
      const ask = () => fetch(`https://${HOST}/route_transit?${params}`, { headers: { "x-rapidapi-key": key, "x-rapidapi-host": HOST }, signal })
      let r = await ask()
      const usedUp = r.headers.get("x-ratelimit-requests-remaining") === "0"
      if (r.status === 429 && !usedUp) {
        await new Promise((resolve) => setTimeout(resolve, 2000))
        r = await ask()
      }
      if (!r.ok) {
        console.warn(`fares: NAVITIME answered ${r.status}${r.status === 401 || r.status === 403 ? ". Check NAVITIME_API_KEY and the RapidAPI plan." : ""}`)
        throw new ApiFailure("unavailable", r.status === 429 && usedUp ? USED_UP : r.status === 401 || r.status === 403 ? NOT_SET_UP : BUSY)
      }
      items.push(...(((await r.json()) as { items?: unknown[] }).items ?? []))
    }
    return { items }
  } catch (e) {
    throw e instanceof ApiFailure ? e : new ApiFailure("unavailable", BUSY)
  }
}
