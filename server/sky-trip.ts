import { z } from "zod"
import { costWithStay } from "../shared/spending.js"
import { kmBetween } from "./hotels.js"
import { LIMITS, Money, SkyEdit, type AskSky, type Budget, type Cost, type SkyHotel } from "../shared/api.js"

/**
 * Sky's own copy of the trip, for as long as one question takes. It's changed the way the browser will change the real
 * one, so what Sky does next fits what it just did. Nothing in here saves anything.
 *
 * Gemini gets short refs (p1, d1, c1) and never an id. A ref it wasn't shown, or made up, does nothing.
 */
type Asked = z.output<typeof AskSky>

export type TripPlace = {
  /** Only what Gemini was shown can be changed. */
  ref?: string
  /** Without one it's new: only the browser knows its id. */
  id?: string
  name: string
  address: string
  lat?: number
  lng?: number
  meal?: string
  booking?: string
  notes?: string
  /** There may be more than Gemini gets to see. */
  notesCut: boolean
  cost?: Cost
  category?: TripCategory
  /** Didn't fit, so Gemini doesn't know of it. */
  hidden?: boolean
}
export type TripDay = { ref?: string; id?: string; /** Added while answering. */ isNew?: boolean; name: string; date: string; stops: TripPlace[]; hidden?: boolean }
type TripCategory = { ref?: string; id?: string; /** Added while answering. */ isNew?: boolean; name: string; hidden?: boolean }
export type SkyTrip = { name: string; places: TripPlace[]; days: TripDay[]; categories: TripCategory[]; budget?: Budget; /** The highest refs of a day and a category so far: that of a deleted one isn't used again. */ lastDay: number; lastCategory: number; /** The page knows the newer edits. */ full: boolean }

/** How many bytes of each go along with a question. */
export type Room = { places: number; days: number; notes: number; categories: number }

/** The first of them, as many as fit. */
export function fitting<T>(items: T[], bytes: number): T[] {
  let left = bytes
  const end = items.findIndex((item) => (left -= Buffer.byteLength(JSON.stringify(item))) < 0)
  return end < 0 ? items : items.slice(0, end)
}

/** Pages from before Sky could change things don't send these, and couldn't read the answer either. */
export const canChange = ({ trip, stay }: Pick<Asked, "trip" | "stay">) => !!(stay || trip.categories || trip.places.some((p) => p.id) || trip.days.some((d) => d.id))

const letters = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "")

/** The copy. In a trip too big to send, what they name now and what's on a day come first. */
export function tripOf({ trip, question, screen }: Asked, room: Room): SkyTrip {
  const categories = trip.categories?.map((c): TripCategory => ({ ...c })) ?? []
  const categoryOf = new Map(categories.map((c) => [c.id, c]))
  const places = trip.places.map(({ categoryId, notes, ...p }): TripPlace => ({ ...p, notes, notesCut: (notes?.length ?? 0) >= LIMITS.askedNotes, category: categoryOf.get(categoryId) }))
  const byId = new Map(places.flatMap((p) => (p.id ? [[p.id, p] as const] : [])))
  const byName = new Map(places.toReversed().map((p) => [p.name, p]))
  const days = trip.days.map(({ id, name, date, stops, stopIds }): TripDay => ({
    id,
    name,
    date,
    stops: stopIds ? stopIds.flatMap((s) => byId.get(s) ?? []) : stops.map((s) => byName.get(s) ?? { name: s, address: "", notesCut: false }),
  }))

  const asked = letters(question)
  const planned = new Set(days.flatMap((d) => d.stops))
  const rank = (p: TripPlace) => (letters(p.name).length > 1 && asked.includes(letters(p.name)) ? 0 : planned.has(p) ? 1 : 2)
  const ranks = new Map(places.map((p) => [p, rank(p)]))
  const inTurn = places.toSorted((a, b) => ranks.get(a)! - ranks.get(b)!)
  const fit = fitting(inTurn.map((p) => ({ ref: "p0000", ...facts(p), category: p.category && "c000" })), room.places).length
  for (const p of inTurn.slice(fit)) p.hidden = true
  let notes = room.notes
  places.forEach((p, i) => {
    if (p.id && !p.hidden) p.ref = `p${i + 1}`
    if (p.notes && !p.hidden && (notes -= Buffer.byteLength(p.notes)) < 0) Object.assign(p, { notes: undefined, notesCut: true })
  })
  mark(days, "d", fitting(days.map((d) => ({ ref: "d000", number: 100, name: d.name, date: d.date, stops: d.stops.map(label) })), room.days).length)
  mark(categories, "c", fitting(categories.map(({ name }) => ({ ref: "c000", name, places: 1000 })), room.categories).length)
  return { name: trip.name, places, days, categories, budget: trip.budget, lastDay: days.length, lastCategory: categories.length, full: !!screen }
}

