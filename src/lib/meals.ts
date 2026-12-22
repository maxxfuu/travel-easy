import type { Category, Meal, Place } from "./types"

export const MEALS: { id: Meal; label: string; /** Shown beside the place, if the label is unclear there. */ tag?: string }[] = [
  { id: "breakfast", label: "Breakfast" },
  { id: "lunch", label: "Lunch" },
  { id: "dinner", label: "Dinner" },
  { id: "unsure", label: "Not sure", tag: "Meal not sure" },
]

/** The built-in "Places to Eat" (even if renamed), or a category the user made for food. */
export const isFoodCategory = (c?: Category) =>
  !!c && (c.id === "eat" || /\b(eats?|eating|food|restaurants?|dining|caf[eé]s?)(?!\p{L})/iu.test(c.name))

/** "Lunch" for a food place with a meal picked, otherwise undefined. */
export const mealLabel = (place: Place, category?: Category) => {
  const meal = isFoodCategory(category) ? MEALS.find((m) => m.id === place.meal) : undefined
  return meal?.tag ?? meal?.label
}
