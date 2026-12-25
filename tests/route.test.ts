import { afterEach, beforeEach, expect, test, vi } from "vitest"

// The browser's code has its own TypeScript settings (tsconfig.app.json), so it's loaded without its types here.
const load = (name: string) => import(/* @vite-ignore */ `../src/lib/${name}.ts`)

const stop = (id: string, lat: number, lng: number) => ({ id, name: id, address: "", lat, lng, categoryId: "c", notes: "" })

beforeEach(() => {
  // The app looks at these as soon as it's imported.
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} })
  const node = { appendChild: () => {} }
  vi.stubGlobal("addEventListener", () => {})
  vi.stubGlobal("document", { documentElement: {}, head: node, createElement: () => node, createTextNode: () => node, addEventListener: () => {} })
})
afterEach(() => vi.unstubAllGlobals())

test("a day no timetable reaches yet uses the same weekday next week", async () => {
  const far = new Date(Date.now() + 200 * 86_400_000).toISOString().slice(0, 10)
  const asked: string[] = []
  vi.stubGlobal("fetch", async (url: string) => {
    if (!url.includes("transitous")) return new Response("", { status: 500 })
    const time = new URL(url).searchParams.get("time")!
    asked.push(time)
    if (Date.parse(time) - Date.now() > 30 * 86_400_000)
      return Response.json({ error: `query time ${time} is outside of loaded timetable window [2026-11-22 00:00, 2027-03-13 00:00[` }, { status: 400 })
    return Response.json({ itineraries: [{ duration: 600, legs: [{ mode: "RAIL", duration: 600, from: { name: "A" }, to: { name: "B" }, routeLongName: "Nara Line" }] }] })
  })
  const { planRoute } = await load("route")
  const plan = await planRoute([stop("a", 34.9677, 135.7792), stop("b", 34.9947, 135.7847)], {
    date: far,
    kinds: ["sight", "sight"],
    bikes: false,
    signal: new AbortController().signal,
    onProgress: () => {},
  })
  expect(plan.legs[0].steps[0]).toMatchObject({ mode: "train", line: "Nara Line" })
  expect(new Date(asked.at(-1)!).getUTCDay()).toBe(new Date(asked[0]).getUTCDay())
}, 15_000)

test("a night out comes after dinner, even when it's next to the brunch", async () => {
  const { bestOrder, arrivalTimes, canBeAdjacent } = await load("route")
  // On a line: the club, the brunch, a sight, and dinner furthest away.
  const kinds = ["night", "lunch", "sight", "dinner"]
  const at = [0, 1, 10, 20]
  const order = bestOrder(at.map((a) => at.map((b) => Math.abs(a - b))), kinds, false, false) as number[]
  expect(order.slice(-2).map((i) => kinds[i])).toEqual(["dinner", "night"])
  expect(arrivalTimes(order.map((i) => kinds[i]), [10, 10, 20]).at(-1)).toBeGreaterThanOrEqual(20 * 60 + 30)
  expect(canBeAdjacent(kinds, 0, 1)).toBe(false)
  expect(canBeAdjacent(kinds, 0, 3)).toBe(true)
})

test("a place is for the night as marked, or by a name that leaves no doubt", async () => {
  const { isNight } = await load("meal-guess")
  const named = (name: string, meal?: string) => isNight({ ...stop("a", 22.28, 114.15), name, meal })
  expect([named("The Iron Fairies", "night"), named("Volar Nightclub"), named("Brunch Club"), named("Karaoke Kan", "dinner")]).toEqual([true, true, false, false])
})
