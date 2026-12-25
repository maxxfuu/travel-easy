import type { SkyEvent, Spot, TripStop } from "@shared/api"
import { distanceKm, nextIsoDate, plain } from "./geo"
import { categoryName, t } from "./i18n"
import { getSettings, getTrip } from "./library"
import { legsInOrder } from "./route"
import type { FoundSpot } from "./sky"
import { actions } from "./store"
import { CATEGORY_COLORS, type Category, type Day, type Place } from "./types"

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
      const found = { day: stop.day, meal: stop.meal, after: stop.after, spot: at }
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
const saved = (spot: FoundSpot, places: Place[]) =>
  places.find((p) => (spot.googlePlaceId && p.googlePlaceId === spot.googlePlaceId) || (distanceKm(p, spot) < SAME_KM && called([p], spot.name)))

const freeColor = () => CATEGORY_COLORS.find((c) => !getTrip().categories.some((x) => x.color === c)) ?? CATEGORY_COLORS[0]
const newCategory = (name: string): Category => actions.addCategory(name, freeColor())

const categoryCalled = (name: string) => getTrip().categories.find((c) => [c.name, categoryName(c.name)].some((n) => plain(n) === plain(name)))

/** Someone may have deleted or renamed the usual ones. */
function categoryFor(kind: Spot["kind"], name: string): Category {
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
const save = ({ name, address, lat, lng, wikidata, website, googlePlaceId, mustBook }: FoundSpot, categoryId: string, dayIds: string[], meal: TripStop["meal"] = null) =>
  actions.addPlace({ name, address, lat, lng, wikidata, website, googlePlaceId, ...(meal && { meal }), ...(mustBook && { booking: "needed" as const }) }, categoryId, dayIds)

/** Opens the section something was put in. On the other tabs it's a day that opens, so nobody is taken away from it. */
function reveal(categoryId: string | null, dayIds: string[], view?: "places") {
  const { display } = getTrip()
  actions.setDisplay({
    view: view ?? (display.view === "stay" ? "places" : display.view),
    categoryFilter: categoryId === null || display.categoryFilter === categoryId ? display.categoryFilter : "all",
    dayFilter: dayIds.includes(display.dayFilter) ? display.dayFilter : "all",
    collapsedCategories: display.collapsedCategories.filter((id) => id !== categoryId),
    collapsedDays: display.collapsedDays.filter((id) => !dayIds.includes(id)),
  })
}

/** What was saved, what was already there, and what wasn't found. */
export type Added = { spots: FoundSpot[]; names: string[]; missing: string[] }

/** Puts places in the trip that they name. `suggested` is everything Sky has found in this chat, newest first. */
export async function addToTrip({ places, category }: Omit<Add, "type">, suggested: FoundSpot[], signal: AbortSignal): Promise<Added> {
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
  for (const { name, day, spot } of wanted) {
    const there = spot ? saved(spot, getTrip().places) : called(getTrip().places as Place[], name)
    if (!there && !spot) {
      added.missing.push(name)
      continue
    }
    if (there && done.has(there.id)) continue
    const dayId = day ? dayAt(day).id : null
    let place = there
    if (!place) place = save(spot!, categoryFor(spot!.kind, category).id, dayId ? [dayId] : [])
    else if (dayId) actions.addPlaceToDay(dayId, place.id)
    done.add(place.id)
    reveal(place.categoryId, dayId ? [dayId] : [])
    if (spot) added.spots.push(spot)
    added.names.push(place.name)
  }
  return added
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
  put: (stop: FoundStop, index: number) => void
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
    put({ spot, day, meal }, index) {
      check()
      // They may have deleted it while it was being filled.
      if (category && !getTrip().categories.some((c) => c.id === category!.id)) return
      const { id: categoryId } = category ?? start()
      const { id } = planned[(day ?? 1) - 1]
      let place = saved(spot, getTrip().places as Place[])
      if (place) actions.addPlaceToDay(id, place.id)
      else place = save(spot, categoryId, getTrip().days.some((d) => d.id === id) ? [id] : [], meal)
      put.push({ index, day: day ?? 1, placeId: place.id })
    },
    finish() {
      check()
      put.sort((a, b) => a.day - b.day || a.index - b.index)
      planned.forEach((day, i) => actions.orderStops(day.id, put.filter((p) => p.day === i + 1).map((p) => p.placeId)))
      if (category) actions.orderPlaces(category.id, put.map((p) => p.placeId))
      return planned
    },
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
  const changed = new Set<string>()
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
    put({ spot, day, meal, after }) {
      check()
      const categoryId = show(day)
      const on = day ? (getTrip().days as Day[])[day - 1] : undefined
      if (on && (on.legs?.length || isRouting())) changed.add(on.id)
      let place = saved(spot, getTrip().places as Place[])
      if (!place) place = save(spot, categoryId, on ? [on.id] : [], meal)
      else if (on) actions.addPlaceToDay(on.id, place.id)
      if (!on || on.placeIds.includes(place.id)) return
      const before = after && called(getTrip().places.filter((p) => on.placeIds.includes(p.id)) as Place[], after)
      if (!after && meal === "breakfast") actions.orderStops(on.id, [place.id, ...on.placeIds])
      else if (before) actions.orderStops(on.id, on.placeIds.flatMap((id) => (id === before.id ? [id, place.id] : [id])))
    },
    finish() {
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
  let all = true
  for (const { id } of days) {
    const { days: now, places } = getTrip()
    const day = now.find((d) => d.id === id)
    const stops = (day?.placeIds ?? []).flatMap((placeId) => (places as Place[]).find((p) => p.id === placeId) ?? [])
    if (!day || stops.length < 2) continue
    try {
      const legs = await legsInOrder(stops, { date: day.date, bikes: getSettings()?.routeBikes ?? true, signal })
      signal.throwIfAborted()
      // Someone may have changed the day meanwhile, and that counts more.
      if (getTrip().days.find((d) => d.id === id)?.placeIds.join() === day.placeIds.join()) actions.applyRoute(id, stops.map((p) => p.id), legs)
    } catch {
      signal.throwIfAborted()
      all = false
    }
  }
  return all
}
