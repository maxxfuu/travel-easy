import { beforeEach, expect, test, vi } from "vitest"

type Place = { name: string; address: string; lat: number; lng: number; googlePlaceId: string }
type Load = (place: Place, options: { restaurant?: boolean }, signal: AbortSignal) => Promise<{ image: string | null }>
// Named here, so the checks for the server's code don't follow it into the browser's.
const FILE = "../src/lib/place-info.ts"

const google = vi.hoisted(() => ({ photo: vi.fn() }))
vi.mock("../src/lib/google", () => ({ useGoogle: true }))
vi.mock("../src/lib/google-photos", () => ({ findGooglePhoto: google.photo }))
vi.mock("../src/lib/yelp-photos", () => ({ findYelpPhoto: async () => null }))
vi.mock("../src/lib/i18n", () => ({ getLang: () => "en", locale: () => "en-US" }))

const place = { name: "Kio Ramen", address: "Namba", lat: 34.66, lng: 135.5, googlePlaceId: "g" }
let load: Load

beforeEach(async () => {
  vi.resetModules()
  google.photo.mockReset().mockResolvedValue({ image: "https://i/1.jpg", credit: "Google" })
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => {} })
  // Wikipedia and Commons have nothing.
  vi.stubGlobal("fetch", vi.fn(async () => Response.json({})))
  ;({ loadPlaceInfo: load } = (await import(/* @vite-ignore */ FILE)) as { loadPlaceInfo: Load })
})

test("a Google photo is asked for once, also after the place is saved as a restaurant", async () => {
  const { signal } = new AbortController()
  for (const options of [{}, {}, { restaurant: true }, { restaurant: true }]) expect((await load(place, options, signal)).image).toBe("https://i/1.jpg")
  expect(google.photo).toHaveBeenCalledOnce()
})
