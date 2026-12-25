import { LIMITS } from "../../shared/api"
import type { SkyEvent, Spot, TripStop } from "@shared/api"
import { distanceKm, nextIsoDate, plain } from "./geo"
import { categoryName, t } from "./i18n"
import { getSettings, getTrip } from "./library"
import { legsInOrder } from "./route"
import type { FoundSpot } from "./sky"
import type { Turn } from "./sky-chat"
import { actions, recordSky } from "./store"
import { CATEGORY_COLORS, type Category, type Cost, type Day, type Place } from "./types"

// What Sky does to the trip when it's told to. All of it goes through the same actions as the buttons.

type Add = Extract<SkyEvent, { type: "add" }>
export type TripPlan = Extract<SkyEvent, { type: "trip" }>
export type MorePlan = Extract<SkyEvent, { type: "more" }>
/** A stop, and where it is. */
export type FoundStop = Omit<TripStop, "spot" | "spare" | "instead"> & { spot: FoundSpot }
/** What the sidebar shows as still being filled. */
export type Building = { /** Null until its first place is here. */ categoryId: string | null; name: string; color: string; /** The day it goes on, once that's known. */ dayId?: string }

/** Lookups at once, for a trip with a place for every meal and sight. */
const AT_ONCE = 4

/**
 * Finds stops on the map while more of them come in, and passes each on as soon as those before it are done. A spare
 * takes the spot of the one it was picked for if that isn't there, or of the same meal, so no day goes without lunch.
 * Any other would be out of place: a park late at night instead of a club. With `anySpare` they're all for the same thing.
 */
export function stopFinder(find: (spot: Spot) => Promise<FoundSpot | string>, onFound: (stop: FoundStop, index: number) => void, anySpare = () => false) {
  type Wanted = { stop: TripStop; index: number; /** The next one to try. */ spot: Spot }
  const queue: Wanted[] = []
  const lacking: Wanted[] = []
  const spares: TripStop[] = []
  /** By their place in line. Null for one that wasn't found, which the others don't wait for. */
  const looked: (FoundStop | null)[] = []
  let count = 0
  let passed = 0
  let busy = 0
  let failed: { reason: unknown } | undefined
  let settle = () => {}
  /** The one that fits best: what it was picked for comes before another for the same meal. */
  const match = <T>(items: T[], fits: (item: T, exactly: boolean) => boolean) => {
    const i = items.findIndex((item) => fits(item, true))
    return i < 0 ? items.findIndex((item) => fits(item, false)) : i
  }
  const fits = (spare: TripStop, stop: TripStop, exactly: boolean) =>
    exactly ? spare.day === stop.day && !!called([stop.spot], spare.instead) : anySpare() || (spare.day === stop.day && !!stop.meal && spare.meal === stop.meal)

  const look = async ({ stop, index, spot }: Wanted) => {
    let at = await find(spot)
    while (typeof at === "string") {
      const i = match(spares, (s, exactly) => fits(s, stop, exactly))
      if (i < 0) break
      at = await find(spares.splice(i, 1)[0].spot)
    }
    if (typeof at === "string") {
      lacking.push({ stop, index, spot })
      looked[index] ??= null
    } else {
      const found = { day: stop.day, meal: stop.meal, after: stop.after, replaces: stop.replaces, cost: stop.cost, spot: at }
      // The others have gone ahead already.
      if (index < passed) onFound(found, index)
      else looked[index] = found
    }
    for (; looked[passed] !== undefined; passed++) if (looked[passed]) onFound(looked[passed]!, passed)
  }
  const run = () => {
    while (!failed && busy < AT_ONCE && queue.length > 0) {
      busy++
      void look(queue.shift()!)
        .catch((reason: unknown) => void (failed ??= { reason }))
        .finally(() => {
          busy--
          run()
        })
    }
    if (busy === 0) settle()
  }
  return {
    add(stop: TripStop) {
      if (!stop.spare) queue.push({ stop, index: count++, spot: stop.spot })
      else {
        const i = match(lacking, (l, exactly) => fits(stop, l.stop, exactly))
        if (i < 0) return void spares.push(stop)
        queue.push({ ...lacking.splice(i, 1)[0], spot: stop.spot })
      }
      run()
    },
    /** Waits for the last ones, and gives back the names of what isn't on the map. */
    async finish(): Promise<string[]> {
      if (busy > 0) await new Promise<void>((resolve) => (settle = resolve))
      if (failed) throw failed.reason
      return lacking.map((l) => l.stop.spot.name)
    },
  }
}