/** Refs for the first of them. The rest is hidden. */
function mark(items: (TripDay | TripCategory)[], letter: string, fit: number) {
  items.forEach((item, i) => {
    if (i >= fit) item.hidden = true
    else if (item.id) item.ref = `${letter}${i + 1}`
  })
}

const label = ({ ref, name }: TripPlace) => (ref ? `${ref} ${name}` : name)
const facts = ({ name, address, lat, lng, meal, booking, cost }: TripPlace) => ({ name, address, lat, lng, meal, booking, cost })

/** For Gemini, to change: everything with its ref. */
export const withRefs = (trip: SkyTrip) => ({
  name: trip.name,
  days: trip.days.flatMap((d, i) => (!d.hidden ? [{ ref: d.ref, number: i + 1, name: d.name, date: d.date, stops: d.stops.map(label) }] : [])),
  places: trip.places.flatMap((p) => (!p.hidden ? [{ ref: p.ref, ...facts(p), category: p.category?.ref, notes: p.notes }] : [])),
  categories: trip.categories.flatMap((c) => (!c.hidden ? [{ ref: c.ref, name: c.name, places: trip.places.filter((p) => p.category === c).length }] : [])),
  ...(trip.places.some((p) => p.hidden) && { placesNotShown: trip.places.filter((p) => p.hidden).length }),
})

/** For Gemini, to plan around: only names. */
export const withNames = (trip: SkyTrip) => ({
  name: trip.name,
  days: trip.days.filter((d) => !d.hidden).map(({ name, date, stops }) => ({ name, date, stops: stops.map((s) => s.name) })),
  places: trip.places.filter((p) => !p.hidden).map(({ name, address, lat, lng, meal, cost }) => ({ name, address, lat, lng, meal, cost })),
})

// ---- What Gemini may ask for ----

const PlaceRef = z.string().describe("A place's ref, like p3.")
const DayRef = z.string().describe("A day's ref, like d2.")

/** One flat shape for all of them: Gemini fills in what the op needs and leaves out the rest. */
export const Change = z.object({
  op: z.enum(["removePlaces", "removeStops", "moveStops", "orderDay", "updatePlaces", "addDay", "updateDay", "removeDay", "swapDays", "addCategory", "updateCategory", "removeCategory", "orderPlaces", "removeEverything", "renameTrip", "clearBudget"]),
  places: z.array(PlaceRef).optional().describe("The places it's about. For orderDay: all stops of the day in their new order. For orderPlaces: places of one category in their new order."),
  day: DayRef.optional().describe("The day it's about. For moveStops and removeStops: the day they're on now."),
  toDay: DayRef.optional().describe("For moveStops: the day they go to, or \"new\" for a day you add in the same answer. For swapDays: the other day."),
  after: z.string().optional().describe("For moveStops: the ref of the stop they come after, or \"start\". Leave it out for the end of the day."),
  name: z.string().optional().describe("The new name."),
  date: z.string().optional().describe("For addDay and updateDay, as yyyy-mm-dd."),
  category: z.string().optional().describe("A category's ref, like c1. For updatePlaces: the one they move to, or \"new\" for one you add in the same answer."),
  color: z.string().optional().describe("For addCategory and updateCategory, like #3b82f6."),
  meal: z.enum(["breakfast", "lunch", "dinner", "night"]).optional(),
  booking: z.enum(["needed", "done"]).optional(),
  notes: z.string().optional().describe("For updatePlaces: all of the notes, with what's in them now that should stay."),
  clear: z.array(z.enum(["notes", "meal", "booking", "cost", "date"])).optional().describe("What to empty, for updatePlaces and updateDay."),
})
export type Change = z.output<typeof Change>

