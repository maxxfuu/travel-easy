import type { Screen, SkyHotel, SkyTool } from "@shared/api"
import { SkyHotel as Hotel } from "../../shared/api"
import { bestRoute } from "./best-route"
import { CURRENCIES, NO_FILTERS, type StayFilters } from "./hotels"
import { dayName, msg, t, type Message } from "./i18n"
import { getSettings, getTrip } from "./library"
import { formatClock, MAX_ROUTE_STOPS } from "./route"
import { addHotel } from "./sky-edit"
import { categoryFor } from "./sky-trip"
import { nightsOf, type Region, type Stay } from "./stay"
import { actions, recordSky } from "./store"
import type { Category, Day, Place } from "./types"

/**
 * What Sky does with the app itself: the same as someone with the tabs, through the same code as the buttons. What comes
 * of it goes back to Sky, which gets short refs (a1, h1) for areas and hotels, as those have no ids of their own.
 */

/** The Stays tab, as far as Sky uses it. */
export type StayTools = {
  /** What it shows now. The open one comes with its hotels. */
  now: () => { regions: Region[]; open: Region | null; filters: StayFilters }
  /** "Suggest Where To Stay". */
  suggest: (signal: AbortSignal) => Promise<Region[]>
  setFilters: (filters: StayFilters) => void
  setDates: (region: Region, checkIn: string, checkOut: string) => Region
  /** Null without dates. */
  hotels: (region: Region, signal: AbortSignal) => Promise<Stay[] | null>
  /** Null shows all areas together. */
  open: (regionId: string | null) => void
}

type Asked<T extends SkyTool["tool"]> = Extract<SkyTool, { tool: T }>
type Found = { stay: Stay; region: Region; currency: string }
export type ToolResult = {
  /** For Sky. */
  result: object
  /** With a price, to show in the chat. */
  hotels?: SkyHotel[]
  /** The one that's in the trip now, and the days whose route has to be worked out again. */
  saved?: { hotel: SkyHotel | null; dayIds: string[] }
}

export const TOOL_STEPS: Record<SkyTool["tool"], Message> = {
  bestRoute: msg("Working out the best route…"),
  suggestStays: msg("Finding the best areas to stay…"),
  findStays: msg("Checking hotel prices…"),
  saveStay: msg("Changing your trip…"),
  show: msg("Looking at your trip…"),
}

const failed = (why: string): ToolResult => ({ result: { failed: why } })
const nightsBetween = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000)

/** As a hotel with a price, or null without one. */
export function hotelOf({ stay, region, currency }: Found): SkyHotel | null {
  const deal = stay.deals?.[0]
  if (!deal || !region.checkIn || !region.checkOut) return null
  const { name, address, lat, lng, stars, rating, photo } = stay
  const { checkIn, checkOut } = region
  return Hotel.safeParse({ name, address, lat, lng, stars, rating, photo, night: deal.night, total: deal.total, site: deal.site, url: deal.url, nights: nightsBetween(checkIn, checkOut), currency, checkIn, checkOut }).data ?? null
}

/** How many hotels Sky hears of: in the best area of each base, or in an area it asked for. */
const HOTELS_EACH = 3
const HOTELS_ALONE = 6

