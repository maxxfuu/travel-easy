import type { Budget } from "@shared/api"
import { spendingOf } from "../../shared/spending"
import { getLang, locale, t } from "./i18n"
import { getTrip } from "./library"

const written = ({ amount, currency }: Budget) =>
  new Intl.NumberFormat(locale(), { style: "currency", currency, maximumFractionDigits: Number.isInteger(amount) ? 0 : undefined }).format(amount)

/** Where the budget stands. Empty without one. */
export function budgetLine(trip: Parameters<typeof spendingOf>[0]): string {
  const { budget, planned, left = 0, estimated, notCounted } = spendingOf(trip)
  if (!budget) return ""
  const money = (amount: number) => written({ amount, currency: budget.currency })
  const about = { planned: money(planned[0].amount), budget: money(budget.amount) }
  return [
    left < 0 ? t("Budget: about {planned} is planned, {over} over the {budget} you set.", { ...about, over: money(-left) }) : t("Budget: about {planned} of {budget} is planned, {left} left.", { ...about, left: money(left) }),
    ...(estimated ? [t("Some of these costs are estimates.")] : []),
    ...(notCounted.length > 0 ? [t("Not counted, in another currency: {list}.", { list: notCounted.map(written).join(", ") })] : []),
  ].join(getLang() === "zh" ? "" : " ")
}

/**
 * Remembers what the trip costs before an answer. What this gives back is for under it: where the budget stands once
 * everything is in, or nothing if that's the same. The server can't say, as it never hears what wasn't on the map.
 */
export function watchBudget(): () => string {
  const { id } = getTrip()
  const before = JSON.stringify(spendingOf(getTrip()))
  return () => (getTrip().id !== id || JSON.stringify(spendingOf(getTrip())) === before ? "" : budgetLine(getTrip()))
}
