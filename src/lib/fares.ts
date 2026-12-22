import type { Place, TravelLeg } from "./types"
import { msg } from "./i18n"

/**
 * Compares train routes in Japan by time and price, using NAVITIME through /api/fares (see server/fares.ts).
 * NAVITIME's terms don't allow keeping its data, so results must never be cached or saved with the trip.
 */

/** What a minute saved is worth when picking the best value: about ¥1,800 an hour. */
export const YEN_PER_MINUTE = 30
/** Longer walks aren't offered as a way to save money. */
const MAX_WALK_MIN = 45
/** Trains that cost more than the basic fare. */
const EXTRA_FARE = /^(superexpress_train|sleeper_ultraexpress|ultraexpress_train|express_train|semiexpress_train)$/

export type FareLabel = "Fastest" | "Cheapest" | "Best value"

export type FareOption = {
  minutes: number
  /** IC card price, with the cheapest seat on express trains. Absent when NAVITIME doesn't give one. */
  yen?: number
  transfers: number
  rides: { line: string; from?: string; to?: string }[]
}

type Section = { type: "point"; name?: string } | { type: "move"; move: string; line_name?: string }

export type NavitimeItem = {
  summary: {
    move: {
      time: number
      transit_count?: number
      fare?: Record<string, number>
      reference_fare?: { lowest_total_ic?: number; lowest_total_ticket?: number }
    }
  }
  sections: Section[]
}

export function toOption({ summary: { move }, sections }: NavitimeItem): FareOption {
  const stationAt = (i: number) => {
    const s = sections[i]
    return s?.type === "point" && s.name !== "start" && s.name !== "goal" ? s.name : undefined
  }
  const moves = sections.filter((s) => s.type === "move")
  const rides = sections.flatMap((s, i) =>
    s.type === "move" && s.move !== "walk" ? [{ line: s.line_name ?? msg("Train"), from: stationAt(i - 1), to: stationAt(i + 1) }] : [],
  )
  // The basic fare alone would understate a trip with an express surcharge.
  const basic = moves.some((s) => EXTRA_FARE.test(s.move)) ? undefined : (move.fare?.unit_48 ?? move.fare?.unit_0)
  const yen = move.reference_fare?.lowest_total_ic ?? move.reference_fare?.lowest_total_ticket ?? basic
  return { minutes: move.time, yen: rides.length ? yen : 0, transfers: move.transit_count ?? 0, rides }
}

/** The fastest, cheapest and best value routes. One route can be more than one of these. */
export function pickBest(options: FareOption[]): { option: FareOption; labels: FareLabel[] }[] {
  const priced = options.filter((o) => o.yen !== undefined)
  const lowest = (list: FareOption[], score: (o: FareOption) => number, tie: (o: FareOption) => number) =>
    list.reduce<FareOption | undefined>(
      (best, o) => (!best || score(o) < score(best) || (score(o) === score(best) && tie(o) < tie(best)) ? o : best),
      undefined,
    )
  const minutes = (o: FareOption) => o.minutes
  const yen = (o: FareOption) => o.yen ?? Infinity
  const picks: [FareLabel, FareOption | undefined][] = [
    ["Best value", lowest(priced, (o) => yen(o) + o.minutes * YEN_PER_MINUTE, minutes)],
    ["Fastest", lowest(options, minutes, yen)],
    ["Cheapest", lowest(priced, yen, minutes)],
  ]
  const rows = new Map<FareOption, FareLabel[]>()
  for (const [label, option] of picks) if (option) rows.set(option, [...(rows.get(option) ?? []), label])
  return [...rows].map(([option, labels]) => ({ option, labels }))
}

/** Roughly Japan: enough to avoid asking NAVITIME about other countries. */
const inJapan = (p: Place) =>
  p.lat > 24 && p.lat < 45.6 && p.lng > 122.9 && p.lng < 146 && !(p.lat > 34.75 && p.lng < 130.5)

/** Short walks have nothing to compare. */
export const canCompareFares = (from: Place, to: Place, leg: TravelLeg) =>
  inJapan(from) && inJapan(to) && (!!leg.noTransit || !!leg.others?.length || leg.steps.some((s) => s.mode !== "walk"))

/** Today's date in Japan, plus one day. */
const tomorrowInJapan = () => new Date(Date.now() + 33 * 3_600_000).toISOString().slice(0, 10)

/** Uses two of the plan's monthly requests. */
export async function compareFares(from: Place, to: Place, leg: TravelLeg, date: string) {
  const tomorrow = tomorrowInJapan()
  const params = new URLSearchParams({
    start: `${from.lat.toFixed(6)},${from.lng.toFixed(6)}`,
    goal: `${to.lat.toFixed(6)},${to.lng.toFixed(6)}`,
    start_time: `${date > tomorrow ? date : tomorrow}T10:00:00`,
  })
  const res = await fetch(`/api/fares?${params}`, { cache: "no-store" }).catch(() => null)
  const body = (await res?.json().catch(() => null)) as { items?: NavitimeItem[]; error?: string } | null | undefined
  if (!res?.ok || !body?.items) throw new Error(body?.error ?? msg("Fares aren't available here. Run the app with npm run dev."))

  const options = body.items.map(toOption)
  const walk = leg.steps.every((s) => s.mode === "walk") ? leg.minutes : leg.others?.find((o) => o.mode === "walk")?.minutes
  if (walk !== undefined && walk <= MAX_WALK_MIN) options.push({ minutes: walk, yen: 0, transfers: 0, rides: [] })
  return pickBest(options)
}
