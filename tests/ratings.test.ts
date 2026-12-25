import { expect, test, vi } from "vitest"

// Named here, so the checks for the server's code don't follow it into the browser's.
const FILE = "../src/lib/ratings.ts"
const google = vi.hoisted(() => ({ fetchFields: vi.fn() }))
vi.mock("../src/lib/google", () => ({ useGoogle: true }))
vi.mock("../src/lib/google-photos", () => ({ placesLibrary: async () => ({ Place: class { fetchFields = google.fetchFields } }) }))

test("a rating is only paid for once, and not at all if it came along earlier", async () => {
  const { keepRating, loadRating } = (await import(/* @vite-ignore */ FILE)) as { keepRating: (place: object) => void; loadRating: (id: string) => Promise<void> }
  google.fetchFields.mockResolvedValue({ place: { id: "a", rating: 4.1, userRatingCount: 472 } })
  await Promise.all([loadRating("a"), loadRating("a")])
  await loadRating("a")
  expect(google.fetchFields).toHaveBeenCalledOnce()
  // Found by Sky or clicked on the map, also when nobody rated it.
  keepRating({ id: "b", rating: null, userRatingCount: null })
  await loadRating("b")
  expect(google.fetchFields).toHaveBeenCalledOnce()
  // One that failed may be tried again.
  google.fetchFields.mockRejectedValueOnce(new Error("offline"))
  await loadRating("c")
  await loadRating("c")
  expect(google.fetchFields).toHaveBeenCalledTimes(3)
})