export const Sum = z.object({
  amount: z.number().describe("As they or you give it. Never multiply it yourself."),
  currency: z.string().describe("Its three-letter code, like USD."),
  people: z.number().int().optional().describe("For how many people, if the amount is for each of them. Leave it out if it's for everyone together."),
  days: z.number().int().optional().describe("For how many days or nights, if the amount is for each of them. Leave it out if it's for all of them."),
})

/** Everyone, for all of it. Null if it makes no sense. */
export function totalOf({ amount, currency, people = 1, days = 1 }: z.output<typeof Sum>): Money | null {
  return Money.safeParse({ amount: cents(amount * Math.max(people, 1) * Math.max(days, 1)), currency: currency.trim().toUpperCase() }).data ?? null
}
const cents = (n: number) => Math.round(n * 100) / 100

/** Whether these really are the traveller's own words. That Gemini quotes them doesn't make it a request: see sky-intent.ts. */
export function askedFor(question: string, words = "") {
  const spaced = (s: string) => ` ${s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `
  if (!letters(words)) return false
  // Whole words, where words have spaces between them.
  return /^[\p{Script=Latin}\p{N}]+$/u.test(letters(words)) ? spaced(question).includes(spaced(words)) : letters(question).includes(letters(words))
}

// ---- Changing the copy ----

/** "p3 Osaka Castle" is as good as "p3". */
export const refIn = (s = "") => /^\s*([pdc]\d+)\b/i.exec(s)?.[1]!.toLowerCase()
export const find = <T extends { ref?: string }>(items: T[], ref?: string): T | undefined => {
  const wanted = refIn(ref)
  return wanted ? items.find((x) => x.ref === wanted) : undefined
}

/** The category they want something in. Gemini may give its ref, which nobody should ever see as a name. */
export function categoryNamed(trip: SkyTrip, given: string): string {
  const name = given.trim()
  return (/^c\d+$/i.test(name) ? (find(trip.categories, name)?.name ?? "") : name).slice(0, 100)
}

type Outcome = { edits: SkyEdit[] } | string

