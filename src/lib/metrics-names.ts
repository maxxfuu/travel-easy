// What the metrics may say about an address or a change. Apart from the rest, so the tests can run it without a browser.

/** Which campaign someone came from is worth knowing. Anything else in an address may be a secret, like a reset link's. */
export function cleanUrl(url: string) {
  if (!/^https?:\/\//.test(url) || !URL.canParse(url)) return url
  const at = new URL(url)
  for (const name of [...at.searchParams.keys()]) if (!/^(utm_\w+|ref|plan)$/.test(name)) at.searchParams.delete(name)
  return `${at.origin}${at.pathname}${at.search}`
}

const PARTS: Record<string, string> = { places: "place", days: "day", categories: "category", route: "route", trip: "trip" }
const HOW: Record<string, string> = { POST: "added", PUT: "added", PATCH: "changed", DELETE: "removed" }
/** A change to a trip, by its request: "place added". Only which kind, not what's in it. */
export function nameOfChange(method: string, path: string) {
  const [, list, , part, , inside] = path.split("/")
  if (list !== "itineraries") return null
  if (method === "PUT" && inside === "places") return "places sorted"
  if (method === "PUT" && !inside && (part === "days" || part === "categories")) return `${part} sorted`
  const what = (inside && PARTS[inside]) || (inside === "stops" ? "stop" : part ? PARTS[part] : "trip")
  return what ? `${what} ${HOW[method] ?? "changed"}` : null
}
