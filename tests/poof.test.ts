/** Which places go up in smoke: only those that are really removed. */
import { expect, test, vi } from "vitest"

vi.mock("../src/lib/library", () => ({ getTrip: () => null, onRemoving: () => {} }))
vi.mock("../src/lib/look", () => ({ stillness: () => false }))
const load = (name: string) => import(/* @vite-ignore */ `../src/lib/${name}.ts`)
const { removedBetween } = (await load("poof")) as { removedBetween(before: object, now: object): { id: string }[] }

const trip = (places: string[], ...days: string[][]) => ({ places: places.map((id) => ({ id })), days: days.map((placeIds, i) => ({ id: `day${i}`, placeIds })) })
const gone = (before: object, now: object) => removedBetween(before, now).map((p) => p.id)

test("a deleted place, and one taken off a day", () => {
  expect(gone(trip(["a", "b"], ["a", "b"]), trip(["b"], ["b"]))).toEqual(["a"])
  expect(gone(trip(["a", "b"], ["a", "b"]), trip(["a", "b"], ["b"]))).toEqual(["a"])
  expect(gone(trip(["a"], ["a"]), trip(["a"]))).toEqual(["a"])
})

test("not one that's moved to another day, put in another order or added", () => {
  expect(gone(trip(["a", "b"], ["a", "b"], []), trip(["a", "b"], ["b"], ["a"]))).toEqual([])
  expect(gone(trip(["a", "b"], ["a", "b"]), trip(["b", "a"], ["b", "a"]))).toEqual([])
  expect(gone(trip(["a"], ["a"]), trip(["a", "b"], ["a", "b"]))).toEqual([])
})
