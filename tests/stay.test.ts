/** Where to stay on trips across a whole region, and in one city. The map data is made up; nothing leaves this computer. */
import { afterEach, beforeEach, expect, test, vi } from "vitest"

type Point = { lat: number; lng: number }
type Place = Point & { id: string; name: string }
type Day = { id: string; name: string; date: string; placeIds: string[] }
type Dates = { checkIn?: string; checkOut?: string }
type Region = Point & Dates & { base: string; name: string }
type Nearby = { name: string; lat: number; lon: number; city: string; datasource: { raw: object } }

const load = (name: string) => import(/* @vite-ignore */ `../src/lib/${name}.ts`)

vi.hoisted(() => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal("document", { documentElement: { dataset: {} } })
  vi.stubGlobal("addEventListener", () => {})
})

let stations: Nearby[] = []
/** Whether there are hotels at a point. */
let hotelsAt: (at: Point) => boolean = () => true

vi.mock("../src/lib/geoapify", () => {
  const km = (a: Point, b: Point) => Math.hypot(a.lat - b.lat, (a.lng - b.lng) * Math.cos((a.lat * Math.PI) / 180)) * 111.2
  return {
    autocomplete: async () => [],
    useGeoapify: true,
    placesNear: async (at: Point, reach: number, kinds: string[]) => {
      if (kinds[0].startsWith("public_transport")) return stations.filter((s) => km(at, { lat: s.lat, lng: s.lon }) <= reach)
      if (!hotelsAt(at)) return []
      return [1, 2, 3, 4].map((n) => ({ name: `Hotel ${n}`, lat: at.lat + n / 5000, lon: at.lng, datasource: { raw: { osm_type: "n", osm_id: n, tourism: "hotel" } } }))
    },
    areaAt: async (at: Point) => ({ suburb: "Beach", city: `Town ${at.lat}`, lat: at.lat, lon: at.lng }),
  }
})

const { needsCar, rideOf, suggestRegions } = (await load("stay")) as {
  needsCar: (places: Point[], stations: Point[]) => boolean
  rideOf: (station: Nearby) => string
  suggestRegions: (places: Place[], days: Day[], categories: [], signal: AbortSignal, onProgress: () => void, onFound: (regions: Region[]) => void) => Promise<void>
}
const { datesFor, groupByBase, sharedDates, splitWide, widthOf } = (await load("stay-bases")) as {
  datesFor: (places: Place[], days: Day[]) => Dates
  groupByBase: (places: Place[]) => Place[][]
  sharedDates: (parts: Place[][], days: Day[]) => Dates[]
  splitWide: (places: Place[], km: number, most: number) => Place[][]
  widthOf: (places: Point[]) => number
}

let outlines: { costing: string }[] = []
beforeEach(() => {
  stations = []
  hotelsAt = () => true
  outlines = []
  vi.useFakeTimers({ now: new Date("2027-01-01T12:00:00Z"), toFake: ["Date"] })
  // The outline service is down, so an area is the shape around its hotels.
  vi.stubGlobal("fetch", async (url: string) => {
    outlines.push(JSON.parse(new URL(url).searchParams.get("json")!))
    return new Response("", { status: 503 })
  })
})
afterEach(() => {
  vi.useRealTimers()
})

const station = (name: string, lat: number, lon: number, raw: object = { train: "yes" }): Nearby =>
  ({ name, lat, lon, city: "Town", datasource: { raw: { osm_type: "n", osm_id: Math.round(lat * 1e5) + Math.round(lon * 1e5), railway: "station", ...raw } } })

/** Places as [name, lat, lng, day], and their days from February 1. */
function trip(list: [string, number, number, number][]) {
  const places = list.map(([name, lat, lng]) => ({ id: name, name, lat, lng, address: "", categoryId: "destinations" }))
  const days = Array.from({ length: Math.max(...list.map((l) => l[3])) }, (_, i) => ({
    id: `d${i + 1}`, name: `Day ${i + 1}`, date: `2027-02-0${i + 1}`, placeIds: list.filter((l) => l[3] === i + 1).map((l) => l[0]),
  }))
  return { places, days }
}
async function suggest({ places, days }: ReturnType<typeof trip>) {
  let found: Region[] = []
  await suggestRegions(places, days, [], new AbortController().signal, () => {}, (r) => (found = r))
  return found
}
const nights = (regions: Region[]) => [...new Set(regions.map((r) => `${r.checkIn} ${r.checkOut}`))]

const ORANGE_COUNTY = trip([
  ["Disneyland", 33.8121, -117.919, 1], ["Knott's", 33.8443, -118.0003, 2], ["Huntington", 33.6553, -118.0053, 3], ["Balboa", 33.6067, -117.89, 4],
  ["Laguna", 33.5422, -117.7854, 5], ["Capistrano", 33.5017, -117.6628, 6], ["San Clemente", 33.4194, -117.6207, 6], ["Dana Point", 33.4606, -117.698, 7],
])
const PARK = [
  station("Tomorrowland", 33.8124, -117.9158, { website: "https://disneyland.disney.go.com/attractions/disneyland/disneyland-railroad/" }),
  station("Calico Railroad", 33.8443, -118.0004, { tourism: "attraction" }),
  station("Camp Snoopy Depot", 33.8452, -117.9987, {}),
]