const BUILT_IN: Record<Spot["kind"], string> = { food: "eat", sight: "destinations", stay: "stays" }
/** Near enough to be the same place, when the names agree too. */
const SAME_KM = 0.3

/** The one with this name: exactly, or else as part of a longer one. */
export function called<T extends { name: string }>(items: T[], name: string): T | undefined {
  const wanted = plain(name)
  if (!wanted) return undefined
  return items.find((x) => plain(x.name) === wanted) ?? items.find((x) => wanted.length >= 4 && plain(x.name) && (plain(x.name).includes(wanted) || wanted.includes(plain(x.name))))
}
/** The saved place that this is. */
export const saved = (spot: Pick<FoundSpot, "name" | "lat" | "lng" | "googlePlaceId">, places: Place[]) =>
  places.find((p) => (spot.googlePlaceId && p.googlePlaceId === spot.googlePlaceId) || (distanceKm(p, spot) < SAME_KM && called([p], spot.name)))

export const freeColor = () => CATEGORY_COLORS.find((c) => !getTrip().categories.some((x) => x.color === c)) ?? CATEGORY_COLORS[0]
const newCategory = (name: string): Category => actions.addCategory(name, freeColor())

export const categoryCalled = (name: string) => getTrip().categories.find((c) => [c.name, categoryName(c.name)].some((n) => plain(n) === plain(name)))

/** Someone may have deleted or renamed the usual ones. */
export function categoryFor(kind: Spot["kind"], name: string): Category {
  const { categories } = getTrip()
  if (name) return categoryCalled(name) ?? newCategory(name)
  return categories.find((c) => c.id === BUILT_IN[kind]) ?? categories[0] ?? newCategory(t("Destinations"))
}

/** Day 3 of a trip that has only one makes the two in between too. */
function dayAt(n: number): Day {
  for (let i = getTrip().days.length; i < n; i++) {
    const last = getTrip().days.at(-1)
    actions.addDay(t("Day {n}", { n: i + 1 }), last?.date ? nextIsoDate(last.date) : "")
  }
  return getTrip().days[n - 1]
}

/** With its address in the language they read. */
export const whole = async (spot: FoundSpot): Promise<FoundSpot> => ({ ...spot, ...(await spot.resolve().catch(() => ({}))), name: spot.name, id: spot.id })
const save = ({ name, address, lat, lng, wikidata, website, googlePlaceId, mustBook }: FoundSpot, categoryId: string, dayIds: string[], meal: Place["meal"] | null = null, cost?: Cost) =>
  actions.addPlace({ name, address, lat, lng, wikidata, website, googlePlaceId, ...(meal && { meal }), ...(mustBook && { booking: "needed" as const }), ...(cost && { cost }) }, categoryId, dayIds)

/** Where what takes over from a place belongs: with the plan it was in, or else where its own kind goes. */
export const heirCategory = (old: Place, kind: Spot["kind"]) =>
  getTrip().categories.find((c) => c.id === old.categoryId && !isBuiltIn(c.id)) ?? categoryFor(kind, "")

/** With no room for one more place, the old one has to stay. */
export const hasRoom = () => getTrip().places.length < LIMITS.places

/** Puts a saved place where another one is, on all of its days, and only then deletes that one. Gives back those days. */
export function takeOver(old: Place, placeId: string): Day[] {
  if (old.id === placeId) return []
  const { days, places } = getTrip()
  const on = (days as Day[]).filter((d) => d.placeIds.includes(old.id))
  for (const day of on) {
    // One that's on this day already stays where it is.
    if (day.placeIds.includes(placeId)) continue
    // A full day only has room once the old one is off it.
    if (day.placeIds.length >= LIMITS.stops) actions.removePlaceFromDay(day.id, old.id)
    actions.addPlaceToDay(day.id, placeId)
    actions.orderStops(day.id, day.placeIds.flatMap((id) => (id === old.id ? [placeId, id] : [id])))
  }
  if (places.find((p) => p.id === placeId)?.categoryId === old.categoryId) actions.placeBefore(placeId, old.categoryId, old.id)
  actions.deletePlace(old.id, placeId)
  return on
}

/** The days that `routeDays` is working on. */
const underway = new Set<Set<string>>()
/** It has a route, or is about to get one: that has to be worked out again when its stops change. */
export const hasRoute = (day: Pick<Day, "id" | "legs">) => !!day.legs?.length || [...underway].some((ids) => ids.has(day.id))

