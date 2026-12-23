import { beforeEach, expect, test, vi } from "vitest"

const press = (key: string, held: Partial<Record<"metaKey" | "ctrlKey" | "altKey" | "shiftKey", boolean>> = {}, code = "") => ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, target: null as EventTarget | null, ...held })
const writing = { closest: () => ({}) } as unknown as EventTarget

let kept: Record<string, string>
type Press = ReturnType<typeof press>
type Hotkeys = {
  isHotkey(action: string, e: Press): boolean
  setHotkey(action: string, combo: string): void
  pressed(e: Press): string | null
  problemWith(action: string, combo: string): unknown
  keysOf(combo: string, mac: boolean): string[]
}
// Named here, so the checks for the server's code don't follow it into the browser's.
const name = "hotkeys"
const load = async () => {
  vi.resetModules()
  return (await import(/* @vite-ignore */ `../src/lib/${name}.ts`)) as Hotkeys
}
beforeEach(() => {
  kept = {}
  vi.stubGlobal("localStorage", { getItem: (k: string) => kept[k] ?? null, setItem: (k: string, v: string) => void (kept[k] = v) })
})

test("starts with the usual shortcuts, with ⌘ or Ctrl", async () => {
  const { isHotkey } = await load()
  expect(isHotkey("sidebar", press("b", { metaKey: true }))).toBe(true)
  expect(isHotkey("sidebar", press("b", { ctrlKey: true }))).toBe(true)
  expect(isHotkey("sidebar", press("b"))).toBe(false)
  expect(isHotkey("next", press("ArrowRight"))).toBe(true)
})

test("a new shortcut replaces the old one, and is kept", async () => {
  ;(await load()).setHotkey("sidebar", "Mod+Shift+e")
  const { isHotkey } = await load()
  expect(isHotkey("sidebar", press("E", { metaKey: true, shiftKey: true }))).toBe(true)
  expect(isHotkey("sidebar", press("b", { metaKey: true }))).toBe(false)
  expect(isHotkey("next", press("ArrowRight"))).toBe(true)
})

test("a plain letter does nothing while someone is writing", async () => {
  const { isHotkey, setHotkey } = await load()
  setHotkey("sidebar", "m")
  expect(isHotkey("sidebar", press("m"))).toBe(true)
  expect(isHotkey("sidebar", { ...press("m"), target: writing })).toBe(false)
  setHotkey("sidebar", "Mod+m")
  expect(isHotkey("sidebar", { ...press("m", { metaKey: true }), target: writing })).toBe(true)
})

test("reads what's pressed", async () => {
  const { pressed } = await load()
  expect(pressed(press("Meta", { metaKey: true }))).toBeNull()
  expect(pressed(press("∫", { altKey: true }, "KeyB"))).toBe("Alt+b")
  expect(pressed(press("+", { metaKey: true }))).toBe("Mod++")
})

test("refuses one that's used already, or that the browser needs", async () => {
  const { problemWith } = await load()
  expect(problemWith("next", "ArrowLeft")).toEqual({ usedFor: "previous" })
  expect(problemWith("next", "ArrowRight")).toBeNull()
  for (const combo of ["Mod+w", "Mod+c", "Tab", "Shift+Tab", "Enter", "Space"]) expect(problemWith("next", combo)).toBe("reserved")
  expect(problemWith("next", "n")).toBeNull()
})

test("writes the keys as the keyboard does", async () => {
  const { keysOf } = await load()
  expect(keysOf("Mod+Shift+e", true)).toEqual(["⌘", "⇧", "E"])
  expect(keysOf("Mod+b", false)).toEqual(["Ctrl", "B"])
  expect(keysOf("Mod++", true)).toEqual(["⌘", "+"])
  expect(keysOf("ArrowLeft", true)).toEqual(["←"])
})

test("starts over when what was kept can't be read", async () => {
  kept["skyhop:hotkeys"] = "{nope"
  expect((await load()).isHotkey("next", press("ArrowRight"))).toBe(true)
})
