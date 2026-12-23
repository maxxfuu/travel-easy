import { randomUUID } from "node:crypto"
import type { Config } from "../shared/api.js"
import { afterwards } from "./http.js"
import { scrambled } from "./usage.js"

// What people do, counted in PostHog. Never what they typed, their places, or who they are: a person is only a code.

const HOST = "https://eu.i.posthog.com"
/** What someone chose, set by src/lib/metrics.ts. */
const CHOICE = /(?:^|;\s*)skyhop-metrics=(yes|no)(?:;|$)/
/** Where people have to be asked before they're followed: the EU, Iceland, Liechtenstein, Norway, the UK and Switzerland. */
const ASK_FIRST = new Set("AT BE BG HR CY CZ DE DK EE ES FI FR GR HU IE IT LT LU LV MT NL PL PT RO SE SI SK IS LI NO GB CH".split(" "))

/** Previews stay out of the numbers. The key is public: it can only add events, not read them. */
function projectKey() {
  const key = process.env.SKYHOP_POSTHOG_KEY?.trim() ?? ""
  return key.startsWith("phc_") && process.env.VERCEL_ENV !== "preview" ? key : null
}

/** Vercel sets it. Unknown counts as somewhere that people have to be asked. */
const countryOf = (headers: Headers) => headers.get("x-vercel-ip-country")
const asksFirst = (headers: Headers) => ASK_FIRST.has(countryOf(headers) ?? "GB")

export function metricsConfig(headers: Headers): Config["metrics"] {
  const key = projectKey()
  return key ? { key, askFirst: asksFirst(headers) } : null
}

/** Whether what someone does may be seen as the acts of one person. Otherwise each is counted on its own. */
function mayFollow(headers: Headers) {
  const choice = CHOICE.exec(headers.get("cookie") ?? "")?.[1]
  if (choice) return choice === "yes"
  // A browser that says no for them.
  return headers.get("sec-gpc") !== "1" && !asksFirst(headers)
}

/** The same person in the browser and here, but no use for finding them in our database. */
export const codeOf = (userId: string) => (projectKey() ? scrambled("metrics", userId) : null)

type Value = string | number | boolean | null | undefined

/** Counts one thing. Nobody waits for it, and nothing breaks when PostHog does. Without headers it isn't from a visit. */
export function count(event: string, userId: string, headers: Headers | null, properties: Record<string, Value> = {}) {
  const key = projectKey()
  if (!key) return
  const follow = !headers || mayFollow(headers)
  const body = {
    api_key: key,
    event,
    distinct_id: follow ? codeOf(userId) : randomUUID(),
    properties: {
      ...properties,
      ...(headers && { country: countryOf(headers) }),
      $process_person_profile: follow,
      // It would find our server.
      $geoip_disable: true,
      $lib: "skyhop-server",
    },
  }
  const sending = fetch(`${HOST}/i/v0/e/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(5000),
  })
  afterwards(sending.catch(() => {}))
}