/** Opens the section something was put in. On the other tabs it's a day that opens, so nobody is taken away from it. */
export function reveal(categoryId: string | null, dayIds: string[], view?: "places") {
  const { display } = getTrip()
  actions.setDisplay({
    view: view ?? (display.view === "stay" ? "places" : display.view),
    categoryFilter: categoryId === null || display.categoryFilter === categoryId ? display.categoryFilter : "all",
    dayFilter: dayIds.includes(display.dayFilter) ? display.dayFilter : "all",
    collapsedCategories: display.collapsedCategories.filter((id) => id !== categoryId),
    collapsedDays: display.collapsedDays.filter((id) => !dayIds.includes(id)),
  })
}

/** Theirs may be gone by now, and then there's nothing to take over from. */
const placeWith = (id: string | null | undefined) => (id ? (getTrip().places as Place[]).find((p) => p.id === id) : undefined)

/**
 * "Add the first one" about a hotel from an earlier answer can also be looked up on the map again, and the map doesn't
 * know what it costs. These get the price it was shown with.
 */
export const withPrices = (found: FoundSpot[], earlier: FoundSpot[]): FoundSpot[] =>
  found.map((spot) => {
    const hotel = spot.hotel ?? earlier.find((s) => s.hotel && distanceKm(s, spot) < SAME_KM && called([s], spot.name))?.hotel
    return hotel ? { ...spot, hotel } : spot
  })

/** What was saved, what was already there, and what wasn't found. */
export type Added = { spots: FoundSpot[]; names: string[]; missing: string[] }

/** Puts places in the trip that they name. `suggested` is everything Sky has found in this chat, newest first. */
export async function addToTrip({ places, category }: Omit<Add, "type">, suggested: FoundSpot[], signal: AbortSignal): Promise<Added> {
  const bySky = recordSky()
  const wanted = await Promise.all(
    places.map(async ({ name, day }) => {
      const spot = called(suggested, name)
      return { name, day, spot: spot && (await whole(spot)) }
    }),
  )
  // Nothing waits from here on, so another trip can't be opened halfway.
  signal.throwIfAborted()
  const added: Added = { spots: [], names: [], missing: [] }
  const done = new Set<string>()
  const add = ({ name, day, spot }: (typeof wanted)[number]) => {
    const there = spot ? saved(spot, getTrip().places) : called(getTrip().places as Place[], name)
    if (!there && !spot) {
      added.missing.push(name)
      return
    }
    if (there && done.has(there.id)) return
    const dayId = day ? dayAt(day).id : null
    let place = there
    if (!place) place = save(spot!, categoryFor(spot!.kind, category).id, dayId ? [dayId] : [])
    else if (dayId) actions.addPlaceToDay(dayId, place.id)
    done.add(place.id)
    reveal(place.categoryId, dayId ? [dayId] : [])
    if (spot) added.spots.push(spot)
    added.names.push(place.name)
  }
  bySky(() => wanted.forEach(add))
  return added
}

/** The turns of a chat, with a tick at each spot that's in the trip now. `put` are the ones this answer put there. */
export function ticked<T extends Pick<Turn, "spots">>(turns: T[], before: Place[], now: Place[], put: string[] = []): T[] {
  const isAt = (spot: FoundSpot, p: Place) => p.lat === spot.lat && p.lng === spot.lng
  const isIn = (spot: FoundSpot, places: Place[]) => !!saved(spot, places) || places.some((p) => isAt(spot, p))
  // Two shops next to each other can have almost the same name, so this one has to be sure.
  const isSurelyIn = (spot: FoundSpot, places: Place[]) => places.some((p) => (isAt(spot, p) || distanceKm(p, spot) < SAME_KM) && plain(p.name) === plain(spot.name))
  return turns.map((turn) => {
    const spots = turn.spots.map((s) => {
      // They may have saved it under another name, so what never seemed to be there keeps its tick.
      if (s.added) return (put.includes(s.id) || isIn(s, before)) && !isIn(s, now) ? { ...s, added: false } : s
      return !isSurelyIn(s, before) && isSurelyIn(s, now) ? { ...s, added: true } : s
    })
    return spots.some((s, i) => s !== turn.spots[i]) ? { ...turn, spots } : turn
  })
}