/** What a change comes down to, or why it can't be done. Changes nothing yet. */
function resolve(trip: SkyTrip, c: Change): Outcome {
  const places = [...new Set((c.places ?? []).flatMap((ref) => find(trip.places, ref) ?? []))].flatMap((p) => (p.id ? [{ ...p, id: p.id, at: p }] : []))
  const lost = (c.places ?? []).filter((ref) => !find(trip.places, ref))
  const day = find(trip.days, c.day)
  const category = c.category?.trim().toLowerCase() === "new" ? trip.categories.findLast((x) => x.isNew) : find(trip.categories, c.category)
  const name = c.name?.trim() || undefined
  const noDay = `There's no day "${(c.day ?? "").slice(0, 20)}" that you can change.`
  const noCategory = `There's no category "${(c.category ?? "").slice(0, 20)}" that you can change.`
  if (["removePlaces", "removeStops", "moveStops", "orderDay", "updatePlaces", "orderPlaces"].includes(c.op)) {
    if (lost.length > 0) return `These places aren't in the trip, or aren't shown to you: ${lost.slice(0, 10).map((ref) => ref.slice(0, 20)).join(", ")}.`
    if (places.length === 0) return "It doesn't say which places."
  }
  switch (c.op) {
    case "removePlaces":
      return { edits: places.map((p) => ({ op: "removePlace", placeId: p.id })) }
    case "removeStops": {
      if (c.day && !day) return noDay
      const edits = places.flatMap((p) => trip.days.flatMap((d) => (d.id && d.stops.includes(p.at) && (!day || d === day) ? [{ op: "removeStop" as const, dayId: d.id, placeId: p.id }] : [])))
      return edits.length > 0 ? { edits } : "They aren't on that day."
    }
    case "moveStops": {
      const to = c.toDay?.trim().toLowerCase() === "new" ? trip.days.findLast((d) => d.isNew) : find(trip.days, c.toDay)
      if (!to?.id) return `There's no day "${(c.toDay ?? "").slice(0, 20)}" to move to.`
      const first = c.after?.trim().toLowerCase() === "start"
      const after = first || !c.after?.trim() ? undefined : find(trip.places, c.after)
      if (c.after?.trim() && !first && !(after && to.stops.includes(after))) return "The stop it should come after isn't on that day."
      if (to.stops.length + places.length > LIMITS.stops) return "That day is full."
      const edits: SkyEdit[] = []
      let before = after?.id ?? null
      for (const p of places) {
        if (p.at === after) continue
        const on = trip.days.filter((d) => d.stops.includes(p.at))
        // On several days and not said which: guessing would take it off the wrong one.
        const from: TripDay | undefined = day && on.includes(day) ? day : on.includes(to) ? to : on.length < 2 ? on[0] : undefined
        if (!from && on.length > 0) return `${short(p.name)} is on several days. Say in "day" which one it moves from.`
        edits.push({ op: "moveStop", placeId: p.id, fromDayId: from?.id ?? null, toDayId: to.id, afterId: before, first: first && !before })
        // At the end they follow each other anyway.
        if (first || before) before = p.id
      }
      return edits.length > 0 ? { edits } : "They're there already."
    }
    case "orderDay": {
      if (!day?.id) return noDay
      const { id: dayId } = day
      if (places.some((p) => !day.stops.includes(p.at))) return "Not all of these are on that day."
      return { edits: [{ op: "orderDay", dayId, placeIds: places.map((p) => p.id) }] }
    }
    case "updatePlaces": {
      const clear = (field: "notes" | "meal" | "booking" | "cost") => (c.clear?.includes(field) ? null : undefined)
      const notes = c.notes?.trim() ? c.notes : clear("notes")
      if (c.category?.trim() && !category?.id) return category ? "That category was only just made. They can go in it with their next question." : noCategory
      // They'd lose what Sky never saw.
      if (notes !== undefined && places.some((p) => p.notesCut)) return "The notes there are too long for you to change."
      if (name && places.length > 1) return "They can't all get the same name."
      const patch = { name, notes, meal: c.meal ?? clear("meal"), booking: c.booking ?? clear("booking"), cost: clear("cost"), categoryId: category?.id }
      return { edits: places.map((p) => ({ op: "updatePlace", placeId: p.id, ...given(patch) })) }
    }
    case "addDay":
      if (trip.days.some((d) => d.name === name && d.date === (c.date?.trim() ?? ""))) return "That day is there already."
      if (trip.days.length >= LIMITS.days) return "There are too many days already."
      // With its id, what comes next can already put something on it.
      return { edits: [{ op: "addDay", id: crypto.randomUUID(), name: name ?? `Day ${trip.days.length + 1}`, date: c.date?.trim() ?? "" }] }
    case "updateDay":
      return day?.id ? { edits: [{ op: "updateDay", dayId: day.id, ...given({ name, date: c.date?.trim() || (c.clear?.includes("date") ? "" : undefined) }) }] } : noDay
    case "removeDay":
      return day?.id ? { edits: [{ op: "removeDay", dayId: day.id }] } : noDay
    case "swapDays": {
      const other = find(trip.days, c.toDay)
      return day?.id && other?.id ? { edits: [{ op: "swapDays", dayId: day.id, withDayId: other.id }] } : "One of these days isn't there."
    }
    case "addCategory":
      if (trip.categories.some((x) => letters(x.name) === letters(name ?? ""))) return "That category is there already."
      if (trip.categories.length >= LIMITS.categories) return "There are too many categories already."
      return { edits: [{ op: "addCategory", name: name ?? "", ...(trip.full && { id: crypto.randomUUID(), color: c.color?.trim() || undefined }) }] }
    case "orderPlaces": {
      const own = places[0]!.at.category
      if (!trip.full || !own?.id) return "The order of these can't be changed."
      if (places.some((p) => p.at.category !== own)) return "They have to be in one category."
      return { edits: [{ op: "orderPlaces", categoryId: own.id, placeIds: places.map((p) => p.id) }] }
    }
    case "updateCategory":
      return category?.id ? { edits: [{ op: "updateCategory", categoryId: category.id, ...given({ name, color: c.color?.trim() || undefined }) }] } : noCategory
    case "removeCategory":
      return category?.id ? { edits: [{ op: "removeCategory", categoryId: category.id }] } : noCategory
    case "removeEverything":
      if (trip.places.length + trip.days.length === 0) return "There's nothing in the trip."
      return {
        edits: [
          ...trip.places.flatMap((p) => (p.id ? [{ op: "removePlace" as const, placeId: p.id }] : [])),
          ...trip.days.flatMap((d) => (d.id ? [{ op: "removeDay" as const, dayId: d.id }] : [])),
        ],
      }
    case "renameTrip":
      return { edits: [{ op: "renameTrip", name: name ?? "" }] }
    case "clearBudget":
      return { edits: [{ op: "setBudget", budget: null }] }
  }
}

