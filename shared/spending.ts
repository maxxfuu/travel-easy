import type { Budget, Cost } from "./api.js"

// What a trip costs, added up. For Sky on the server, and for the line under its answer in the browser.

const cents = (n: number) => Math.round(n * 100) / 100

export type Spending = {
  budget?: Budget
  /** By currency. With a budget, only its own currency counts towards it. */
  planned: Budget[]
  left?: number
  /** Some of it is only about what it costs. */
  estimated: boolean
  notCounted: Budget[]
}

export function spendingOf({ budget, places }: { budget?: Budget; places: readonly { cost?: Cost }[] }): Spending {
  const sums = new Map<string, number>(budget && [[budget.currency, 0]])
  for (const { cost } of places) if (cost) sums.set(cost.currency, cents((sums.get(cost.currency) ?? 0) + cost.amount))
  const all = [...sums].map(([currency, amount]) => ({ amount, currency }))
  const counts = (m: { currency: string }) => !budget || m.currency === budget.currency
  return {
    budget,
    planned: all.filter(counts),
    left: budget && cents(budget.amount - sums.get(budget.currency)!),
    estimated: places.some((p) => p.cost?.estimate && counts(p.cost)),
    notCounted: all.filter((m) => !counts(m)),
  }
}

/** The nights of a stay: on these days, and any others with a date in it. */
type Stay = { dayIds: readonly string[]; checkIn: string; checkOut: string; cost: Cost }

/**
 * What a hotel costs with this stay. `now` is what it costs so far, and `days` are those it's on: a stay on other nights
 * is added to, and another price for the same nights takes the place of the old one.
 */
export function costWithStay(now: Cost | undefined, days: readonly { id?: string; date: string }[], { dayIds, checkIn, checkOut, cost }: Stay): Cost {
  const others = days.filter((d) => !(d.id && dayIds.includes(d.id)) && !(d.date >= checkIn && d.date < checkOut)).length
  if (!now || now.currency !== cost.currency || others === 0) return cost
  // Only part of its nights are priced again, so the rest is about its share.
  const kept = cents((now.amount * others) / days.length)
  return { ...cost, amount: cents(kept + cost.amount), estimate: cost.estimate || now.estimate || others < days.length }
}
