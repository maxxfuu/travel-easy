import { beforeEach, expect, test, vi } from "vitest"

type Place = { name: string; address: string; lat: number; lng: number; googlePlaceId?: string }
type Spot = Place & { id: string; resolve: () => Promise<Place> }
// Named here, so the checks for the server's code don't follow it into the browser's.
const FILE = "../src/lib/spot-ready.ts"

const look = vi.hoisted(() => ({ up: vi.fn<(place: { name: string }) => Promise<{ image: string | null }>>() }))
vi.mock("../src/lib/place-info", () => ({ loadPlaceInfo: look.up }))
vi.mock("../src/lib/i18n", () => ({ getLang: () => "en" }))

let loaded: () => void
let preparePhoto: (spot: Spot) => Promise<unknown>
const resolve = vi.fn<() => Promise<Place>>()
const place = { name: "Museumbrary", address: "台中", lat: 24, lng: 120 }

beforeEach(async () => {
  vi.useFakeTimers()
  vi.resetModules()
  resolve.mockReset().mockResolvedValue(place)
  look.up.mockReset().mockResolvedValue({ image: "https://i/1.jpg" })
  vi.stubGlobal(
    "Image",
    class {
      src = ""
      decode = () => new Promise<void>((done) => (loaded = done))
    },
  )
  ;({ preparePhoto } = (await import(/* @vite-ignore */ FILE)) as { preparePhoto: typeof preparePhoto })
  return () => void vi.useRealTimers()
})

/** Whether the pin may show, asked after a while. */
async function ready(spot: Spot) {
  let done = false
  void preparePhoto(spot).then(() => (done = true))
  await vi.advanceTimersByTimeAsync(1000)
  return () => done
}

test("a pin waits for its photo", async () => {
  const isReady = await ready({ ...place, id: "a", resolve })
  expect(isReady()).toBe(false)
  loaded()
  await vi.advanceTimersByTimeAsync(0)
  expect(isReady()).toBe(true)
})

test("but not forever, nor when there's none or the lookup fails", async () => {
  const slow = await ready({ ...place, id: "a", resolve })
  await vi.advanceTimersByTimeAsync(6000)
  expect(slow()).toBe(true)
  look.up.mockResolvedValue({ image: null })
  expect((await ready({ ...place, id: "b", resolve }))()).toBe(true)
  look.up.mockRejectedValue(new Error("offline"))
  expect((await ready({ ...place, id: "c", resolve }))()).toBe(true)
})

test("a Google place isn't looked up again only for its pin, as that costs money", async () => {
  await ready({ ...place, googlePlaceId: "g", id: "a", resolve })
  expect(look.up).toHaveBeenCalledOnce()
  expect(resolve).not.toHaveBeenCalled()
})