const given = <T extends object>(patch: T) => Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined)) as Partial<T>
const short = (name: string) => `"${name.slice(0, 80)}"`

/** The same as the browser does with it. */
function apply(trip: SkyTrip, e: SkyEdit) {
  const place = "placeId" in e ? trip.places.find((p) => p.id === e.placeId) : undefined
  const day = "dayId" in e ? trip.days.find((d) => d.id === e.dayId) : undefined
  switch (e.op) {
    case "removePlace":
      return place && forget(trip, place)
    case "removeStop":
      if (day) day.stops = day.stops.filter((s) => s !== place)
      return
    case "moveStop": {
      const from = trip.days.find((d) => d.id === e.fromDayId)
      const to = trip.days.find((d) => d.id === e.toDayId)
      if (!to || !place) return
      if (from) from.stops = from.stops.filter((s) => s !== place)
      const rest = to.stops.filter((s) => s !== place)
      const at = e.first ? 0 : e.afterId ? rest.findIndex((s) => s.id === e.afterId) + 1 : rest.length
      to.stops = rest.toSpliced(at, 0, place)
      return
    }
    case "orderDay": {
      if (!day) return
      // They swap places among themselves, so one that isn't listed stays where it is.
      const listed = e.placeIds.flatMap((id) => day.stops.find((s) => s.id === id) ?? [])
      const moving = new Set(listed)
      day.stops = day.stops.map((s) => (moving.has(s) ? listed.shift()! : s))
      return
    }
    case "updatePlace": {
      if (!place) return
      const { name, notes, meal, booking, cost, categoryId } = e
      const patch = given({ name, notes, meal, booking, cost })
      Object.assign(place, Object.fromEntries(Object.entries(patch).map(([key, value]) => [key, value ?? undefined])))
      if (categoryId) place.category = trip.categories.find((c) => c.id === categoryId)
      return
    }
    case "addDay":
      return void trip.days.push({ id: e.id, ref: `d${++trip.lastDay}`, isNew: true, name: e.name, date: e.date, stops: [] })
    case "updateDay":
      if (day) Object.assign(day, given({ name: e.name, date: e.date }))
      return
    case "removeDay":
      trip.days = trip.days.filter((d) => d !== day)
      return
    case "swapDays": {
      const other = trip.days.find((d) => d.id === e.withDayId)
      if (day && other) [day.stops, other.stops] = [other.stops, day.stops]
      return
    }
    case "addCategory":
      return void trip.categories.push({ name: e.name, ...(e.id && { id: e.id, ref: `c${++trip.lastCategory}`, isNew: true }) })
    case "orderPlaces": {
      const listed = e.placeIds.flatMap((id) => trip.places.find((p) => p.id === id) ?? [])
      const moving = new Set(listed)
      trip.places = trip.places.map((p) => (moving.has(p) ? listed.shift()! : p))
      return
    }
    case "updateCategory": {
      const category = trip.categories.find((c) => c.id === e.categoryId)
      if (category && e.name) category.name = e.name
      return
    }
    case "removeCategory":
      for (const p of trip.places.filter((p) => p.category?.id === e.categoryId)) forget(trip, p)
      trip.categories = trip.categories.filter((c) => c.id !== e.categoryId)
      return
    case "renameTrip":
      trip.name = e.name
      return
    case "setBudget":
      trip.budget = e.budget ?? undefined
  }
}