test("a week all over Orange County gets areas in the north and the south, and each night has one bed", async () => {
  stations = [...PARK, station("San Clemente Pier", 33.4196, -117.6197)]
  const found = await suggest(ORANGE_COUNTY)
  expect(new Set(found.map((r) => r.base)).size).toBe(2)
  expect(found.length).toBeGreaterThanOrEqual(4)
  expect(Math.max(...found.map((r) => r.lat))).toBeGreaterThan(33.75)
  expect(Math.min(...found.map((r) => r.lat))).toBeLessThan(33.55)
  const [first, second, ...more] = nights(found)
  expect(more).toEqual([])
  expect([first.split(" ")[0], second.split(" ")[1]]).toEqual(["2027-02-01", "2027-02-08"])
  expect(first.split(" ")[1]).toBe(second.split(" ")[0])
  expect(found.map((r) => r.name)).not.toContain("Camp Snoopy Depot")
  // Named after the town, not a part of it called "Beach".
  expect(found.filter((r) => r.name === "Beach")).toEqual([])
  expect(new Set(outlines.map((o) => o.costing))).toEqual(new Set(["auto"]))
})

test("where one part has nowhere to stay, its nights go to the other", async () => {
  hotelsAt = (at) => at.lat > 33.65
  // Somewhere else, as answers about hotels are kept.
  const found = await suggest({ ...ORANGE_COUNTY, places: ORANGE_COUNTY.places.map((p) => ({ ...p, lng: p.lng + 1 })) })
  expect(found.length).toBeGreaterThan(0)
  expect(nights(found)).toEqual(["2027-02-01 2027-02-08"])
})

test("a city with trains everywhere still goes by its stations, on foot, with one base", async () => {
  const osaka = trip([["Dotonbori", 34.6687, 135.5013, 1], ["Castle", 34.6873, 135.5262, 1], ["USJ", 34.6654, 135.4323, 2], ["Sumiyoshi", 34.6126, 135.4929, 3]])
  stations = osaka.places.flatMap((p) => [station(`${p.name} A`, p.lat + 0.002, p.lng), station(`${p.name} B`, p.lat, p.lng + 0.012)])
  const found = await suggest(osaka)
  expect(new Set(found.map((r) => r.base)).size).toBe(1)
  expect(found.every((r) => / [AB]$/.test(r.name))).toBe(true)
  expect(nights(found)).toEqual(["2027-02-01 2027-02-04"])
  expect(new Set(outlines.map((o) => o.costing))).toEqual(new Set(["pedestrian"]))
})

test("a small town without trains needs no car", () => {
  const near = [{ lat: 42.64, lng: 18.11 }, { lat: 42.65, lng: 18.09 }]
  expect(needsCar(near, [])).toBe(false)
  expect(needsCar(ORANGE_COUNTY.places, [])).toBe(true)
})

test("theme park trains aren't stations, and real ones are", () => {
  expect(PARK.map(rideOf)).toEqual(["yes", "yes", "maybe"])
  expect(rideOf(station("Maihama", 0, 0, { train: "yes", website: "https://www.jreast.co.jp/estation/" }))).toBe("no")
  expect(rideOf(station("Old Town", 0, 0, { network: "Metrolink", tourism: "attraction" }))).toBe("no")
  expect(rideOf(station("Universal City", 0, 0, { operator: "JR West" }))).toBe("no")
})

test("a chain is split until each part is narrow enough, and nothing gets lost", () => {
  const { places } = ORANGE_COUNTY
  expect(groupByBase(places)).toHaveLength(1)
  const parts = splitWide(places, 40, 6)
  expect(parts.every((p) => widthOf(p) <= 40)).toBe(true)
  expect(parts.flat().map((p) => p.id).sort()).toEqual(places.map((p) => p.id).sort())
  expect(splitWide(places, 40, 1)).toEqual([places])
  // All in one spot can't be split, and mustn't go on for ever.
  expect(splitWide([places[0], places[0]], 40, 6)).toHaveLength(1)
})

test("going back and forth doesn't give a night two beds", () => {
  const { places, days } = trip([["N1", 34, 0, 1], ["S1", 33.5, 0, 2], ["N2", 34, 0.01, 3], ["N3", 34, 0.02, 4], ["S2", 33.5, 0.01, 5], ["S3", 33.5, 0.02, 6]])
  const [north, south] = [places.filter((p) => p.id[0] === "N"), places.filter((p) => p.id[0] === "S")]
  expect(sharedDates([south, north], days)).toEqual([{ checkIn: "2027-02-05", checkOut: "2027-02-07" }, { checkIn: "2027-02-01", checkOut: "2027-02-05" }])
})

test("a free day before moving on is spent where they are, and a part without days gets no nights", () => {
  const { places, days } = trip([["N", 34, 0, 1], ["S", 33.5, 0, 4], ["Later", 33, 0, 4]])
  const later = places.splice(2, 1)
  days[3].placeIds = ["S"]
  expect(sharedDates([[places[0]], [places[1]], later], days)).toEqual([{ checkIn: "2027-02-01", checkOut: "2027-02-04" }, { checkIn: "2027-02-04", checkOut: "2027-02-05" }, {}])
  vi.setSystemTime(new Date("2027-03-01T12:00:00Z"))
  expect(datesFor(places, days)).toEqual({})
})
