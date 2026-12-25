import { msg } from "./i18n"
import { isNight, planMeals, type PlannedMeal } from "./meal-guess"
import { isFoodCategory } from "./meals"
import { planRoute, type RoutePlan, type StopKind } from "./route"
import type { Category, Place } from "./types"

/** The best order for a day, meals included, for the "Best route" button and for Sky. Changes nothing. */
export async function bestRoute(
  stops: Place[],
  {
    date,
    categories,
    bikes,
    chosenMeals = {},
    signal,
    onProgress = () => {},
  }: { date: string; categories: Category[]; bikes: boolean; /** They win over tags and guesses. */ chosenMeals?: Record<string, PlannedMeal["meal"]>; signal: AbortSignal; onProgress?: (message: string) => void },
): Promise<{ plan: RoutePlan; meals: Map<string, PlannedMeal> }> {
  const category = (p: Place) => categories.find((c) => c.id === p.categoryId)
  // Sky puts a whole trip in one category, and says which places are for a meal.
  const food = stops.filter((p) => isFoodCategory(category(p)) || chosenMeals[p.id] || (isNight(p) && p.categoryId !== "stays") || (p.meal && p.categoryId !== "destinations" && p.categoryId !== "stays"))
  onProgress(msg("Working out which meal each food place suits…"))
  const meals = await planMeals(food.map((p) => (chosenMeals[p.id] ? { ...p, meal: chosenMeals[p.id] } : p)), signal)
  const kinds = stops.map((p): StopKind => meals.get(p.id)?.meal ?? (p.categoryId === "stays" ? "stay" : "sight"))
  return { plan: await planRoute(stops, { date, kinds, bikes, signal, onProgress }), meals }
}
