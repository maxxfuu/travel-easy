/**
 * Sky from the question to the saved trip: the browser's code asks our real API, carries out the answer, and what it
 * then saves goes to the real API too. Only Gemini, trivago and the map's search are made up.
 */
import { afterEach, beforeAll, beforeEach, expect, test, vi } from "vitest"
import { FIRST_CATEGORIES, FIRST_DISPLAY, type FullItinerary, type SkyEvent, type Trip } from "../shared/api.js"
import { aPlace, makeApp, newItinerary, read, signUp, type Person, type TestApp } from "./helpers.js"

// The browser's code has its own TypeScript settings, so it's loaded without its types here.
const load = (name: string) => import(/* @vite-ignore */ `../src/lib/${name}.ts`)

type Request = { method: string; path: string; body?: unknown }
const open = vi.hoisted(() => ({ trip: null as unknown, sent: [] as unknown[] }))
vi.mock("../src/lib/library", async () => {
  const { applyChange } = (await import(/* @vite-ignore */ `../src/lib/${"itinerary"}.ts`)) as { applyChange: (trip: unknown, change: object) => unknown }
  const change = (method: string, url: string, body?: unknown) => {
    const made = { method, path: `/itineraries/${(open.trip as { id: string }).id}${url}`, body }
    open.trip = applyChange(open.trip, made)
    open.sent.push(made)
  }
  return { change, getTrip: () => open.trip, setDisplay: (display: object) => change("PATCH", "", { display }), renameItinerary: (name: string) => change("PATCH", "", { name }), useData: () => null, getSettings: () => null, getAccess: () => null }
})
vi.mock("../src/lib/hotels", () => ({ loadFilters: () => ({ currency: "USD", adults: 2, rooms: 1 }) }))
const trip = () => open.trip as FullItinerary

type Undo = { undo(): boolean; hasChanges(): boolean }
type Changes = { take(event: SkyEvent): Promise<void>; settle(): Promise<void>; kept(): string[] }
let web: {
  askSky(question: string, files: [], turns: [], trip: object, signal: AbortSignal): AsyncGenerator<SkyEvent>
  locate(spot: object, area: object, places: [], signal: AbortSignal): Promise<object | string>
  whole(spot: object): Promise<object>
  skyChanges(options: object): Changes
  startUndo(): Undo
  watchBudget(): () => string
  actions: Record<string, (...args: unknown[]) => unknown>
}

const usd = (amount: number, estimate = true) => ({ amount, currency: "USD", estimate })
const at = { address: "Osaka", lat: 34.69, lng: 135.5 }
const START: Trip = {
  categories: [...FIRST_CATEGORIES],
  places: [
    aPlace({ ...at, id: "castle", name: "Osaka Castle", cost: usd(20) }),
    aPlace({ ...at, id: "museum", name: "Science Museum", cost: usd(30), notes: "Go early", booking: "done" }),
    aPlace({ ...at, id: "tower", name: "Tsutenkaku", cost: { amount: 900, currency: "JPY", estimate: false } }),
    aPlace({ ...at, id: "sushi", name: "Sushi Bar", categoryId: "eat", meal: "dinner", cost: usd(50) }),
  ],
  days: [
    { id: "one", name: "Day 1", date: "2099-04-06", placeIds: ["castle", "museum"] },
    { id: "two", name: "Day 2", date: "2099-04-07", placeIds: ["tower", "sushi"] },
  ],
  display: FIRST_DISPLAY,
}

const plan = {
  named: [] as object[],
  needsSearch: false,
  reply: "Done.",
  files: "",
  area: { name: "Osaka", lat: 34.69, lng: 135.5, radiusKm: 15, language: "ja" },
  searches: [] as object[],
  add: { places: [], category: "" },
  more: { count: 0, kind: "food", day: 0, category: "" },
  current: false,
  wholeTrip: { days: 0, name: "", start: "", outline: [] as object[] },
}
const named = (name: string, kind = "food") => ({ name, localName: "", address: "", kind, mustBook: false })
const stay = { checkIn: "2099-04-06", checkOut: "2099-04-08", put: true }
const pick = (name: string, day: number) => ({ name, localName: "", address: "", kind: "sight", said: "Good.", post: -1, mustBook: false, day, meal: "", spare: false, instead: "", costEach: 10 })