export function skyTools(stays: StayTools, select: (placeId: string | null) => void) {
  const areaRefs = new Map<string, string>()
  const hotelRefs = new Map<string, string>()
  const found = new Map<string, Found>()
  const refOf = (refs: Map<string, string>, letter: string, key: string) => {
    if (!refs.has(key)) refs.set(key, `${letter}${refs.size + 1}`)
    return refs.get(key)!
  }
  const areaRef = (r: Region) => refOf(areaRefs, "a", r.id)
  const hotelRef = (stay: Stay, region: Region, currency: string) => {
    const ref = refOf(hotelRefs, "h", `${region.id} ${stay.id}`)
    // The last price and dates it was seen with.
    found.set(ref, { stay, region, currency })
    return ref
  }
  const regionOf = (ref: string) => stays.now().regions.find((r) => areaRefs.get(r.id) === ref)
  const areaFacts = (r: Region) => ({ ref: areaRef(r), name: r.name, city: r.city, checkIn: r.checkIn, checkOut: r.checkOut, minutes: r.minutes })
  const hotelFacts = (stay: Stay, region: Region, currency: string) => ({
    ref: hotelRef(stay, region, currency), area: areaRef(region), name: stay.name.slice(0, 100), night: stay.deals?.[0]?.night, total: stay.deals?.[0]?.total, currency, rating: stay.rating, stars: stay.stars, kmFromMiddle: Math.round(stay.km * 10) / 10,
  })

  /** Prices in several areas at once. One that fails doesn't matter for the others. */
  async function priced(regions: Region[], each: number, signal: AbortSignal) {
    const { currency } = stays.now().filters
    const lists = await Promise.all(
      regions.map(async (region) => {
        try {
          return { region, stays: await stays.hotels(region, signal) }
        } catch {
          signal.throwIfAborted()
          return { region, stays: "failed" as const }
        }
      }),
    )
    const some = lists.flatMap(({ region, stays: all }) => (Array.isArray(all) ? all.filter((s) => s.deals?.length).slice(0, each).map((stay) => ({ stay, region, currency })) : []))
    return {
      list: some.map((s) => hotelFacts(s.stay, s.region, s.currency)),
      hotels: some.flatMap((s) => hotelOf(s) ?? []),
      problems: lists.flatMap(({ region, stays: all }) => {
        const where = `${areaRef(region)} ${region.name}`
        return all === null ? [`${where}: no prices without dates`] : all === "failed" ? [`${where}: prices can't be looked up right now`] : all.some((s) => s.deals?.length) ? [] : [`${where}: nothing matches`]
      }),
    }
  }

  const run: { [T in SkyTool["tool"]]: (tool: Asked<T>, signal: AbortSignal) => Promise<ToolResult> } = {
    async bestRoute({ dayId, apply }, signal) {
      const { days, places, categories } = getTrip()
      const day = (days as Day[]).find((d) => d.id === dayId)
      const stops = (day?.placeIds ?? []).flatMap((id) => (places as Place[]).find((p) => p.id === id) ?? [])
      if (!day) return failed("That day is gone.")
      const name = dayName(day.name)
      if (stops.length < 2 || stops.length > MAX_ROUTE_STOPS) return failed(`${name} has ${stops.length} stops. It takes 2 to ${MAX_ROUTE_STOPS}.`)
      const bySky = recordSky()
      const { plan } = await bestRoute(stops, { date: day.date, categories: categories as Category[], bikes: getSettings()?.routeBikes ?? true, signal })
      // They may have changed the day meanwhile, and that counts more.
      const now = getTrip().days.find((d) => d.id === dayId)
      const isSame = now?.placeIds.join() === day.placeIds.join() && now.date === day.date
      if (apply && isSame) bySky(() => actions.applyRoute(dayId, plan.order.map((p) => p.id), plan.legs))
      return {
        result: {
          day: name,
          order: plan.order.map((p, i) => `${formatClock(plan.arrivals[i])} ${p.name.slice(0, 80)}`),
          travelMinutes: plan.minutes,
          travelMinutesBefore: plan.currentMinutes,
          wasBestAlready: plan.unchanged,
          savedInTrip: apply && isSame,
        },
      }
    },

    async suggestStays(_, signal) {
      if (!getTrip().places.some((p) => p.categoryId !== "stays")) return failed("There are no places in the trip yet to stay near.")
      actions.setDisplay({ view: "stay" })
      select(null)
      const regions = await stays.suggest(signal)
      if (regions.length === 0) return failed("No area with enough places to stay was found near the places.")
      const bases = [...new Set(regions.map((r) => r.base))].map((base) => regions.filter((r) => r.base === base))
      // The first of each is the best one there.
      const { list, hotels, problems } = await priced(bases.map(([best]) => best), HOTELS_EACH, signal)
      return {
        result: {
          bases: bases.map((areas) => ({ nights: areas[0].checkIn ? `${areas[0].checkIn} to ${areas[0].checkOut}` : "no dates", areas: areas.map((r) => ({ ...areaFacts(r), bestFor: r.headline, why: r.reasons.slice(1, 3).map((why) => why()) })) })),
          hotels: list,
          problems,
        },
        hotels,
      }
    },

    async findStays({ areas, checkIn, checkOut, fresh, filters }, signal) {
      let regions = areas.flatMap((ref) => regionOf(ref) ?? [])
      if (regions.length === 0) return failed("These areas aren't there any more. Suggest them again.")
      const before = stays.now().filters
      const { minNight, maxNight, minRating, currency: wanted, ...rest } = filters
      const currency = wanted && CURRENCIES[wanted] ? wanted : before.currency
      const { max } = CURRENCIES[currency]
      const isKept = !fresh && currency === before.currency
      const base = fresh ? { ...NO_FILTERS, adults: before.adults, rooms: before.rooms, sort: before.sort } : before
      const [low, high] = isKept ? before.price : [0, max]
      stays.setFilters({
        ...base,
        ...rest,
        currency,
        price: [Math.min(minNight ?? low, max), Math.min(maxNight ?? high, max)],
        // The same steps as the buttons have, rounded down so that nothing they'd want is left out.
        rating: minRating === undefined ? base.rating : ([85, 80, 70].find((r) => r <= minRating * 10) ?? 0),
      })
      if (checkIn && checkOut && checkIn < checkOut) regions = regions.map((r) => stays.setDates(r, checkIn, checkOut))
      actions.setDisplay({ view: "stay" })
      stays.open(regions.length === 1 ? regions[0].id : null)
      const { list, hotels, problems } = await priced(regions, regions.length === 1 ? HOTELS_ALONE : HOTELS_EACH, signal)
      return { result: { areas: regions.map(areaFacts), hotels: list, problems, ...(wanted && wanted !== currency && { currency: `There are no prices in ${wanted}, so these are in ${currency}.` }) }, hotels }
    },

    async saveStay({ hotel: ref, replaces }, signal) {
      const it = found.get(ref)
      if (!it) return failed(`There's no hotel ${ref}. Look for hotels again.`)
      const { places, days } = getTrip()
      const { checkIn, checkOut } = it.region
      const nights = replaces ? [] : nightsOf(it.region, places as Place[], days as Day[]).map((d) => d.id)
      const hotel = hotelOf(it)
      let dayIds: string[] = []
      if (hotel) {
        const added = addHotel(hotel, { dayIds: nights, replaces }, signal)
        if (!added) return failed("There's no room for more places in the trip.")
        dayIds = added.dayIds
      } else {
        if (replaces) return failed("Without a price it can't take over from another one.")
        const { name, address, lat, lng, website } = it.stay
        recordSky()(() => actions.addPlace({ name, address, lat, lng, website }, categoryFor("stay", getTrip().categories.some((c) => c.id === "stays") ? "" : t("Accommodations")).id, nights))
      }
      const on = getTrip().days.filter((d) => nights.includes(d.id)).map((d) => dayName(d.name))
      return { result: { savedInTrip: it.stay.name.slice(0, 100), nights: checkIn ? `${checkIn} to ${checkOut}` : "no dates", onDays: on }, saved: { hotel, dayIds } }
    },

    async show({ view, dayId, categoryId, placeId, area }) {
      const { days, categories, places } = getTrip()
      actions.setDisplay({
        view,
        // Without saying which, what's open stays open, unless that would hide the place.
        ...(view === "days" && (dayId || placeId) && { dayFilter: days.some((d) => d.id === dayId) ? dayId! : "all" }),
        ...(view === "places" && (categoryId || placeId) && { categoryFilter: categories.some((c) => c.id === categoryId) ? categoryId! : "all" }),
      })
      const region = area && regionOf(area)
      if (view === "stay" && region) stays.open(region.id)
      select(places.some((p) => p.id === placeId) ? placeId : null)
      return { result: {} }
    },
  }

  return {
    /** Never fails, unless it's stopped: Sky should hear what went wrong and go on. */
    async run(tool: SkyTool, signal: AbortSignal): Promise<ToolResult> {
      try {
        return await (run[tool.tool] as (tool: SkyTool, signal: AbortSignal) => Promise<ToolResult>)(tool, signal)
      } catch (e) {
        signal.throwIfAborted()
        console.warn(`Sky couldn't use ${tool.tool}:`, e)
        return failed("It didn't work just now.")
      }
    },
    /** What someone is looking at. */
    screen(placeId: string | null): Screen {
      const { display, days, categories, places } = getTrip()
      const { regions, open, filters } = stays.now()
      const has = (items: { id: string }[], id: string | null) => (items.some((x) => x.id === id) ? id : null)
      return {
        view: display.view,
        dayId: display.view === "days" ? has(days, display.dayFilter) : null,
        categoryId: display.view === "places" ? has(categories, display.categoryFilter) : null,
        placeId: has(places, placeId),
        areas: regions.slice(0, 20).map((r) => {
          const { ref, name, city, checkIn, checkOut, minutes } = areaFacts(r)
          return { ref, name: name.slice(0, 200), city: city.slice(0, 200), checkIn, checkOut, minutes, open: r.id === open?.id }
        }),
        hotels: open ? open.stays.slice(0, 12).map((s) => ({ ref: hotelRef(s, open, filters.currency), name: s.name.slice(0, 500), night: s.deals?.[0]?.night, currency: filters.currency, rating: s.rating })) : [],
      }
    },
  }
}
export type SkyTools = ReturnType<typeof skyTools>
