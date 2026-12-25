import { LIMITS } from "../../shared/api"
import { costWithStay } from "../../shared/spending"
import type { FullItinerary, SkyEdit, SkyHotel } from "@shared/api"
import { t } from "./i18n"
import { cleanCategoryName, cleanDayName, cleanItineraryName, cleanNotes } from "./itinerary"
import { getTrip } from "./library"
import { categoryCalled, categoryFor, freeColor, hasRoom, hasRoute, heirCategory, reveal, saved, takeOver } from "./sky-trip"
import { actions, recordSky, watchSky } from "./store"
import type { Category, Day, Place } from "./types"

// What Sky changes in what's there already, and how all it did in one answer is undone.

/** What's in a trip, without how it's being looked at. */
type Contents = Pick<FullItinerary, "name" | "budget" | "categories" | "places" | "days">

/** Nothing, undefined and a list without anything in it are all the same. The database gives fields back in its own order. */
function same(a: unknown, b: unknown): boolean {
  if (a === b) return true
  const isNone = (v: unknown) => v === undefined || v === null || (Array.isArray(v) && v.length === 0)
  if (isNone(a) || isNone(b)) return isNone(a) && isNone(b)
  if (typeof a !== "object" || typeof b !== "object") return false
  const [x, y] = [a as Record<string, unknown>, b as Record<string, unknown>]
  return Array.isArray(a) === Array.isArray(b) && [...new Set([...Object.keys(x), ...Object.keys(y)])].every((key) => same(x[key], y[key]))
}
const sameContents = (a: Contents, b: Contents) =>
  a.name === b.name && same(a.budget, b.budget) && same(a.categories, b.categories) && same(a.places, b.places) && same(a.days, b.days)

const dayOf = (id: string) => (getTrip().days as Day[]).find((d) => d.id === id)
const placeOf = (id: string) => (getTrip().places as Place[]).find((p) => p.id === id)

/** Only the fields that would be different. */
const news = <T extends object>(now: T, fields: Partial<T>) =>
  Object.fromEntries(Object.entries(fields).filter(([key, value]) => !same(value, now[key as keyof T]))) as Partial<T>
const defined = <T extends object>(fields: T) => Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== undefined)) as Partial<T>

// ---- Changing ----

/** Gives a day exactly these stops and ways between them. */
function setStops(dayId: string, placeIds: string[], legs: Day["legs"]) {
  for (const id of dayOf(dayId)?.placeIds ?? []) if (!placeIds.includes(id)) actions.removePlaceFromDay(dayId, id)
  const now = dayOf(dayId)
  if (now && !(same(now.placeIds, placeIds) && same(now.legs, legs))) actions.applyRoute(dayId, placeIds, legs ?? [])
}

