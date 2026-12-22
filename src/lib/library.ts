import { saveItinerary, type Itinerary } from "./itinerary"
import { loadSidebarWidth } from "./sidebar-width"
import { DATA_VERSION, EMPTY_TRIP } from "./store"

export const LIBRARY_KEY = "travel-easy:itineraries"

/** `trip` is set only while it's put away: the open itinerary lives in the store. */
type Entry = { id: string; name: string; trip?: Itinerary; version?: number }

/** Every itinerary in this browser, in the order they were made. */
export type Library = { currentId: string; items: Entry[] }

const UNNAMED = "My itinerary"
const FIRST: Library = { currentId: "first", items: [{ id: "first", name: UNNAMED }] }

export function loadLibrary(): Library {
  try {
    const saved = JSON.parse(localStorage.getItem(LIBRARY_KEY) ?? "null") as Library | null
    return saved?.items.some((i) => i.id === saved.currentId) ? saved : FIRST
  } catch {
    return FIRST
  }
}

/** What the sidebar is headed: the open itinerary's name, or an invitation when starting fresh. */
export function titleOf({ currentId, items }: Library, isEmpty: boolean) {
  const { name } = items.find((i) => i.id === currentId)!
  return isEmpty && name === UNNAMED ? "Traveling easy to…" : name
}

const save = (library: Library) => {
  localStorage.setItem(LIBRARY_KEY, JSON.stringify(library))
  return library
}

const NEW_TRIP: Omit<Itinerary["display"], "sidebarWidth"> = {
  view: "places",
  categoryFilter: "all",
  dayFilter: "all",
  collapsedCategories: [],
  collapsedDays: [],
}

/**
 * Puts the open itinerary away and opens another. Throws if the browser is out of space, losing nothing:
 * the open one is written to the library before anything replaces it.
 */
function open(library: Library, id: string, current: Itinerary) {
  const target = library.items.find((i) => i.id === id)
  if (!target) throw new Error("This itinerary was deleted.")
  save({
    ...library,
    items: library.items.map((i) => (i.id === library.currentId ? { ...i, trip: current, version: DATA_VERSION } : i)),
  })
  const trip = target.trip ?? { ...EMPTY_TRIP, display: { ...NEW_TRIP, sidebarWidth: 0 } }
  // The sidebar stays as wide as it is now.
  const opened = { ...trip, display: { ...trip.display, sidebarWidth: loadSidebarWidth() } }
  try {
    saveItinerary(opened, target.version)
  } catch (e) {
    save(library)
    throw e
  }
  const next = save({
    currentId: id,
    items: library.items.map((i) => {
      if (i.id === id) return { id, name: i.name }
      return i.id === library.currentId ? { ...i, trip: current, version: DATA_VERSION } : i
    }),
  })
  return { library: next, look: opened.display }
}

// Each starts from what's saved, as another tab may have changed it.

export const switchItinerary = (id: string, current: Itinerary) => open(loadLibrary(), id, current)

export function createItinerary(name: string, current: Itinerary) {
  const library = loadLibrary()
  const id = crypto.randomUUID()
  return open({ ...library, items: [...library.items, { id, name }] }, id, current)
}

export function renameItinerary(name: string) {
  const library = loadLibrary()
  return save({ ...library, items: library.items.map((i) => (i.id === library.currentId ? { ...i, name } : i)) })
}

/** Deletes the open itinerary and opens its neighbour. */
export function deleteItinerary(current: Itinerary) {
  const library = loadLibrary()
  const at = library.items.findIndex((i) => i.id === library.currentId)
  const next = library.items[at + 1] ?? library.items[at - 1]
  if (!next) throw new Error("This is your only itinerary.")
  const opened = open(library, next.id, current)
  return { ...opened, library: save({ ...opened.library, items: opened.library.items.filter((i) => i.id !== library.currentId) }) }
}
