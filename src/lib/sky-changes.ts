import type { SkyEdit, SkyEvent, Spot, TripStop } from "@shared/api"
import { getTrip } from "./library"
import type { FoundSpot } from "./sky"
import { addHotel, applyEdits } from "./sky-edit"
import { buildMore, buildTrip, stopFinder, type Builder, type Building, type MorePlan, type TripPlan } from "./sky-trip"

type Add = Extract<SkyEvent, { type: "add" }>
type Hotels = Extract<SkyEvent, { type: "hotels" }>
type Plan = TripPlan | MorePlan

type Options = {
  signal: AbortSignal
  /** Looks for a spot on the map. */
  find: (spot: Spot, area: Plan["area"]) => Promise<FoundSpot | string>
  /** A stop is on the map and in the trip. */
  onStop: (spot: FoundSpot) => void
  onBuilding: (building: Building | null) => void
  /** All stops of a plan are in, or known not to be on the map. */
  onPlanned: (plan: Plan, placed: number, missing: string[]) => void
  /** Puts places in the trip that Sky names, once those it's still looking up are there. */
  addNamed: (add: Add) => Promise<void>
  /** The first of these hotels is in the trip. */
  onHotel: (event: Hotels) => void
  isRouting: () => boolean
}

/**
 * Everything one answer changes in the trip, in the order it came. Finding a place on the map takes a while, so whatever
 * comes after it waits: "swap the days" is about the days with the new places on them.
 */
export function skyChanges({ signal, find, onStop, onBuilding, onPlanned, addNamed, onHotel, isRouting }: Options) {
  let open: { plan: Plan; builder: Builder; stops: ReturnType<typeof stopFinder>; placed: number } | null = null
  let named: Add | null = null
  /** Hotels that came while a plan was still being filled. */
  let waiting: Hotels[] = []
  /** What a new place should take over from, by its name while it's still there. */
  const replaced = new Map<string, string>()
  const days = new Set<string>()

  const replacing = (id: string | null) => {
    const place = id && getTrip().places.find((p) => p.id === id)
    if (place) replaced.set(place.id, place.name)
  }
  const putHotel = (event: Hotels) => {
    const { hotels: [hotel], put } = event
    if (!hotel || !put) return
    replacing(put.replaces)
    // The days of a new trip have no id yet when the hotel is picked, so it goes on the nights it's for.
    const isLoose = put.dayIds.length === 0 && !put.replaces
    const dayIds = isLoose ? getTrip().days.flatMap((d) => (d.date >= hotel.checkIn && d.date < hotel.checkOut ? [d.id] : [])) : put.dayIds
    const added = addHotel(hotel, { ...put, dayIds }, signal)
    if (!added) return
    added.dayIds.forEach((id) => days.add(id))
    // It may be the one that was there already, which isn't a failure.
    if (put.replaces) replaced.delete(put.replaces)
    onHotel(event)
  }
  const putWaiting = () => {
    const all = waiting
    waiting = []
    all.forEach(putHotel)
  }
  const finishPlan = async () => {
    if (!open) return
    const { plan, builder, stops } = open
    const missing = await stops.finish()
    signal.throwIfAborted()
    builder.finish().forEach((day) => days.add(day.id))
    onPlanned(plan, open.placed, missing)
    open = null
    onBuilding(null)
    putWaiting()
  }
  /** Waits until all that came so far is done. */
  const settle = async () => {
    await finishPlan()
    const add = named
    named = null
    if (add) await addNamed(add)
    signal.throwIfAborted()
  }

  const changes = {
    settle,
    async start(plan: Plan) {
      await finishPlan()
      const builder = plan.type === "trip" ? buildTrip(plan, signal, onBuilding) : buildMore(plan, signal, onBuilding, isRouting)
      const mine = {
        plan,
        builder,
        placed: 0,
        stops: stopFinder(
          (spot) => find(spot, plan.area),
          (stop, index) => {
            if (builder.put(stop, index) === false) return
            mine.placed++
            onStop(stop.spot)
          },
          // They all fit what was asked for.
          () => plan.type === "more",
        ),
      }
      open = mine
    },
    stop(stop: TripStop) {
      replacing(stop.replaces)
      open?.stops.add(stop)
    },
    async add(event: Add) {
      if (named) await settle()
      // Not yet: the places it names may still come.
      named = event
    },
    async edit(edits: SkyEdit[]) {
      await settle()
      applyEdits(edits, signal).dayIds.forEach((id) => days.add(id))
    },
    /** Puts the first one in the trip, if that was asked for. */
    async hotel(event: Hotels) {
      if (!event.put) return
      // Prices come in before the stops do. Finishing the plan here would leave all of those out.
      if (open) return void waiting.push(event)
      await settle()
      putHotel(event)
    },
    /** After the answer broke off: what came through still goes in. */
    async rescue() {
      const { stops, builder } = open ?? {}
      open = null
      await stops?.finish().catch(() => {})
      if (!signal.aborted) {
        builder?.finish().forEach((day) => days.add(day.id))
        putWaiting()
      }
      onBuilding(null)
      const add = named
      named = null
      if (add && !signal.aborted) await addNamed(add).catch(() => {})
    },
    /** Something else changed these. */
    touch: (dayIds: string[]) => dayIds.forEach((id) => days.add(id)),
    /** The days that need their routes worked out again. */
    days: () => [...days].map((id) => ({ id })),
    /** The names of places that stayed because the new one wasn't found. */
    kept: () => [...replaced].flatMap(([id, name]) => (getTrip().places.some((p) => p.id === id) ? [name] : [])),
  }
  return {
    ...changes,
    /** Carries out whatever in an answer changes the trip. The rest is for the chat to show. */
    async take(event: SkyEvent) {
      if (event.type === "add") await changes.add(event)
      if (event.type === "trip" || event.type === "more") await changes.start(event)
      if (event.type === "stop") changes.stop(event.stop)
      if (event.type === "edit") await changes.edit(event.edits)
      if (event.type === "hotels") await changes.hotel(event)
    },
  }
}