/** Does one of them. What it's about may be gone by now, or be that way already, and then nothing happens. */
function applyEdit(edit: SkyEdit) {
  const { categories, days, name, budget } = getTrip()
  switch (edit.op) {
    case "removePlace":
      if (placeOf(edit.placeId)) actions.deletePlace(edit.placeId)
      return
    case "removeStop":
      if (dayOf(edit.dayId)?.placeIds.includes(edit.placeId)) actions.removePlaceFromDay(edit.dayId, edit.placeId)
      return
    case "moveStop": {
      const { placeId, fromDayId, toDayId, afterId, first } = edit
      const to = dayOf(toDayId)
      if (!to || !placeOf(placeId)) return
      const isThere = to.placeIds.includes(placeId)
      // They took it off that day themselves. If it's on the new one, it was moved already.
      if (fromDayId && !isThere && !dayOf(fromDayId)?.placeIds.includes(placeId)) return
      if (!isThere && to.placeIds.length >= LIMITS.stops) return
      const order = to.placeIds.filter((id) => id !== placeId)
      const after = afterId ? order.indexOf(afterId) : -1
      order.splice(first ? 0 : after < 0 ? order.length : after + 1, 0, placeId)
      actions.addPlaceToDay(toDayId, placeId)
      actions.orderStops(toDayId, order)
      if (fromDayId && fromDayId !== toDayId && dayOf(fromDayId)?.placeIds.includes(placeId)) actions.removePlaceFromDay(fromDayId, placeId)
      reveal(null, [toDayId])
      return
    }
    case "orderDay": {
      const now = dayOf(edit.dayId)?.placeIds ?? []
      // They swap places among themselves, so one that isn't listed stays where it is.
      const listed = new Set(edit.placeIds.filter((id) => now.includes(id)))
      const next = listed.values()
      actions.orderStops(edit.dayId, now.map((id) => (listed.has(id) ? next.next().value! : id)))
      return
    }
    case "updatePlace": {
      const { op: _, placeId, categoryId, notes, ...rest } = edit
      const place = placeOf(placeId)
      if (!place) return
      const fields = defined({ ...rest, notes: notes && cleanNotes(notes), categoryId: categories.some((c) => c.id === categoryId) ? categoryId : undefined })
      if (notes === null || notes === "") Object.assign(fields, { notes: null })
      const patch = news<Place>(place, fields as Partial<Place>)
      // The action clears what's undefined.
      if (Object.keys(patch).length) actions.updatePlace(placeId, Object.fromEntries(Object.entries(patch).map(([k, v]) => [k, v ?? undefined])))
      return
    }
    case "addDay": {
      // The same name and date again is the same day, not a second one.
      if (days.length >= LIMITS.days || days.some((d) => (edit.id ? d.id === edit.id : d.name === cleanDayName(edit.name) && d.date === edit.date))) return
      reveal(null, [actions.addDay(edit.name, edit.date, edit.id).id])
      return
    }
    case "updateDay": {
      const day = dayOf(edit.dayId)
      const patch = day && news<Day>(day, defined({ name: edit.name && cleanDayName(edit.name), date: edit.date }))
      if (patch && Object.keys(patch).length) actions.updateDay(edit.dayId, patch)
      return
    }
    case "removeDay":
      if (dayOf(edit.dayId)) actions.deleteDay(edit.dayId)
      return
    case "swapDays": {
      const [a, b] = [dayOf(edit.dayId), dayOf(edit.withDayId)]
      if (!a || !b) return
      setStops(a.id, b.placeIds, b.legs)
      setStops(b.id, a.placeIds, a.legs)
      return
    }
    case "addCategory":
      if (categories.length < LIMITS.categories && !categoryCalled(edit.name)) actions.addCategory(edit.name, edit.color ?? freeColor(), edit.id)
      return
    case "orderPlaces": {
      const now = getTrip().places.flatMap((p) => (p.categoryId === edit.categoryId ? [p.id] : []))
      const listed = new Set(edit.placeIds.filter((id) => now.includes(id)))
      const next = listed.values()
      actions.orderPlaces(edit.categoryId, now.map((id) => (listed.has(id) ? next.next().value! : id)))
      return
    }
    case "updateCategory": {
      const category = categories.find((c) => c.id === edit.categoryId)
      const patch = category && news<Category>(category, defined({ name: edit.name && cleanCategoryName(edit.name), color: edit.color }))
      if (patch && Object.keys(patch).length) actions.updateCategory(edit.categoryId, patch)
      return
    }
    case "removeCategory":
      if (categories.some((c) => c.id === edit.categoryId)) actions.deleteCategory(edit.categoryId)
      return
    case "renameTrip":
      if (cleanItineraryName(edit.name) !== name) actions.setTripName(edit.name)
      return
    case "setBudget":
      if (!same(edit.budget, budget)) actions.setBudget(edit.budget)
  }
}

/** Every way from one stop to the next is known. */
const isRouted = ({ placeIds, legs }: Day) => placeIds.slice(1).every((id, i) => legs?.some((l) => l.fromId === placeIds[i] && l.toId === id))

/**
 * Makes Sky's edits, in order. Whatever is gone already is skipped. `dayIds` are the days whose route has to be worked
 * out again: only those that had one, as nobody asked for it on the others.
 */
export function applyEdits(edits: SkyEdit[], signal: AbortSignal): { changed: number; skipped: number; dayIds: string[] } {
  signal.throwIfAborted()
  const before = getTrip().days as Day[]
  const routed = new Set(before.filter(hasRoute).map((d) => d.id))
  /** Trains don't go at the same times on another date. */
  const redo = new Set<string>()
  let changed = 0
  recordSky()(() => {
    for (const edit of edits) {
      const was = getTrip()
      applyEdit(edit)
      if (sameContents(was, getTrip())) continue
      changed++
      if (edit.op === "updateDay" && edit.date !== undefined && dayOf(edit.dayId)?.date !== was.days.find((d) => d.id === edit.dayId)?.date) redo.add(edit.dayId)
      if (edit.op === "swapDays" && [edit.dayId, edit.withDayId].some((id) => routed.has(id)))
        for (const id of [edit.dayId, edit.withDayId]) {
          routed.add(id)
          redo.add(id)
        }
    }
  })
  const dayIds = (getTrip().days as Day[]).filter((d) => routed.has(d.id) && d.placeIds.length > 1 && (redo.has(d.id) || !isRouted(d))).map((d) => d.id)
  return { changed, skipped: edits.length - changed, dayIds }
}

