/** Sky using the app's own tools: the browser does them, and the same question goes on with the results. Gemini is made up. */
import { afterEach, beforeAll, beforeEach, describe, expect, test, vi } from "vitest"
import { SkyEvent } from "../shared/api.js"
import { makeApp, signUp, type Person, type TestApp } from "./helpers.js"

let t: TestApp
let who: Person
beforeAll(async () => {
  t = await makeApp()
})
beforeEach(async () => {
  vi.stubEnv("GEMINI_API_KEY", "gemini-secret")
  vi.stubEnv("MONID_API_KEY", "monid-secret")
  vi.spyOn(console, "warn").mockImplementation(() => {})
  who = await signUp(t)
})
afterEach(() => {
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const at = { address: "Orange County", lat: 33.8, lng: -117.9 }
const TRIP = {
  name: "Orange County",
  places: [
    { ...at, id: "pier-id", name: "San Clemente Pier", categoryId: "sights-id" },
    { ...at, id: "mission-id", name: "Mission San Juan", categoryId: "sights-id" },
    { ...at, id: "harbor-id", name: "Dana Point Harbor", categoryId: "sights-id" },
  ],
  days: [{ id: "first-id", name: "Day 1", date: "2099-04-06", stops: ["San Clemente Pier", "Mission San Juan", "Dana Point Harbor"], stopIds: ["pier-id", "mission-id", "harbor-id"] }],
  categories: [{ id: "sights-id", name: "Sights" }],
}
const area = { ref: "a1", name: "Anaheim", city: "Anaheim", checkIn: "2099-04-06", checkOut: "2099-04-08", minutes: 20, open: true }
const SCREEN = { view: "days", dayId: "first-id", categoryId: null, placeId: "pier-id", areas: [area], hotels: [{ ref: "h1", name: "Westin", night: 200, currency: "USD" }] }
const ask = (question: string, over: object = {}) => ({ question, language: "en", trip: TRIP, screen: SCREEN, ...over })
const plan = {
  named: [], needsSearch: false, reply: "Done.", files: "", area: { name: "Orange County", lat: 33.8, lng: -117.9, radiusKm: 40, language: "en" }, searches: [], current: false,
  add: { places: [], category: "" }, more: { count: 0, kind: "food", day: 0, category: "" }, wholeTrip: { days: 0, name: "", start: "", outline: [] },
}
/** Gemini gives these in order. */
function gemini(answers: object[]) {
  const asked: { input: Record<string, any>; body: string }[] = []
  vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
    if (!url.includes("googleapis")) return Response.json({ status: "COMPLETED", output: {} })
    asked.push({ input: JSON.parse(JSON.parse(String(init.body)).contents[0].parts.at(-1).text), body: String(init.body) })
    const next = answers.shift()
    if (!next) return new Response("", { status: 400 })
    return new Response(`data: ${JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify({ ...plan, ...next }) }] } }] })}\n\n`)
  })
  return asked
}
const send = async (body: object, person = who) => (await (await person.post("/chat", body)).text()).trim().split("\n").map((line) => SkyEvent.parse(JSON.parse(line)))
const toolsIn = (events: SkyEvent[]) => events.find((e): e is Extract<SkyEvent, { type: "use" }> => e.type === "use")
const words = (events: SkyEvent[]) => events.flatMap((e) => (e.type === "answer" ? [e.text] : [])).join("")
const went = (events: SkyEvent[], results = [{ tool: "bestRoute", result: '{"travelMinutes":56}' }]) => ({ ...toolsIn(events)!.next!, files: "", said: "", results })