function forget(trip: SkyTrip, place: TripPlace) {
  trip.places = trip.places.filter((p) => p !== place)
  for (const day of trip.days) day.stops = day.stops.filter((s) => s !== place)
}

/** For Gemini, as refs of what's gone no longer say anything. */
function describe(trip: SkyTrip, { op, places = [], day, toDay, category, name, date }: Change) {
  const names = (refs: string[]) => refs.flatMap((ref) => find(trip.places, ref)?.name.slice(0, 80) ?? [])
  const parts = { places: places.length > 0 ? names(places) : undefined, day: find(trip.days, day)?.name, toDay: find(trip.days, toDay)?.name ?? toDay, category: find(trip.categories, category)?.name, name, date }
  return `${op}: ${JSON.stringify(parts)}`.slice(0, 600)
}

/** More than this in one question is hard to look over, and to undo. Deleting everything is one thing, however much there is. */
export const MOST_EDITS = 200

/** Does as much of it as makes sense, all or nothing for each change. `refused` says why not, for Gemini. */
export function makeChanges(trip: SkyTrip, changes: Change[], room: number) {
  const edits: SkyEdit[] = []
  /** Without what deletes everything. */
  let counted = 0
  const refused: string[] = []
  const done: { change: Change; said: string }[] = []
  for (const change of changes) {
    const outcome = resolve(trip, change)
    // Said before it's done, while what goes still has a name.
    const said = describe(trip, change)
    if (typeof outcome === "string") {
      refused.push(`${change.op}: ${outcome}`)
      continue
    }
    const checked = outcome.edits.map((e) => SkyEdit.safeParse(e))
    if (checked.some((e) => !e.success)) refused.push(`${change.op}: Something in it is missing or isn't right.`)
    else if (change.op !== "removeEverything" && counted + checked.length > room) refused.push(`${change.op}: That's too much at once. At most ${MOST_EDITS} changes fit in one question.`)
    else {
      for (const { data } of checked) {
        apply(trip, data!)
        edits.push(data!)
      }
      if (change.op !== "removeEverything") counted += checked.length
      done.push({ change, said })
    }
  }
  return { edits, counted, refused, done }
}

/** For an edit that code makes itself. */
export function makeEdit(trip: SkyTrip, edit: SkyEdit): SkyEdit[] {
  const { data } = SkyEdit.safeParse(edit)
  if (data) apply(trip, data)
  return data ? [data] : []
}

/** Puts something new in, or in the place of what it replaces. */
export function putIn(trip: SkyTrip, place: Pick<TripPlace, "name"> & Partial<TripPlace>, days: TripDay[], old?: TripPlace) {
  const added: TripPlace = { address: "", notesCut: false, ...(old && { category: old.category }), ...place }
  trip.places.push(added)
  for (const day of trip.days) {
    if (old && day.stops.includes(old)) day.stops = day.stops.map((s) => (s === old ? added : s))
    else if (days.includes(day)) day.stops.push(added)
  }
  if (old) forget(trip, old)
}