/**
 * Puts a hotel in the trip: at the end of each night's day, or where the one was that it takes over from, which only goes
 * once this one is there. `dayIds` are the days whose route has to be worked out again. Null if there's no room to
 * replace that one. With `isOld`, its price is from another day.
 */
export function addHotel(hotel: SkyHotel, put: { dayIds: string[]; replaces: string | null }, signal: AbortSignal, isOld = false): { placeId: string; dayIds: string[] } | null {
  signal.throwIfAborted()
  return recordSky()(() => {
    const before = getTrip().days as Day[]
    const routed = new Set(before.filter(hasRoute).map((d) => d.id))
    const { name, address, lat, lng, total, currency, checkIn, checkOut } = hotel
    const old = put.replaces ? placeOf(put.replaces) : undefined
    // The usual one may have been deleted.
    const category = () => (old ? heirCategory(old, "stay") : categoryFor("stay", getTrip().categories.some((c) => c.id === "stays") ? "" : t("Accommodations")))
    let place = saved({ name, lat, lng }, getTrip().places as Place[])
    if (old && !place && !hasRoom()) return null
    // It takes over all nights of the old one.
    const oldDays = old ? before.filter((d) => d.placeIds.includes(old.id)).map((d) => d.id) : []
    const onNow = before.filter((d) => place && d.placeIds.includes(place.id))
    const cost = costWithStay(place?.cost, onNow, { dayIds: [...put.dayIds, ...oldDays], checkIn, checkOut, cost: { amount: total, currency, estimate: isOld } })
    if (!place) place = actions.addPlace({ name, address, lat, lng, cost }, category().id)
    else if (!same(place.cost, cost)) actions.updatePlace(place.id, { cost })
    const { id } = place
    if (old) takeOver(old, id)
    for (const dayId of put.dayIds) if (dayOf(dayId)) actions.addPlaceToDay(dayId, id)
    const on = (getTrip().days as Day[]).filter((d) => d.placeIds.includes(id))
    reveal(place.categoryId, on.map((d) => d.id))
    return { placeId: id, dayIds: on.filter((d) => routed.has(d.id) && d.placeIds.length > 1 && !isRouted(d)).map((d) => d.id) }
  })
}

// ---- Undo ----
// Three trips are compared: as it was before Sky, as Sky left it, and as it is now. Whatever differs between the last two
// was done by the person, and stays.

const byId = <T extends { id: string }>(list: readonly T[]) => new Map(list.map((x) => [x.id, x]))
const idsOf = (list: readonly { id: string }[]) => list.map((x) => x.id)

/** What Sky changed goes back, field by field. */
function fieldsBack<T extends object>(now: T, was: T, left: T): T {
  const back = Object.entries(news(left, Object.fromEntries(Object.keys({ ...left, ...was }).map((key) => [key, was[key as keyof T]])) as Partial<T>))
  const ours = back.filter(([key]) => same(now[key as keyof T], left[key as keyof T]))
  return ours.length ? (defined({ ...now, ...Object.fromEntries(ours) }) as T) : now
}

/** Puts `ids` in the order from before Sky, or in theirs if they changed it since. The others go in after what they came after. */
function orderBack(ids: Set<string>, now: string[], was: string[], left: string[]): string[] {
  const [inNow, inWas, inLeft] = [new Set(now), new Set(was), new Set(left)]
  const common = (list: string[]) => list.filter((id) => inNow.has(id) && inWas.has(id) && inLeft.has(id)).join()
  const [main, other] = common(now) === common(left) ? [was, now] : [now, was]
  const order = main.filter((id) => ids.has(id))
  other.forEach((id, i) => {
    if (!ids.has(id) || order.includes(id)) return
    let at = order.indexOf(other.slice(0, i).findLast((x) => order.includes(x)) ?? "") + 1
    // What they put at the end stays at the end, also when something else comes back there.
    if (main === was) while (at > 0 && at < order.length && !inNow.has(order[at])) at++
    order.splice(at, 0, id)
  })
  return order
}