/** Which days a trip goes on: the empty ones that are there already, by date if it has one, and then new ones. */
export function daysFor(days: Pick<Day, "id" | "date" | "placeIds">[], count: number, start: string): ({ id: string } | { date: string })[] {
  const empty = days.filter((d) => d.placeIds.length === 0)
  if (start) {
    let date = start
    return Array.from({ length: count }, (_, i) => {
      if (i > 0) date = nextIsoDate(date)
      const there = empty.find((d) => d.date === date)
      return there ? { id: there.id } : { date }
    })
  }
  let last = days.at(-1)?.date ?? ""
  return Array.from({ length: count }, (_, i) => {
    if (empty[i]) return { id: empty[i].id }
    last = last && nextIsoDate(last)
    return { date: last }
  })
}

/** What saves stops one by one, while the sidebar shows where. */
export type Builder = {
  /** False if there was no room to replace what it's for. */
  put: (stop: FoundStop, index: number) => boolean | void
  /** Puts them in Sky's order, and gives back the days that need a route. */
  finish: () => { id: string }[]
}

/** Another trip may be open by now, and then nothing may go in there. */
function sameTrip(signal: AbortSignal) {
  const { id } = getTrip()
  return () => {
    signal.throwIfAborted()
    if (getTrip().id !== id) throw new DOMException("Another trip is open", "AbortError")
  }
}

/** Makes a whole trip: a category of its own, and every stop on its day. They're only made once there's something in them. */
export function buildTrip(plan: TripPlan, signal: AbortSignal, onChange: (building: Building) => void): Builder {
  const check = sameTrip(signal)
  const bySky = recordSky()
  const color = freeColor()
  let category: Category | undefined
  let planned: { id: string }[] = []
  const put: { index: number; day: number; placeId: string }[] = []
  reveal(null, [], "places")
  onChange({ categoryId: null, name: plan.name, color })

  const start = () => {
    planned = daysFor(getTrip().days as Day[], plan.days, plan.start).map((day) => ({
      id: "id" in day ? day.id : actions.addDay(t("Day {n}", { n: getTrip().days.length + 1 }), day.date).id,
    }))
    category = actions.addCategory(plan.name, color)
    reveal(category.id, planned.map((d) => d.id), "places")
    onChange({ categoryId: category.id, name: plan.name, color })
    return category
  }
  return {
    put: ({ spot, day, meal, cost, replaces }, index) => bySky(() => {
      check()
      // They may have deleted it while it was being filled.
      if (category && !getTrip().categories.some((c) => c.id === category!.id)) return
      const { id: categoryId } = category ?? start()
      const { id } = planned[(day ?? 1) - 1]
      const old = placeWith(replaces)
      let place = saved(spot, getTrip().places as Place[])
      if (old && !place && !hasRoom()) return false
      if (place) actions.addPlaceToDay(id, place.id)
      else place = save(spot, categoryId, getTrip().days.some((d) => d.id === id) ? [id] : [], meal, cost)
      put.push({ index, day: day ?? 1, placeId: place.id })
      if (old) takeOver(old, place.id)
    }),
    finish: () => bySky(() => {
      check()
      put.sort((a, b) => a.day - b.day || a.index - b.index)
      planned.forEach((day, i) => actions.orderStops(day.id, put.filter((p) => p.day === i + 1).map((p) => p.placeId)))
      if (category) actions.orderPlaces(category.id, put.map((p) => p.placeId))
      return planned
    }),
  }
}

const isBuiltIn = (id: string) => Object.values(BUILT_IN).includes(id)

/** Where the rest of the plan is: a category of its own that at least half of that day is in. Otherwise the usual one. */
function homeFor(kind: Spot["kind"], day: number | null, name: string): Category {
  const { categories, days, places } = getTrip()
  if (name) return categoryFor(kind, name)
  const count = new Map<string, number>()
  const stops = (day && days[day - 1]?.placeIds) || []
  for (const id of stops) {
    const categoryId = places.find((p) => p.id === id)?.categoryId
    if (categoryId && !isBuiltIn(categoryId)) count.set(categoryId, (count.get(categoryId) ?? 0) + 1)
  }
  const [most] = [...count].sort((a, b) => b[1] - a[1])
  return (most && most[1] * 2 >= stops.length && categories.find((c) => c.id === most[0])) || categoryFor(kind, "")
}