/** The same one, saved already. The browser wouldn't put it in twice. */
export const hotelIn = (trip: SkyTrip, hotel: SkyHotel) =>
  trip.places.find((p) => {
    const [a, b] = [letters(p.name), letters(hotel.name)]
    return p.lat !== undefined && p.lng !== undefined && kmBetween({ lat: p.lat, lng: p.lng }, hotel) < 0.3 && !!a && !!b && (a.includes(b) || b.includes(a))
  })

/** Puts a hotel in the way the browser does. */
export function putHotel(trip: SkyTrip, hotel: SkyHotel, days: TripDay[], old?: TripPlace) {
  const there = hotelIn(trip, hotel)
  const { name, address, lat, lng, total, currency, checkIn, checkOut } = hotel
  const isOn = (p?: TripPlace) => trip.days.filter((d) => p && d.stops.includes(p))
  const oldDays = isOn(old)
  const cost = costWithStay(there?.cost, isOn(there), { dayIds: [...days, ...oldDays].flatMap((d) => d.id ?? []), checkIn, checkOut, cost: { amount: total, currency, estimate: false } })
  if (!there) return putIn(trip, { name, address, lat, lng, cost }, days, old)
  there.cost = cost
  for (const day of new Set([...days, ...oldDays])) if (!day.stops.includes(there)) day.stops.push(there)
  if (old && old !== there) forget(trip, old)
}

/**
 * The day someone means by its number, counted before this round's changes: the day itself, so it's still the right one
 * after another is deleted. A number past the end is for a day that's added.
 */
export function dayNumbered(trip: SkyTrip, before: TripDay[], n: number): TripDay | number | null {
  if (n < 1 || n > 60) return null
  if (n <= before.length) return before[n - 1]!
  const at = trip.days.filter((d) => before.includes(d)).length + n - before.length
  return trip.days[at - 1] ?? at
}
/** Its number now. Null once it's gone. */
export function numberOf(trip: SkyTrip, day: TripDay | number | null): number | null {
  const n = typeof day === "number" ? day : day ? trip.days.indexOf(day) + 1 : 0
  return n >= 1 && n <= 60 ? n : null
}

// What Sky says without Gemini. The page shows its answers as they come, so they're translated here.
type Language = Asked["language"]

/** For when Gemini has no say any more, or said something that isn't so. */
export const SAID: Record<Language, { changed: string; partly: string; nothing: string; hotels: string; noHotels: string; noneFit: string }> = {
  en: {
    changed: "Your trip is changed.",
    partly: "I changed part of it, but not everything you asked for. Tell me what's still missing.",
    nothing: "I couldn't change that. Tell me exactly which place or day you mean.",
    hotels: "These hotel prices are from just now and may change.",
    noHotels: "I couldn't get hotel prices right now. Try again in a minute.",
    noneFit: "I couldn't find a hotel that fits. Tell me your dates and what it may cost.",
  },
  zh: {
    changed: "行程已更新。",
    partly: "我改了一部分，但沒有全部完成。請告訴我還缺什麼。",
    nothing: "我沒辦法做這項更改。請告訴我是哪個地點或哪一天。",
    hotels: "這些是剛剛查到的飯店價格，之後可能會變動。",
    noHotels: "目前查不到飯店價格，請稍後再試。",
    noneFit: "我找不到合適的飯店。請告訴我日期和預算。",
  },
  es: {
    changed: "Tu viaje está actualizado.",
    partly: "Cambié una parte, pero no todo lo que pediste. Dime qué falta.",
    nothing: "No pude cambiar eso. Dime exactamente qué lugar o qué día.",
    hotels: "Estos precios de hoteles son de ahora mismo y pueden cambiar.",
    noHotels: "Ahora no pude obtener precios de hoteles. Inténtalo en un minuto.",
    noneFit: "No encontré ningún hotel que encaje. Dime las fechas y cuánto puede costar.",
  },
}

/** What Gemini reads of a hotel. */
export const hotelFacts = ({ name, stars, rating, night, total, nights, currency, checkIn, checkOut }: SkyHotel) => ({ name: name.slice(0, 100), stars, rating, night, total, nights, currency, checkIn, checkOut })
