import type { AskSky, Spot } from "@shared/api"
import { SkyEvent } from "@shared/api"
import type { z } from "zod"
import type { SentFile } from "./chat-files"
import { ApiRequestError, failureOf, unreachable } from "./api"
import { distanceKm, findNamed, plain, type Named } from "./geo"
import { useGoogle } from "./google"
import { findOnGoogle } from "./google-find"
import { getLang } from "./i18n"
import type { Turn } from "./sky-chat"
import type { Day, Place } from "./types"

/** Asks Sky, the AI, and finds the spots it answers with on the map. */

/** A spot that was found on the map. */
export type FoundSpot = Spot & Named & { id: string }

export const PLATFORMS: Record<NonNullable<Spot["source"]>["platform"], string> = { tiktok: "TikTok", instagram: "Instagram", youtube: "YouTube" }

/** Sky takes a while, but not this long. */
const TIMEOUT_MS = 90_000

/** How far back Sky remembers, and how far back also what was said about each spot. */
const REMEMBER = 30
const REMEMBER_SAID = 8

function earlierOf(turns: Turn[]): z.input<typeof AskSky>["earlier"] {
  const answered = turns.filter((turn) => turn.answer && !turn.sample).slice(-REMEMBER)
  return answered.map(({ question, saw, answer, spots, missing }, i) => ({
    question,
    files: saw,
    answer: answer.slice(0, 4000),
    spots: [...spots.map((s) => (i >= answered.length - REMEMBER_SAID && s.said ? `${s.name}: ${s.said}` : s.name)), ...missing].slice(0, 20),
  }))
}

type Area = Extract<z.output<typeof SkyEvent>, { type: "spots" }>["area"]

/** The question goes with what's planned and was asked before, so the answer can fit around it. */
export async function* askSky(question: string, files: SentFile[], turns: Turn[], tripName: string, places: Place[], days: Day[], signal: AbortSignal): AsyncGenerator<z.output<typeof SkyEvent>> {
  const names = new Map(places.map((p) => [p.id, p.name]))
  const body: z.input<typeof AskSky> = {
    question,
    files,
    earlier: earlierOf(turns),
    language: getLang(),
    trip: {
      name: tripName,
      places: places.map(({ name, address, lat, lng, meal }) => ({ name, address, lat, lng, meal })),
      days: days.map((d) => ({ name: d.name, date: d.date, stops: d.placeIds.flatMap((id) => names.get(id) ?? []) })),
    },
  }
  let res: Response
  try {
    res = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([signal, AbortSignal.timeout(TIMEOUT_MS)]),
    })
  } catch {
    throw unreachable()
  }
  if (!res.ok || !res.body) throw failureOf(res.status, await res.text().catch(() => ""))

  const reader = res.body.pipeThrough(new TextDecoderStream()).getReader()
  let rest = ""
  try {
    for (;;) {
      const { done, value } = await reader.read().catch(() => {
        throw unreachable()
      })
      // It always ends by saying so. Otherwise it broke off.
      if (done) throw unreachable()
      const lines = (rest + value).split("\n")
      rest = lines.pop()!
      for (const line of lines) {
        const event = SkyEvent.parse(JSON.parse(line))
        if (event.type === "done") return
        if (event.type === "error") throw new ApiRequestError(500, event.code, event.message)
        yield event
      }
    }
  } finally {
    void reader.cancel().catch(() => {})
  }
}

/** Near enough to be the same place, when the names agree too. */
const SAME_KM = 0.3
const isPlanned = (spot: Named, places: Place[]) =>
  places.some((p) => distanceKm(p, spot) < SAME_KM && (plain(p.name).includes(plain(spot.name)) || plain(spot.name).includes(plain(p.name))))

/** Finds a spot. With `wider`, also in the region around it if it isn't in the area. "missing" when nothing matches well enough: no pin is better than one in the wrong place. */
export async function locate(spot: Spot, area: Area, places: Place[], signal: AbortSignal, wider = false): Promise<FoundSpot | "planned" | "missing"> {
  const onOsm = () => findNamed([spot.name, spot.localName].filter(Boolean), area, signal)
  const found = await (useGoogle
    ? findOnGoogle(spot, area, signal)
        .then((at) => at ?? (wider ? findOnGoogle(spot, area, signal, true) : null))
        .catch((e: unknown) => {
        signal.throwIfAborted()
        // Its limit may be reached, or the key not allow it.
        console.warn("Google couldn't look up a spot:", e)
        return onOsm()
      })
    : onOsm())
  if (!found) return "missing"
  return isPlanned(found, places) || isPlanned({ ...found, name: spot.name }, places) ? "planned" : { ...spot, ...found, name: spot.name, id: crypto.randomUUID() }
}
