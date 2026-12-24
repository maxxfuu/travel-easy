import { beforeAll, expect, test, vi } from "vitest"

// Named here, so the checks for the server's code don't follow it into the browser's.
const FILE = "../src/lib/google-find.ts"
type Check = (onMap: string, names: string[]) => boolean
let isNamed: Check
let isLikelyNamed: Check

beforeAll(async () => {
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const node = { append: () => {}, appendChild: () => {}, setAttribute: () => {} }
  vi.stubGlobal("addEventListener", () => {})
  vi.stubGlobal("document", { documentElement: {}, head: node, createElement: () => node, createTextNode: () => node, addEventListener: () => {} })
  ;({ isNamed, isLikelyNamed } = (await import(/* @vite-ignore */ FILE)) as Record<"isNamed" | "isLikelyNamed", Check>)
})

test("a place is found by the name Google has in brackets", () => {
  expect(isNamed("Taichung Public Main Library (Taichung Green Museumbrary)", ["Taichung Green Museumbrary"])).toBe(true)
  expect(isNamed("臺中市立圖書館總館(@臺中綠美圖)", ["臺中綠美圖"])).toBe(true)
  expect(isNamed("臺中市立圖書館總館（臺中綠美圖）", ["臺中市立圖書館總館"])).toBe(true)
})

test("another place is still refused, also when the brackets only say where it is", () => {
  expect(isNamed("National Taiwan Museum of Fine Arts", ["Taichung Green Museumbrary"])).toBe(false)
  expect(isNamed("Ichiran (Osaka)", ["Osaka Castle"])).toBe(false)
  expect(isNamed("Ichiran ()", ["Osaka Castle"])).toBe(false)
})

test("what Google puts first may have a longer name, or be known by its first letters", () => {
  expect(isLikelyNamed("Basílica de la Sagrada Família", ["Sagrada Familia"])).toBe(true)
  expect(isLikelyNamed("Mercat de la Boqueria", ["La Boqueria"])).toBe(true)
  expect(isLikelyNamed("The Museum of Modern Art", ["MoMA"])).toBe(true)
})

test("but not only share a part", () => {
  expect(isLikelyNamed("Place Georges Pompidou", ["Centre Pompidou"])).toBe(false)
  expect(isLikelyNamed("Shin-Umeda Ramen Street", ["Ramen"])).toBe(false)
  expect(isLikelyNamed("National Taiwan Museum of Fine Arts", ["Taichung Art Museum"])).toBe(false)
  // Further down the results, a longer name is more likely another place.
  expect(isNamed("Hotel Near Sagrada Familia Barcelona", ["Sagrada Familia"])).toBe(false)
})

test("a place asked for by name may be in the region around, but not on the other side of the world", async () => {
  const hill = (lat: number, lng: number) => ({ displayName: "Manhattan Hill", formattedAddress: "Somewhere", location: { lat: () => lat, lng: () => lng }, fetchFields: async () => {} })
  const taichung = { name: "Taichung", lat: 24.16, lng: 120.64, radiusKm: 25, language: "zh-TW" }
  const find = async (at: object, wider: boolean) => {
    const Place = Object.assign(function () { return at }, { searchByText: async () => ({ places: [{ id: "g" }] }) })
    vi.stubGlobal("google", { maps: { importLibrary: async () => ({ Place }) } })
    const { findOnGoogle } = (await import(/* @vite-ignore */ FILE)) as { findOnGoogle: (spot: object, area: object, signal: AbortSignal, wider: boolean) => Promise<object | null> }
    return findOnGoogle({ name: "Manhattan Hills", localName: "", address: "" }, taichung, new AbortController().signal, wider)
  }
  const [hongKong, kansas] = [hill(22.34, 114.14), hill(39.2, -96.6)]
  expect(await find(hongKong, false)).toBeNull()
  expect(await find(hongKong, true)).toMatchObject({ name: "Manhattan Hills", lat: 22.34 })
  expect(await find(kansas, true)).toBeNull()
})
