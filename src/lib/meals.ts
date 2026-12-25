import type { Category, Meal, Place } from "./types"
import { t, type Message } from "./i18n"

export const MEALS: { id: Meal; label: Message; /** Shown beside the place, if the label is unclear there. */ tag?: Message }[] = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "night", label: "Night out" },
  { id: "unsure", label: "Not sure", tag: "Meal not sure" },
]

/** The built-in "Restaurants" (even if renamed), or a category the user made for food. */
export const isFoodCategory = (c?: Category) =>
  !!c && (c.id === "eat" || /\b(eats?|eating|food|restaurants?|restaurantes?|comidas?|comer|cafeter[ií]as?|dining|caf[eé]s?)(?!\p{L})|餐|美食|小吃|咖啡/iu.test(c.name))

/** "Lunch" for a food place with a meal picked, otherwise undefined. */
export const mealLabel = (place: Place, category?: Category) => {
  const meal = isFoodCategory(category) ? MEALS.find((m) => m.id === place.meal) : undefined
  return meal && t(meal.tag ?? meal.label)
}
