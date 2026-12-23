import { expect, test } from "vitest"

type Spot = { name: string; source: { platform: string } | null }
type Picker = { add(spot: Spot): void; finish(): Promise<void> }
// The browser's code has its own TypeScript settings, so it's loaded without its types here.
const name = "spot-picker"
const { spotPicker } = (await import(/* @vite-ignore */ `../src/lib/${name}.ts`)) as { spotPicker: (show: (spot: Spot) => Promise<boolean>) => Picker }

const spots = (names: string) => names.split(" ").map((name) => ({ name, source: name[0] === "n" ? null : { platform: name[0]! } }))
/** Suggests all of them, and gives back which were shown and which were looked up. */
async function pick(names: string, lost: string[] = []) {
  const shown: string[] = []
  const looked: string[] = []
  const picker = spotPicker(async ({ name }) => {
    looked.push(name)
    await Promise.resolve()
    if (lost.includes(name)) return false
    shown.push(name)
    return true
  })
  for (const spot of spots(names)) {
    picker.add(spot)
    await Promise.resolve()
  }
  await picker.finish()
  return { shown, looked }
}

test("shows five at most, two from each site", async () => {
  expect((await pick("t1 t2 t3 t4 t5 y1 i1 i2 i3")).shown).toEqual(["t1", "t2", "y1", "i1", "i2"])
})

test("takes more from one site when the others have nothing", async () => {
  expect((await pick("t1 t2 t3 t4 t5 t6")).shown).toEqual(["t1", "t2", "t3", "t4", "t5"])
  expect((await pick("t1 t2 t3 y1")).shown.toSorted()).toEqual(["t1", "t2", "t3", "y1"])
})

test("the next one steps in for one that can't be found", async () => {
  const { shown, looked } = await pick("t1 y1 i1 t2 y2 i2 t3", ["y1", "t2"])
  expect(shown.toSorted()).toEqual(["i1", "i2", "t1", "t3", "y2"])
  expect(looked).toHaveLength(7)
})

test("shows every place asked for by name, next to the others", async () => {
  const { shown } = await pick("n1 n2 n3 n4 n5 n6 t1 t2 y1 y2 i1 i2", ["n2"])
  expect(shown.toSorted()).toEqual(["i1", "n1", "n3", "n4", "n5", "n6", "t1", "t2", "y1", "y2"])
})

test("looks up no more than it needs, and passes on what went wrong", async () => {
  expect((await pick("t1 y1 i1 t2 y2 i2 t3 y3")).looked).toHaveLength(5)
  const picker = spotPicker(() => Promise.reject(new Error("Offline")))
  picker.add(spots("t1")[0]!)
  await expect(picker.finish()).rejects.toThrow("Offline")
})