/** Adds something new to the trip that's there, at its point in the day. */
export function buildMore(plan: MorePlan, signal: AbortSignal, onChange: (building: Building) => void, isRouting: () => boolean): Builder {
  const check = sameTrip(signal)
  const bySky = recordSky()
  const changed = new Set<string>()
  const touch = (day: Day) => void ((hasRoute(day) || isRouting()) && changed.add(day.id))
  const show = (day: number | null) => {
    const { id, name, color } = homeFor(plan.kind, day, plan.category)
    const dayId = day && getTrip().days[day - 1]?.id
    reveal(id, dayId ? [dayId] : [])
    onChange({ categoryId: id, name, color, dayId: dayId || undefined })
    return id
  }
  // A day that isn't known yet follows with the first stop.
  // Nor is a new category made before there's something for it.
  if (plan.category && !categoryCalled(plan.category)) onChange({ categoryId: null, name: plan.category, color: freeColor() })
  else if (plan.day || getTrip().days.length === 0) show(plan.day)
  return {
    put: ({ spot, day, meal, after, cost, replaces }) => bySky(() => {
      check()
      const old = placeWith(replaces)
      if (old) {
        // Looked at before it goes: a day's route goes with its stops.
        const days = (getTrip().days as Day[]).filter((d) => d.placeIds.includes(old.id))
        const there = saved(spot, getTrip().places as Place[])
        if (there?.id === old.id) return
        if (!there && !hasRoom()) return false
        days.forEach(touch)
        const category = () => (plan.category ? categoryFor(spot.kind, plan.category) : heirCategory(old, spot.kind))
        const place = there ?? save(spot, category().id, [], meal ?? (spot.kind === "food" ? old.meal : null), cost)
        takeOver(old, place.id)
        // It was only saved, and they want this one on a day.
        const on = days.length === 0 && day ? (getTrip().days as Day[])[day - 1] : undefined
        if (on) {
          touch(on)
          actions.addPlaceToDay(on.id, place.id)
        }
        const { id, name, color } = getTrip().categories.find((c) => c.id === place.categoryId)!
        const dayIds = on ? [on.id] : days.map((d) => d.id)
        reveal(id, dayIds)
        return onChange({ categoryId: id, name, color, dayId: dayIds[0] })
      }
      const categoryId = show(day)
      const on = day ? (getTrip().days as Day[])[day - 1] : undefined
      if (on) touch(on)
      let place = saved(spot, getTrip().places as Place[])
      if (!place) place = save(spot, categoryId, on ? [on.id] : [], meal, cost)
      else if (on) actions.addPlaceToDay(on.id, place.id)
      if (!on || on.placeIds.includes(place.id)) return
      const before = after && called(getTrip().places.filter((p) => on.placeIds.includes(p.id)) as Place[], after)
      if (!after && meal === "breakfast") actions.orderStops(on.id, [place.id, ...on.placeIds])
      else if (before) actions.orderStops(on.id, on.placeIds.flatMap((id) => (id === before.id ? [id, place.id] : [id])))
    }),
    finish: () => {
      check()
      return [...changed].map((id) => ({ id }))
    },
  }
}

/**
 * Works out how to get around on each day, and gives back whether all of them worked. The order stays as Sky planned it: a
 * shorter way round would put the nightclub before brunch.
 */
export async function routeDays(days: { id: string }[], signal: AbortSignal): Promise<boolean> {
  const bySky = recordSky()
  const waiting = new Set(days.map((d) => d.id))
  underway.add(waiting)
  let all = true
  try {
    for (const { id } of days) {
      all = (await routeDay(id, bySky, signal)) && all
      waiting.delete(id)
    }
  } finally {
    underway.delete(waiting)
  }
  return all
}

/** The same for one day. */
async function routeDay(id: string, bySky: ReturnType<typeof recordSky>, signal: AbortSignal): Promise<boolean> {
  const { days, places } = getTrip()
  const day = days.find((d) => d.id === id)
  const stops = (day?.placeIds ?? []).flatMap((placeId) => (places as Place[]).find((p) => p.id === placeId) ?? [])
  if (!day || stops.length < 2) return true
  try {
    const legs = await legsInOrder(stops, { date: day.date, bikes: getSettings()?.routeBikes ?? true, signal })
    signal.throwIfAborted()
    // Someone may have changed the day meanwhile, and that counts more.
    const now = getTrip().days.find((d) => d.id === id)
    // Trains go at other times on another date.
    if (now?.placeIds.join() === day.placeIds.join() && now.date === day.date) bySky(() => actions.applyRoute(id, stops.map((p) => p.id), legs))
    return true
  } catch {
    signal.throwIfAborted()
    return false
  }
}
