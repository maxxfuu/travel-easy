import { loadCollapsed } from "./collapsed"
import { DATA_VERSION, STORAGE_KEY, type State } from "./store"
import { clampWidth, loadSidebarWidth, saveSidebarWidth } from "./sidebar-width"
import type { Category, Day, Place, TravelLeg, TravelStep } from "./types"

/** Raise this when a change means older versions of the app can't read the file. */
const FILE_VERSION = 1
const MAX_BYTES = 10_000_000

/** What was on screen, so an imported trip opens looking the way it was exported. */
export type Look = {
  view: "places" | "days" | "stay"
  categoryFilter: string
  dayFilter: string
}

type Display = Look & { collapsedCategories: string[]; collapsedDays: string[]; sidebarWidth: number }

export type Itinerary = State & { display: Display }

const COLLAPSED = { collapsedCategories: "travel-easy:collapsed-categories", collapsedDays: "travel-easy:collapsed-days" } as const

// ---- Reading a file ----
// It may come from anyone, so every field is checked and anything unknown is left out.

type Check = (v: unknown) => boolean
/** One check for every field of `T`: adding a field to the type without one fails the build. */
type Shape<T> = { [K in keyof Required<T>]: Check }

const text: Check = (v) => typeof v === "string"
const id: Check = (v) => typeof v === "string" && v !== ""
const number: Check = (v) => Number.isFinite(v)
const within = (max: number): Check => (v) => typeof v === "number" && Math.abs(v) <= max
const oneOf = (...options: string[]): Check => (v) => options.includes(v as string)
const optional = (check: Check): Check => (v) => v === undefined || v === null || check(v)
const list = (check: Check): Check => (v) => Array.isArray(v) && v.every(check)
const matches = (pattern: RegExp): Check => (v) => typeof v === "string" && pattern.test(v)
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)
const shaped = <T,>(shape: Shape<T>): Check => (v) =>
  isObject(v) && Object.entries<Check>(shape).every(([key, check]) => check(v[key]))

const CATEGORY: Shape<Category> = { id, name: text, color: matches(/^#[0-9a-f]{6}$/i) }

const PLACE: Shape<Place> = {
  id,
  name: text,
  address: text,
  lat: within(90),
  lng: within(180),
  wikidata: optional(text),
  googlePlaceId: optional(text),
  website: optional(text),
  categoryId: id,
  meal: optional(oneOf("breakfast", "lunch", "dinner", "unsure")),
  notes: optional(text),
  createdAt: number,
}

const STEP: Shape<TravelStep> = {
  mode: oneOf("walk", "bike", "train", "subway", "tram", "bus", "ferry", "flight"),
  minutes: number,
  line: optional(text),
  from: optional(text),
  to: optional(text),
  toward: optional(text),
}

const OTHER: Shape<NonNullable<TravelLeg["others"]>[number]> = { mode: oneOf("walk", "bike", "transit"), minutes: number }

const LEG: Shape<TravelLeg> = {
  fromId: id,
  toId: id,
  minutes: number,
  steps: list(shaped(STEP)),
  noTransit: optional((v) => typeof v === "boolean"),
  others: optional(list(shaped(OTHER))),
}

const DAY: Shape<Day> = {
  id,
  name: text,
  date: matches(/^(\d{4}-\d{2}-\d{2})?$/),
  placeIds: list(id),
  legs: optional(list(shaped(LEG))),
}

function readList<T extends { id: string }>(value: unknown, shape: Shape<T>): T[] {
  if (!list(shaped(shape))(value)) throw new Error("This itinerary file is damaged.")
  const items = (value as Record<string, unknown>[]).map(
    (item) => Object.fromEntries(Object.keys(shape).filter((k) => item[k] !== undefined && item[k] !== null).map((k) => [k, item[k]])) as T,
  )
  if (new Set(items.map((i) => i.id)).size !== items.length) throw new Error("This itinerary file is damaged.")
  return items
}

/** Throws an error whose message can be shown to the person importing. */
export async function readItinerary(file: File): Promise<Itinerary> {
  const notOurs = new Error("This isn't a Travel Easy itinerary.")
  if (file.size > MAX_BYTES) throw notOurs
  let data: unknown
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw notOurs
  }
  if (!isObject(data) || data.type !== "travel-easy-itinerary" || typeof data.version !== "number") throw notOurs
  if (data.version > FILE_VERSION) throw new Error("This file is from a newer version of Travel Easy. Refresh the page and try again.")

  // How it looked matters less than the trip itself, so anything odd here falls back to the defaults.
  const look = isObject(data.display) ? data.display : {}
  const ids = (v: unknown) => (list(id)(v) ? (v as string[]) : [])
  return {
    categories: readList(data.categories, CATEGORY),
    places: readList(data.places, PLACE),
    days: readList(data.days, DAY),
    display: {
      view: look.view === "days" || look.view === "stay" ? look.view : "places",
      categoryFilter: id(look.categoryFilter) ? (look.categoryFilter as string) : "all",
      dayFilter: id(look.dayFilter) ? (look.dayFilter as string) : "all",
      collapsedCategories: ids(look.collapsedCategories),
      collapsedDays: ids(look.collapsedDays),
      sidebarWidth: number(look.sidebarWidth) ? (look.sidebarWidth as number) : loadSidebarWidth(),
    },
  }
}

/** Replaces the saved trip. The planner has to be remounted to show it. */
export function saveItinerary({ categories, places, days, display }: Itinerary, version = DATA_VERSION) {
  // First, because it's the only one that could be too big: if it fails, nothing has changed.
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ categories, places, days, version }))
  for (const [name, key] of Object.entries(COLLAPSED)) {
    localStorage.setItem(key, JSON.stringify(display[name as keyof typeof COLLAPSED]))
  }
  saveSidebarWidth(clampWidth(display.sidebarWidth))
}

/** The open trip along with how it looks right now. */
export const snapshot = ({ categories, places, days }: State, look: Look): Itinerary => ({
  categories,
  places,
  days,
  display: {
    ...look,
    collapsedCategories: loadCollapsed(COLLAPSED.collapsedCategories),
    collapsedDays: loadCollapsed(COLLAPSED.collapsedDays),
    sidebarWidth: loadSidebarWidth(),
  },
})

// ---- Writing a file ----

export function downloadItinerary(itinerary: Itinerary) {
  const data = { type: "travel-easy-itinerary", version: FILE_VERSION, ...itinerary }
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }))
  const now = new Date()
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map((n) => String(n).padStart(2, "0")).join("-")
  const link = document.createElement("a")
  link.href = url
  link.download = `travel-easy-itinerary-${date}.json`
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}
