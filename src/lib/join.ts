import { FIRST_CATEGORIES } from "../../shared/api"
import type { Invitation } from "@shared/api"
import { categoryName, count, getLang } from "./i18n"

const COUNTED = { destinations: "destination", stays: "stay", eat: "restaurant" } as const

/** "3 days, 11 destinations, 1 stay". Categories they named themselves keep their name. */
export function contentsOf({ dayCount, categories }: Invitation) {
  const parts = categories.flatMap(({ id, name, placeCount }) => {
    if (!placeCount) return []
    const first = FIRST_CATEGORIES.find((c) => c.id === id && c.name === name)
    return [first ? count(placeCount, COUNTED[first.id as keyof typeof COUNTED]) : `${placeCount} ${categoryName(name)}`]
  })
  return [count(dayCount, "day"), ...parts].join(getLang() === "zh" ? "、" : ", ")
}
