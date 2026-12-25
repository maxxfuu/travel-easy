import { distanceKm, nextIsoDate, todayIso } from "./geo"
import type { Day, Place } from "./types"

/** Which places can share somewhere to stay, and which nights are spent where. */

type Point = { lat: number; lng: number }

/** Places further apart than this need separate stays, e.g. Tokyo and Kyoto. */
const SAME_BASE_KM = 25

/** Groups places that can share one base; each is within reach of another in its group. */
export function groupByBase<T extends Point>(places: T[]): T[][] {
  const groups: T[][] = []
  for (const p of places) {
    const near = groups.filter((g) => g.some((q) => distanceKm(p, q) <= SAME_BASE_KM))
    for (const g of near) groups.splice(groups.indexOf(g), 1)
    groups.push([...near.flat(), p])
  }
  return groups
}

export const middleOf = (points: Point[]): Point => ({
  lat: points.reduce((s, p) => s + p.lat, 0) / points.length,
  lng: points.reduce((s, p) => s + p.lng, 0) / points.length,
})

/** The two that are furthest apart. */
function ends<T extends Point>(points: T[]) {
  let far = { a: points[0], b: points[0], km: 0 }
  for (const [i, a] of points.entries())
    for (const b of points.slice(i + 1)) {
      const km = distanceKm(a, b)
      if (km > far.km) far = { a, b, km }
    }
  return far
}

export const widthOf = (points: Point[]) => ends(points).km

/** In two, each place with the side it's closest to. */
function halve<T extends Point>(points: T[]): [T[], T[]] {
  const { a, b } = ends(points)
  let middles: [Point, Point] = [a, b]
  let sides: [T[], T[]] = [[], []]
  for (let i = 0; i < 10; i++) {
    const next: [T[], T[]] = [[], []]
    for (const p of points) next[distanceKm(p, middles[0]) <= distanceKm(p, middles[1]) ? 0 : 1].push(p)
    if (!next[0].length || !next[1].length) break
    sides = next
    middles = [middleOf(next[0]), middleOf(next[1])]
  }
  return sides
}

/** Splits places that hang together as a long chain, like a coast, until each part is at most this wide or there are `most` parts. */
export function splitWide<T extends Point>(places: T[], km: number, most: number): T[][] {
  const parts = [places]
  while (parts.length < most) {
    const widest = parts.reduce((a, b) => (widthOf(b) > widthOf(a) ? b : a))
    if (widthOf(widest) <= km) break
    parts.splice(parts.indexOf(widest), 1, ...halve(widest))
  }
  return parts
}

type Dates = { checkIn?: string; checkOut?: string }

/** Dates of the days that visit these places, when they're still ahead. */
export function datesFor(places: Place[], days: Day[]): Dates {
  const ids = new Set(places.map((p) => p.id))
  const dates = days.filter((d) => d.date && d.placeIds.some((id) => ids.has(id))).map((d) => d.date).sort()
  if (!dates.length || dates[0] < todayIso()) return {}
  return { checkIn: dates[0], checkOut: nextIsoDate(dates.at(-1)!) }
}

/**
 * Shares the nights out over the parts of one region, so that no night has two beds. Each part gets days in a row, as
 * nobody wants to go back and forth between hotels, in the order that keeps the driving between a bed and its days shortest.
 */
export function sharedDates(parts: Place[][], days: Day[]): Dates[] {
  if (parts.length === 1) return [datesFor(parts[0], days)]
  const places = new Map(parts.flat().map((p) => [p.id, p]))
  const stopsOf = (d: Day) => d.placeIds.flatMap((id) => places.get(id) ?? [])
  const visits = days.filter((d) => d.date && stopsOf(d).length > 0).sort((a, b) => a.date.localeCompare(b.date))
  // One that no day goes to gets no nights.
  const used = parts.flatMap((part, i) => (visits.some((d) => stopsOf(d).some((p) => part.includes(p))) ? [i] : []))
  // Fewer days than parts: they can't all have a night.
  if (used.length > visits.length) return parts.map((p) => datesFor(p, days))
  const far = used.map((i) => {
    const middle = middleOf(parts[i])
    return visits.map((d) => stopsOf(d).reduce((s, p) => s + distanceKm(middle, p), 0) / stopsOf(d).length)
  })

  type Plan = { km: number; blocks: { part: number; from: number; to: number }[] }
  /** The best way to spend the first days, for each set of parts already stayed in. */
  let plans = new Map<string, Plan>([["0|0", { km: 0, blocks: [] }]])
  for (let n = 0; n < used.length; n++) {
    const next = new Map<string, Plan>()
    for (const [key, plan] of plans) {
      const [done, from] = key.split("|").map(Number)
      for (const [u, part] of used.entries()) {
        if (done & (1 << u)) continue
        let km = plan.km
        for (let to = from + 1; to <= visits.length - (used.length - n - 1); to++) {
          km += far[u][to - 1]
          const id = `${done | (1 << u)}|${to}`
          if (km < (next.get(id)?.km ?? Infinity)) next.set(id, { km, blocks: [...plan.blocks, { part, from, to }] })
        }
      }
    }
    plans = next
  }
  const best = plans.get(`${(1 << used.length) - 1}|${visits.length}`)
  const planned = days.filter((d) => d.date && d.placeIds.length > 0).map((d) => d.date).sort()
  return parts.map((_, i) => {
    const block = best?.blocks.find((b) => b.part === i)
    if (!block) return {}
    const [first, last] = [visits[block.from].date, visits[block.to - 1].date]
    if (first < todayIso()) return {}
    // Until they leave for the next part, unless they go somewhere else in between.
    const leaving = block.to < visits.length ? planned.find((d) => d > last) : undefined
    return { checkIn: first, checkOut: leaving ?? nextIsoDate(last) }
  })
}