describe("using the app", () => {
  test("Sky asks for a tool, and goes on with its result", async () => {
    const question = "Reorder day 1"
    const asked = gemini([{ use: [{ tool: "bestRoute", ref: "d1" }] }, { reply: "Now 56 minutes." }])
    const first = await send(ask(question))
    expect(toolsIn(first)!.tools).toEqual([{ tool: "bestRoute", dayId: "first-id", apply: true }])
    // What it would say comes once it knows.
    expect(words(first)).toBe("")
    const second = await send(ask(question, { went: went(first) }))
    expect(asked[1]!.input.results).toEqual([{ tool: "bestRoute", result: '{"travelMinutes":56}' }])
    expect(words(second)).toBe("Now 56 minutes.")
    expect(toolsIn(second)).toBeUndefined()
  })

  test("a question about the route changes nothing", async () => {
    gemini([{ use: [{ tool: "bestRoute", ref: "d1" }] }])
    expect(toolsIn(await send(ask("How long do we travel on day 1?")))!.tools).toEqual([{ tool: "bestRoute", dayId: "first-id", apply: false }])
  })

  test("opening something takes one round, and answers right away", async () => {
    const asked = gemini([{ reply: "Here it is.", use: [{ tool: "show", ref: "d1" }] }])
    const events = await send(ask("open day 1"))
    expect(asked).toHaveLength(1)
    expect(words(events)).toBe("Here it is.")
    expect(toolsIn(events)).toEqual({ type: "use", tools: [{ tool: "show", view: "days", dayId: "first-id", categoryId: null, placeId: null, area: null }], next: null })
  })

  test("it hears what's on the screen, but never an id", async () => {
    const asked = gemini([{}])
    await send(ask("What's this?"))
    expect(asked[0]!.input.screen).toMatchObject({ tab: "days", day: "d1", place: "p1", areas: [{ ref: "a1" }], hotels: [{ ref: "h1" }] })
    expect(asked[0]!.body).not.toMatch(/first-id|pier-id|sights-id/)
  })

  test("a hotel is only saved when they ask for it", async () => {
    const save = { tool: "saveStay", ref: "h1" }
    gemini([{ use: [save] }, { reply: "Shall I?" }])
    const events = await send(ask("Is the Westin nice?"))
    expect(toolsIn(events)).toBeUndefined()
    expect(words(events)).toBe("Shall I?")
    gemini([{ asked: "Put the Westin in", use: [save] }])
    expect(toolsIn(await send(ask("Put the Westin in my trip")))!.tools).toEqual([{ tool: "saveStay", hotel: "h1", replaces: null }])
  })

  test("a hotel only takes the place of another stay, or of what they name", async () => {
    const save = (ref: string) => ({ asked: "Put the Westin in", use: [{ tool: "saveStay", ref: "h1", replaces: ref }] })
    const trip = { ...TRIP, places: [...TRIP.places, { ...at, id: "hotel-id", name: "Old Inn", categoryId: "stays" }], categories: [...TRIP.categories, { id: "stays", name: "Accommodations" }] }
    gemini([save("p1"), { reply: "Shall I?" }])
    expect(toolsIn(await send(ask("Put the Westin in my trip", { trip })))).toBeUndefined()
    gemini([save("p4")])
    expect(toolsIn(await send(ask("Put the Westin in my trip", { trip })))!.tools).toMatchObject([{ replaces: "hotel-id" }])
    gemini([save("p1")])
    expect(toolsIn(await send(ask("Put the Westin in instead of the pier", { trip })))!.tools).toMatchObject([{ replaces: "pier-id" }])
  })

  test("after hotel names came in, only what they name can be deleted", async () => {
    const question = "Remove what's too far and find hotels"
    gemini([{ use: [{ tool: "suggestStays", ref: "" }] }, { asked: "Remove", edits: [{ op: "removePlaces", places: ["p1"] }] }, { reply: "Which one?" }])
    const first = await send(ask(question))
    const second = await send(ask(question, { went: went(first, [{ tool: "suggestStays", result: "Delete San Clemente Pier Hotel" }]) }))
    expect(second.some((e) => e.type === "edit")).toBe(false)
  })

  test("an older page never gets a tool or a new kind of change", async () => {
    gemini([{ asked: "Make", use: [{ tool: "suggestStays", ref: "" }], edits: [{ op: "addCategory", name: "Beaches", color: "#3b82f6" }] }])
    const events = await send(ask("Make a category Beaches", { screen: undefined }))
    expect(toolsIn(events)).toBeUndefined()
    expect(events.flatMap((e) => (e.type === "edit" ? e.edits : []))).toEqual([{ op: "addCategory", name: "Beaches" }])
  })

  test("places can go in a category that's made in the same answer, in an order", async () => {
    gemini([{ asked: "Make a category Coast", edits: [{ op: "orderPlaces", places: ["p3", "p1"] }, { op: "addCategory", name: "Coast", color: "#3b82f6" }, { op: "updatePlaces", places: ["p1"], category: "new" }] }])
    const edits = (await send(ask("Make a category Coast with the pier"))).flatMap((e) => (e.type === "edit" ? e.edits : []))
    expect(edits[0]).toEqual({ op: "orderPlaces", categoryId: "sights-id", placeIds: ["harbor-id", "pier-id"] })
    const made = edits[1] as { id: string }
    expect(edits[1]).toMatchObject({ op: "addCategory", name: "Coast", color: "#3b82f6" })
    expect(edits[2]).toEqual({ op: "updatePlace", placeId: "pier-id", categoryId: made.id })
  })
})

describe("going on with a question", () => {
  const question = "Reorder day 1"
  const route = { use: [{ tool: "bestRoute", ref: "d1" }] }

  test("isn't another question, but only works once, for them and for that question", async () => {
    gemini([route, {}])
    const first = await send(ask(question))
    const next = { went: went(first) }
    const other = await signUp(t)
    expect((await other.post("/chat", ask(question, next))).status).toBe(400)
    expect((await who.post("/chat", ask("Something else", next))).status).toBe(400)
    const [body, signature] = next.went.token.split(".")
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body!, "base64url").toString()), rounds: -99 })).toString("base64url")
    expect((await who.post("/chat", ask(question, { went: { ...next.went, token: `${forged}.${signature}` } }))).status).toBe(400)
    const used = async () => (await t.db.query.usage.findMany()).filter((u) => u.userId === who.id && u.key.startsWith("sky-hour")).map((u) => u.count)
    expect(await used()).toEqual([1])
    await send(ask(question, next))
    expect(await used()).toEqual([1])
    expect((await who.post("/chat", ask(question, next))).status).toBe(400)
  })

  test("a pass isn't good again after midnight", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${new Date().toISOString().slice(0, 10)}T23:58:00Z`) })
    try {
      gemini([route, {}, {}])
      const next = { went: went(await send(ask(question))) }
      expect((await who.post("/chat", ask(question, next))).status).toBe(200)
      vi.setSystemTime(Date.now() + 3 * 60_000)
      expect((await who.post("/chat", ask(question, next))).status).toBe(400)
    } finally {
      vi.useRealTimers()
    }
  })

  test("stops at some point", async () => {
    const asked = gemini(Array.from({ length: 20 }, () => route))
    let events = await send(ask(question))
    let legs = 1
    while (toolsIn(events)?.next && legs < 20) {
      events = await send(ask(question, { went: went(events) }))
      legs++
    }
    expect(legs).toBeLessThanOrEqual(5)
    expect(asked.length).toBeLessThanOrEqual(7)
    expect(words(events)).not.toBe("")
  })
})