/** What the map knows. */
const MAP = ["Ramen Shop", "Kuromon Market", "Shinsekai", "Sumiyoshi Taisha"]

let t: TestApp
let who: Person
let answers: object[]
beforeAll(async () => {
  t = await makeApp()
})
beforeEach(async () => {
  vi.stubEnv("GEMINI_API_KEY", "gemini-secret")
  vi.stubEnv("MONID_API_KEY", "monid-secret")
  const node = { append: () => {}, appendChild: () => {}, setAttribute: () => {} }
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  vi.stubGlobal("addEventListener", () => {})
  vi.stubGlobal("document", { documentElement: {}, head: node, createElement: () => node, createTextNode: () => node, addEventListener: () => {} })
  answers = []
  vi.stubGlobal("fetch", async (input: string | URL, init?: RequestInit) => {
    const url = String(input)
    if (url === "/api/chat") return who.send("POST", "/chat", String(init!.body))
    if (url.includes("generativelanguage.googleapis.com")) {
      const next = answers.shift()
      return next ? new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(next) }] } }] })}\n\n`) : new Response("", { status: 400 })
    }
    if (url.includes("trivago.com")) {
      const deal = { advertiser: "A site", price_per_night: "$150", price_per_stay: "$300", deal_url: "https://www.trivago.com/x" }
      return Response.json({ result: { structuredContent: { accommodations: [{ accommodation_id: "1", accommodation_name: "Hotel New", latitude: 34.7, longitude: 135.51, review_rating: "8.5", deals: [deal] }] } } })
    }
    if (url.includes("photon")) {
      const i = MAP.indexOf(new URL(url).searchParams.get("q")!)
      return Response.json({ features: i < 0 ? [] : [{ geometry: { coordinates: [135.52 + i / 100, 34.65] }, properties: { name: MAP[i], osm_type: "N", osm_id: i + 1, osm_key: "amenity", osm_value: "restaurant", city: "Osaka" } }] })
    }
    if (url.includes("monid")) return Response.json({ status: "COMPLETED", output: {} })
    return Response.json([])
  })
  const [sky, changes, edit, store, build, money] = await Promise.all(["sky", "sky-changes", "sky-edit", "store", "sky-trip", "sky-budget"].map(load))
  web = { ...sky, ...changes, ...edit, ...store, ...build, ...money } as typeof web
  who = await signUp(t)
  await begin()
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

async function begin(start: Trip = START) {
  open.trip = await newItinerary(who, start)
  open.sent = []
}

/** Asks like the page does, and carries out the answer. */
async function ask(question: string, ...gemini: object[]) {
  answers = gemini
  const { signal } = new AbortController()
  const undo = web.startUndo()
  const budgetNow = web.watchBudget()
  const missing: string[] = []
  const changes = web.skyChanges({
    signal,
    find: async (spot: object, area: object) => {
      const found = await web.locate(spot, area, [], signal)
      return typeof found === "string" ? found : web.whole(found)
    },
    onStop: () => {},
    onBuilding: () => {},
    onPlanned: (_: object, __: number, lacking: string[]) => missing.push(...lacking),
    addNamed: async () => {},
    onHotel: () => {},
    isRouting: () => false,
  })
  let answer = ""
  const { name, places, days, categories, budget } = trip()
  for await (const event of web.askSky(question, [], [], { name, places, days, categories, budget }, signal)) {
    if (event.type === "answer") answer += event.text
    await changes.take(event)
  }
  await changes.settle()
  return { answer, budget: budgetNow(), undo, missing, kept: changes.kept() }
}

const nameOf = (id: string) => trip().places.find((p) => p.id === id)!.name
const days = () => trip().days.map((d) => d.placeIds.map(nameOf))
const names = () => trip().places.map((p) => p.name).toSorted()
/** Without the order of categories in one list, which the server doesn't keep, and how it's looked at. */
const contents = ({ name, budget, categories, places, days }: FullItinerary) => ({
  name,
  budget: budget ?? null,
  categories,
  places: categories.map((c) => places.filter((p) => p.categoryId === c.id)),
  days: days.map(({ id, name, date, placeIds }) => ({ id, name, date, placeIds })),
})
/** Sends what the browser queued, and compares what's saved then with what it shows. */
async function isSaved() {
  for (const { method, path, body } of open.sent.splice(0) as Request[]) {
    const res = await who.send(method, path, body)
    expect(res.status, `${method} ${path}: ${await res.clone().text()}`).toBeLessThan(300)
  }
  expect(contents(await read(who, trip().id))).toEqual(JSON.parse(JSON.stringify(contents(trip()))))
}

test("removes a place, and moves another to the day they say", async () => {
  await ask("remove the museum and move the castle to day 2, first thing", {
    ...plan,
    asked: "remove the museum and move the castle to day 2",
    edits: [{ op: "removePlaces", places: ["p2"] }, { op: "moveStops", places: ["p1"], day: "d1", toDay: "d2", after: "start" }],
  })
  expect(days()).toEqual([[], ["Osaka Castle", "Tsutenkaku", "Sushi Bar"]])
  expect(names()).not.toContain("Science Museum")
  await isSaved()
})

test("a replacement that's on the map takes the old one's place", async () => {
  const { kept } = await ask("swap the tower for Ramen Shop", { ...plan, asked: "swap the tower for Ramen Shop", named: [named("Ramen Shop")], replace: [{ old: "p3", by: "Ramen Shop" }] })
  expect(days()).toEqual([["Osaka Castle", "Science Museum"], ["Ramen Shop", "Sushi Bar"]])
  expect(names()).not.toContain("Tsutenkaku")
  expect(kept).toEqual([])
  await isSaved()
})

test("without one on the map, the old one stays and that's said", async () => {
  const before = contents(trip())
  const { kept, undo } = await ask("swap the tower for Nowhere Bar", { ...plan, asked: "swap the tower for Nowhere Bar", named: [named("Nowhere Bar")], replace: [{ old: "p3", by: "Nowhere Bar" }] })
  expect(contents(trip())).toEqual(before)
  expect(kept).toEqual(["Tsutenkaku"])
  expect(undo.hasChanges()).toBe(false)
})

test("the budget only counts what's really in the trip", async () => {
  await begin({ ...START, budget: { amount: 500, currency: "USD" } })
  const swap = { ...plan, asked: "swap the museum", replace: [{ old: "p2", by: "Nowhere Bar" }], named: [named("Nowhere Bar")] }
  expect((await ask("swap the museum for Nowhere Bar", swap)).budget).toBe("")
  const more = { ...plan, needsSearch: true, searches: [{ platform: "tiktok", query: "osaka" }], more: { count: 2, kind: "sight", day: 1, category: "" } }
  const { budget } = await ask("add two sights", more, { answer: "Two.", stops: [pick("Shinsekai", 1), pick("Gone Garden", 1)] })
  // 20 + 30 + 50, and one of the two at 10 for each of them.
  expect(budget).toMatch(/\$120 of \$500/)
})

test("one of two places with the same name moves to a new day", async () => {
  await begin({ ...START, places: START.places.map((p) => (p.id === "tower" ? { ...p, name: "Osaka Castle", lat: 34.8 } : p)) })
  await ask("move the castle on day 2 to a new day", { ...plan, asked: "move the castle on day 2", edits: [{ op: "addDay", name: "Day 3" }, { op: "moveStops", places: ["p3"], day: "d2", toDay: "new" }] })
  expect(trip().days.map((d) => d.placeIds)).toEqual([["castle", "museum"], ["sushi"], ["tower"]])
  await isSaved()
})

test("a hotel goes in with its live price, and the budget is added up from everything in its currency", async () => {
  const { answer, budget } = await ask(
    "our budget is $1000, and put a hotel in",
    { ...plan, asked: "put a hotel in", budget: { amount: 1000, currency: "USD" }, hotels: [{ ...stay, days: ["d1", "d2"] }] },
    { ...plan, reply: "I put a hotel in. Its price may change." },
  )
  expect(days()).toEqual([["Osaka Castle", "Science Museum", "Hotel New"], ["Tsutenkaku", "Sushi Bar", "Hotel New"]])
  expect(trip().places.find((p) => p.name === "Hotel New")).toMatchObject({ categoryId: "stays", cost: usd(300, false) })
  expect(trip().budget).toEqual({ amount: 1000, currency: "USD" })
  // 20 + 30 + 50 + 300. The yen aren't converted.
  expect(answer).toBe("I put a hotel in. Its price may change.")
  expect(budget).toMatch(/\$400 of \$1,000.*\$600 left/)
  expect(budget).toMatch(/estimates.*Not counted.*¥900/)
  await isSaved()
})

test("a whole trip with a hotel gets all its stops, and the hotel at the end of each night's day", async () => {
  await begin({ ...START, places: [], days: [] })
  await ask(
    "plan 2 days in Osaka from 6 April 2099 with a hotel",
    { ...plan, asked: "with a hotel", needsSearch: true, searches: [{ platform: "tiktok", query: "osaka" }], wholeTrip: { days: 2, name: "2 days in Osaka", start: "2099-04-06", outline: [{ where: "Namba", about: "Food" }, { where: "Tennoji", about: "Temples" }] }, hotels: [stay] },
    { answer: "Day 1.", stops: [pick("Kuromon Market", 1), pick("Shinsekai", 1)] },
    { answer: "Day 2.", stops: [pick("Sumiyoshi Taisha", 2)] },
  )
  expect(days()).toEqual([["Kuromon Market", "Shinsekai", "Hotel New"], ["Sumiyoshi Taisha", "Hotel New"]])
  await isSaved()
})

const everything = () =>
  ask(
    "remove the museum, move the castle to day 2, swap the tower for Ramen Shop, budget $1000 and put a hotel in",
    {
      ...plan,
      asked: "remove the museum, move the castle to day 2",
      named: [named("Ramen Shop")],
      edits: [{ op: "removePlaces", places: ["p2"] }, { op: "moveStops", places: ["p1"], day: "d1", toDay: "d2" }],
      replace: [{ old: "p3", by: "Ramen Shop" }],
      budget: { amount: 1000, currency: "USD" },
      hotels: [{ ...stay, days: ["d1", "d2"] }],
    },
    { ...plan, reply: "All done." },
  )

test("one Undo takes back everything an answer changed", async () => {
  const before = contents(trip())
  const { undo } = await everything()
  expect(days()).toEqual([["Hotel New"], ["Ramen Shop", "Sushi Bar", "Osaka Castle", "Hotel New"]])
  await isSaved()
  expect(undo.undo()).toBe(true)
  expect(contents(trip())).toEqual(before)
  await isSaved()
  expect(undo.undo()).toBe(false)
})

test("Undo leaves alone what they changed themselves since", async () => {
  const { undo } = await everything()
  web.actions.addDay!("Mine", "")
  web.actions.updatePlace!("sushi", { notes: "Window seat" })
  web.actions.setBudget!({ amount: 2000, currency: "USD" })
  expect(undo.undo()).toBe(true)
  expect(days()).toEqual([["Osaka Castle", "Science Museum"], ["Tsutenkaku", "Sushi Bar"], []])
  expect(trip().days.at(-1)!.name).toBe("Mine")
  expect(trip().places.find((p) => p.id === "sushi")!.notes).toBe("Window seat")
  expect(trip().places.find((p) => p.id === "museum")).toMatchObject({ notes: "Go early", booking: "done", cost: usd(30) })
  expect(trip().budget).toEqual({ amount: 2000, currency: "USD" })
  expect(names()).toEqual(["Osaka Castle", "Science Museum", "Sushi Bar", "Tsutenkaku"])
  await isSaved()
})
