import type { Display } from "@shared/api"
import { change, getTrip, setDisplay, useData } from "./library"
import { cleanCategoryName, cleanDayName, cleanNotes, cleanPlace } from "./itinerary"
import type { Candidate, Category, Day, Place, TravelLeg } from "./types"

const uid = () => crypto.randomUUID()

/** A new section starts folded, like the others did. */
function fold(field: "collapsedCategories" | "collapsedDays", sections: { id: string }[], id: string) {
  const folded = getTrip().display[field]
  setDisplay({ [field]: sections.map((s) => s.id).filter((x) => x === id || folded.includes(x)) })
}

/** `now`, with the listed ones at the end in their order. Any that are gone stay gone. */
const inOrder = (now: readonly string[], listed: string[]) => [...now.filter((id) => !listed.includes(id)), ...new Set(listed.filter((id) => now.includes(id)))]

// Each of these shows its change at once and queues one request, see `change`.
export const actions = {
  // ---- Categories ----

  addCategory(name: string, color: string) {
    const category: Category = { id: uid(), name: cleanCategoryName(name), color }
    change("POST", "/categories", category)
    fold("collapsedCategories", getTrip().categories, category.id)
    return category
  },

  updateCategory(id: string, patch: Partial<Omit<Category, "id">>) {
    change("PATCH", `/categories/${id}`, { ...patch, ...(patch.name !== undefined && { name: cleanCategoryName(patch.name) }) })
  },

  /** Deletes a category and every place saved under it. */
  deleteCategory(id: string) {
    change("DELETE", `/categories/${id}`)
  },

  // ---- Places ----

  addPlace(candidate: Candidate, categoryId: string, dayIds: string[] = []) {
    const place: Place = { ...cleanPlace({ ...candidate, createdAt: Date.now() }), id: uid(), categoryId }
    change("POST", "/places", { place, dayIds })
    return place
  },

  /** A field set to undefined is cleared. */
  updatePlace(id: string, patch: Partial<Omit<Place, "id" | "createdAt">>) {
    const clean = "notes" in patch ? { ...patch, notes: cleanNotes(patch.notes) } : patch
    change("PATCH", `/places/${id}`, Object.fromEntries(Object.entries(clean).map(([k, v]) => [k, v ?? null])))
  },

  /** Puts a place in a category before another one there, or at the end. It may come from another category. */
  placeBefore(id: string, categoryId: string, beforeId: string | null) {
    const placeIds = getTrip().places.flatMap((p) => (p.categoryId === categoryId && p.id !== id ? [p.id] : []))
    const at = beforeId === null ? -1 : placeIds.indexOf(beforeId)
    placeIds.splice(at < 0 ? placeIds.length : at, 0, id)
    change("PUT", `/categories/${categoryId}/places`, { placeIds })
  },

  /** Puts these in this order, after what else is in the category. Does nothing if they are already. */
  orderPlaces(categoryId: string, listed: string[]) {
    const now = getTrip().places.flatMap((p) => (p.categoryId === categoryId ? [p.id] : []))
    const placeIds = inOrder(now, listed)
    if (placeIds.join() !== now.join()) change("PUT", `/categories/${categoryId}/places`, { placeIds })
  },

  /** Deletes a place everywhere, including from any days it was planned on. */
  deletePlace(id: string) {
    change("DELETE", `/places/${id}`)
  },

  // ---- Days ----

  addDay(name: string, date: string) {
    const day = { id: uid(), name: cleanDayName(name), date }
    change("POST", "/days", day)
    fold("collapsedDays", getTrip().days, day.id)
    return { ...day, placeIds: [] } as Day
  },

  updateDay(id: string, patch: Partial<Pick<Day, "name" | "date">>) {
    change("PATCH", `/days/${id}`, { ...patch, ...(patch.name !== undefined && { name: cleanDayName(patch.name) }) })
  },

  /** Deletes the day only; its places stay saved. */
  deleteDay(id: string) {
    change("DELETE", `/days/${id}`)
  },

  addPlaceToDay(dayId: string, placeId: string) {
    const day = getTrip().days.find((d) => d.id === dayId)
    if (day && !day.placeIds.includes(placeId)) change("PUT", `/days/${dayId}/stops/${placeId}`)
  },

  removePlaceFromDay(dayId: string, placeId: string) {
    change("DELETE", `/days/${dayId}/stops/${placeId}`)
  },

  /** Reorders a day's stops and saves how to travel between them. */
  applyRoute(dayId: string, placeIds: string[], legs: TravelLeg[]) {
    // Some may have been deleted, here or on another device, while the route was worked out.
    const { places } = getTrip()
    const known = new Set(places.map((p) => p.id))
    change("PUT", `/days/${dayId}/route`, { placeIds: placeIds.filter((id) => known.has(id)), legs: legs.filter((l) => known.has(l.fromId) && known.has(l.toId)) })
  },

  /** The same for the stops of a day. */
  orderStops(dayId: string, listed: string[]) {
    const now = getTrip().days.find((d) => d.id === dayId)?.placeIds ?? []
    const placeIds = inOrder(now, listed)
    if (placeIds.join() !== now.join()) change("PUT", `/days/${dayId}/stops`, { placeIds })
  },

  /** Moves a stop within a day by `delta` positions (−1 = earlier, +1 = later). */
  moveStop(dayId: string, placeId: string, delta: number) {
    const placeIds = [...(getTrip().days.find((d) => d.id === dayId)?.placeIds ?? [])]
    const from = placeIds.indexOf(placeId)
    const to = from + delta
    if (from < 0 || to < 0 || to >= placeIds.length) return
    placeIds.splice(to, 0, ...placeIds.splice(from, 1))
    change("PUT", `/days/${dayId}/stops`, { placeIds })
  },

  /** How it's being looked at: the tab, filters and folded sections. */
  setDisplay: (display: Partial<Display>) => setDisplay(display),
}

/** The open itinerary and everything that can be done to it. Only for once it's loaded. */
export function useTravelStore() {
  const { categories, places, days, display } = useData()!.trip
  return { categories: categories as Category[], places: places as Place[], days: days as Day[], display, ...actions }
}

export type TravelStore = ReturnType<typeof useTravelStore>