/** The trip as it would be now if Sky hadn't changed anything. */
function withoutSky(now: Contents, was: Contents, left: Contents): Contents {
  const [places, wasPlaces, leftPlaces] = [byId(now.places), byId(was.places), byId(left.places)]
  const [days, wasDays, leftDays] = [byId(now.days), byId(was.days), byId(left.days)]
  const [wasCategories, leftCategories, nowCategories] = [byId(was.categories), byId(left.categories), byId(now.categories)]
  const deleted = <T extends { id: string }>(from: Map<string, T>, afterSky: Map<string, T>, here: Map<string, T>) =>
    [...from.values()].filter((x) => !afterSky.has(x.id) && !here.has(x.id))

  /** On which of the days that are still there. */
  const daysWith = (trip: Contents) => {
    const on = new Map<string, string[]>()
    for (const d of trip.days) if (days.has(d.id)) for (const id of d.placeIds) on.set(id, [...(on.get(id) ?? []), d.id])
    return (id: string) => on.get(id) ?? []
  }
  const [onNow, onLeft] = [daysWith(now), daysWith(left)]
  const putElsewhere = (id: string) => onNow(id).some((d) => !onLeft(id).includes(d))
  const wasMoved = (id: string) => putElsewhere(id) || onNow(id).length !== onLeft(id).length

  const lostCategories = deleted(wasCategories, leftCategories, nowCategories)
  const hasCategory = (id: string) => nowCategories.has(id) || lostCategories.some((c) => c.id === id)
  const allPlaces = [
    ...now.places.flatMap((p) => {
      const [before, after] = [wasPlaces.get(p.id), leftPlaces.get(p.id)]
      if (!after) return [p]
      // Sky's own, unless they've made it theirs.
      if (!before) return same(p, after) && !putElsewhere(p.id) ? [] : [p]
      const back = fieldsBack(p, before, after)
      return [hasCategory(back.categoryId) ? back : { ...back, categoryId: p.categoryId }]
    }),
    ...deleted(wasPlaces, leftPlaces, places).filter((p) => hasCategory(p.categoryId)),
  ]
  const kept = byId(allPlaces)

  const allCategories = [
    ...now.categories.flatMap((c) => {
      const [before, after] = [wasCategories.get(c.id), leftCategories.get(c.id)]
      if (!after) return [c]
      if (!before) return same(c, after) && !allPlaces.some((p) => p.categoryId === c.id) ? [] : [c]
      return [fieldsBack(c, before, after)]
    }),
    ...lostCategories,
  ]

  const stopsBack = (id: string): Pick<Day, "placeIds" | "legs"> => {
    const [n, w, l] = [days.get(id), wasDays.get(id), leftDays.get(id)]
    const [here, before, after] = [n, w, l].map((d) => new Set(d?.placeIds))
    const stops = new Set([
      ...[...here].filter((p) => kept.has(p) && (before.has(p) || !after.has(p) || !wasPlaces.has(p))),
      // One they've moved since stays where they put it.
      ...[...before].filter((p) => kept.has(p) && !after.has(p) && !here.has(p) && !wasMoved(p)),
    ])
    const between = (legs: Day["legs"], known: Map<string, unknown>) => legs?.filter((x) => known.has(x.fromId) && known.has(x.toId))
    const isAsLeft = same(between(n?.legs as Day["legs"], places), between(l?.legs as Day["legs"], places))
    return {
      placeIds: orderBack(stops, [...here], [...before], [...after]),
      legs: between((isAsLeft ? w : n)?.legs as Day["legs"], kept),
    }
  }
  const allDays = [
    ...now.days.flatMap((d) => {
      const [before, after] = [wasDays.get(d.id), leftDays.get(d.id)]
      if (!after) return [{ ...d, ...stopsBack(d.id) }]
      const titled = ({ name, date }: Day) => ({ name, date })
      const back = { ...d, ...stopsBack(d.id), ...(before && fieldsBack(titled(d as Day), titled(before as Day), titled(after as Day))) }
      return before || back.placeIds.length || !same(titled(d as Day), titled(after as Day)) ? [back] : []
    }),
    ...deleted(wasDays, leftDays, days).map((d) => ({ ...d, ...stopsBack(d.id) })),
  ]

  const sorted = <T extends { id: string }>(all: T[], lists: (trip: Contents) => string[]) => {
    const items = byId(all)
    return orderBack(new Set(items.keys()), lists(now), lists(was), lists(left)).map((id) => items.get(id)!)
  }
  // Each category has an order of its own, which they may have changed in one and not in another.
  const queues = new Map(
    allCategories.map((c) => [c.id, sorted(allPlaces.filter((p) => p.categoryId === c.id), (trip) => idsOf(trip.places.filter((p) => p.categoryId === c.id)))]),
  )
  return {
    name: now.name === left.name ? was.name : now.name,
    budget: same(now.budget, left.budget) ? was.budget : now.budget,
    categories: sorted(allCategories, (trip) => idsOf(trip.categories)),
    places: sorted(allPlaces, (trip) => idsOf(trip.places)).map((p) => queues.get(p.categoryId)!.shift()!),
    days: sorted(allDays, (trip) => idsOf(trip.days)),
  }
}

