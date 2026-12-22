import { useCallback, useEffect, useState } from "react"
import { CATEGORY_COLORS, type Candidate, type Category, type Day, type Place, type TravelLeg } from "./types"

export const STORAGE_KEY = "travel-easy:v1"
/** Saved alongside the data so each upgrade in `load` runs only once. 2 = added "Places to Eat". */
export const DATA_VERSION = 2

export type State = {
  categories: Category[]
  places: Place[]
  days: Day[]
}

const uid = () => crypto.randomUUID()

const EAT_CATEGORY: Category = { id: "eat", name: "Places to Eat", color: CATEGORY_COLORS[2] }

const DEFAULT_STATE: State = {
  categories: [
    { id: "destinations", name: "Destinations", color: CATEGORY_COLORS[0] },
    { id: "stays", name: "Places to Stay", color: CATEGORY_COLORS[1] },
    EAT_CATEGORY,
  ],
  places: [],
  days: [],
}

/** Adds "Places to Eat" to data saved before it existed, in a colour that isn't taken. */
function withEatCategory(categories: Category[]): Category[] {
  if (categories.some((c) => c.id === EAT_CATEGORY.id || c.name.trim().toLowerCase() === "places to eat")) return categories
  const isFree = (color: string) => !categories.some((c) => c.color === color)
  const color = isFree(EAT_CATEGORY.color) ? EAT_CATEGORY.color : (CATEGORY_COLORS.find(isFree) ?? EAT_CATEGORY.color)
  return [...categories, { ...EAT_CATEGORY, color }]
}

function load(): State {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return DEFAULT_STATE
    const parsed = JSON.parse(raw) as Partial<State> & { version?: number }
    if (!Array.isArray(parsed.categories) || !Array.isArray(parsed.places)) return DEFAULT_STATE
    // Data saved before days existed has no `days` key.
    const categories = (parsed.version ?? 1) < 2 ? withEatCategory(parsed.categories) : parsed.categories
    return { categories, places: parsed.places, days: parsed.days ?? [] }
  } catch {
    return DEFAULT_STATE
  }
}

/** Drops references to places that no longer exist. */
function pruneDays(days: Day[], places: Place[]): Day[] {
  const ids = new Set(places.map((p) => p.id))
  return days.map((d) => ({ ...d, placeIds: d.placeIds.filter((id) => ids.has(id)) }))
}

/** All trip data, persisted to localStorage on every change. */
export function useTravelStore() {
  const [state, setState] = useState<State>(load)

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...state, version: DATA_VERSION }))
  }, [state])

  // ---- Categories ----

  const addCategory = useCallback((name: string, color: string) => {
    const category: Category = { id: uid(), name, color }
    setState((s) => ({ ...s, categories: [...s.categories, category] }))
    return category
  }, [])

  const updateCategory = useCallback((id: string, patch: Partial<Omit<Category, "id">>) => {
    setState((s) => ({
      ...s,
      categories: s.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)),
    }))
  }, [])

  /** Deletes a category and every place saved under it. */
  const deleteCategory = useCallback((id: string) => {
    setState((s) => {
      const places = s.places.filter((p) => p.categoryId !== id)
      return { categories: s.categories.filter((c) => c.id !== id), places, days: pruneDays(s.days, places) }
    })
  }, [])

  // ---- Places ----

  const addPlace = useCallback((candidate: Candidate, categoryId: string, dayIds: string[] = []) => {
    const place: Place = { ...candidate, id: uid(), categoryId, createdAt: Date.now() }
    setState((s) => ({
      ...s,
      places: [...s.places, place],
      days: s.days.map((d) => (dayIds.includes(d.id) ? { ...d, placeIds: [...d.placeIds, place.id] } : d)),
    }))
    return place
  }, [])

  const updatePlace = useCallback((id: string, patch: Partial<Omit<Place, "id">>) => {
    setState((s) => ({
      ...s,
      places: s.places.map((p) => (p.id === id ? { ...p, ...patch } : p)),
    }))
  }, [])

  /** Deletes a place everywhere, including from any days it was planned on. */
  const deletePlace = useCallback((id: string) => {
    setState((s) => {
      const places = s.places.filter((p) => p.id !== id)
      return { ...s, places, days: pruneDays(s.days, places) }
    })
  }, [])

  // ---- Days ----

  const addDay = useCallback((name: string, date: string) => {
    const day: Day = { id: uid(), name, date, placeIds: [] }
    setState((s) => ({ ...s, days: [...s.days, day] }))
    return day
  }, [])

  const updateDay = useCallback((id: string, patch: Partial<Pick<Day, "name" | "date">>) => {
    setState((s) => ({ ...s, days: s.days.map((d) => (d.id === id ? { ...d, ...patch } : d)) }))
  }, [])

  /** Deletes the day only; its places stay saved. */
  const deleteDay = useCallback((id: string) => {
    setState((s) => ({ ...s, days: s.days.filter((d) => d.id !== id) }))
  }, [])

  const addPlaceToDay = useCallback((dayId: string, placeId: string) => {
    setState((s) => ({
      ...s,
      days: s.days.map((d) =>
        d.id === dayId && !d.placeIds.includes(placeId) ? { ...d, placeIds: [...d.placeIds, placeId] } : d,
      ),
    }))
  }, [])

  const removePlaceFromDay = useCallback((dayId: string, placeId: string) => {
    setState((s) => ({
      ...s,
      days: s.days.map((d) => (d.id === dayId ? { ...d, placeIds: d.placeIds.filter((id) => id !== placeId) } : d)),
    }))
  }, [])

  /** Reorders a day's stops and saves how to travel between them. */
  const applyRoute = useCallback((dayId: string, placeIds: string[], legs: TravelLeg[]) => {
    setState((s) => ({ ...s, days: s.days.map((d) => (d.id === dayId ? { ...d, placeIds, legs } : d)) }))
  }, [])

  /** Moves a stop within a day by `delta` positions (−1 = earlier, +1 = later). */
  const moveStop = useCallback((dayId: string, placeId: string, delta: number) => {
    setState((s) => ({
      ...s,
      days: s.days.map((d) => {
        if (d.id !== dayId) return d
        const from = d.placeIds.indexOf(placeId)
        const to = from + delta
        if (from < 0 || to < 0 || to >= d.placeIds.length) return d
        const placeIds = [...d.placeIds]
        placeIds.splice(to, 0, ...placeIds.splice(from, 1))
        return { ...d, placeIds }
      }),
    }))
  }, [])

  return {
    ...state,
    addCategory,
    updateCategory,
    deleteCategory,
    addPlace,
    updatePlace,
    deletePlace,
    addDay,
    updateDay,
    deleteDay,
    addPlaceToDay,
    removePlaceFromDay,
    moveStop,
    applyRoute,
  }
}

export type TravelStore = ReturnType<typeof useTravelStore>
