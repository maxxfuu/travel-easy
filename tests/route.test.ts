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