/** Makes the open trip like this one, with as few changes as it takes: another device may have changed the rest. */
function become({ name, budget, categories, places, days }: Contents) {
  const now = getTrip()
  // It can't go back to having no name, so it gets the one that was shown.
  if (name !== now.name) actions.setTripName(name ?? t("My itinerary"))
  if (!same(budget, now.budget)) actions.setBudget(budget ?? null)
  const [nowCategories, nowPlaces, nowDays] = [byId(now.categories), byId(now.places), byId(now.days)]
  /** Only what's different, with undefined for what has to be cleared. */
  const patchOf = <T extends object>(from: T, to: T) => news(from, Object.fromEntries(Object.keys({ ...from, ...to }).map((key) => [key, to[key as keyof T]])) as Partial<T>)
  const gone = (here: Map<string, unknown>, wanted: { id: string }[]) => [...here.keys()].filter((id) => !wanted.some((x) => x.id === id))

  // What goes makes room first. A category goes last, as its places would go with it.
  gone(nowPlaces, places).forEach((id) => actions.deletePlace(id))
  gone(nowDays, days).forEach(actions.deleteDay)
  for (const category of categories) {
    const here = nowCategories.get(category.id)
    const patch = here && patchOf(here, category)
    if (!here) actions.restoreCategory(category)
    else if (Object.keys(patch!).length) actions.updateCategory(category.id, patch!)
  }
  for (const place of places) {
    const here = nowPlaces.get(place.id)
    const patch = here && patchOf(here, place)
    if (!here) actions.restorePlace(place)
    else if (Object.keys(patch!).length) actions.updatePlace(place.id, patch!)
  }
  gone(nowCategories, categories).forEach(actions.deleteCategory)
  for (const { id } of categories) actions.orderPlaces(id, idsOf(places.filter((p) => p.categoryId === id)))
  for (const day of days as Day[]) {
    const here = nowDays.get(day.id)
    const patch = here && news<Pick<Day, "name" | "date">>(here, { name: day.name, date: day.date })
    if (!here) actions.restoreDay(day)
    else if (Object.keys(patch!).length) actions.updateDay(day.id, patch!)
    setStops(day.id, day.placeIds, day.legs)
  }
  // What was deleted comes back at the end.
  actions.orderCategories(idsOf(categories))
  actions.orderDays(idsOf(days))
}

/**
 * Remembers the trip before an answer. `undo` takes back what Sky changed since, and nothing the person did meanwhile or
 * afterwards. It gives back false if another trip is open or there's nothing left to undo.
 */
export function startUndo(): { undo: () => boolean; hasChanges: () => boolean } {
  const { id } = getTrip()
  let was: Contents = getTrip()
  let left: Contents = was
  let isDone = false
  watchSky((before, after) => {
    if (isDone || before.id !== id || after.id !== id || before === after) return
    // What they did themselves in between counts as how it was.
    was = withoutSky(before, was, left)
    left = after
  })
  const target = () => {
    const now = getTrip()
    if (isDone || now.id !== id) return null
    const back = withoutSky(now, was, left)
    return sameContents(back, now) ? null : back
  }
  return {
    hasChanges: () => target() !== null,
    undo: () => {
      const back = target()
      if (!back) return false
      isDone = true
      become(back)
      return true
    },
  }
}
