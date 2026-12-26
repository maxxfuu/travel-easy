import { expect, test } from "vitest"

type Keyboard = {
  keyboardHeight: (view: { bottom: number; top: number; height: number; scale: number }) => number
  agrees: (expecting: "up" | "down" | null, height: number) => boolean
}
// The file is the browser's, which these tests aren't typed for.
const name = "keyboard"
const { agrees, keyboardHeight } = (await import(/* @vite-ignore */ `../src/lib/${name}.ts`)) as Keyboard

test("the keyboard's height is what the visible part is short of the page", () => {
  expect(keyboardHeight({ bottom: 800, top: 0, height: 464, scale: 1 })).toBe(336)
  expect(keyboardHeight({ bottom: 800, top: 0, height: 800, scale: 1 })).toBe(0)
})

test("a browser that resizes the page for the keyboard leaves nothing covered", () => {
  expect(keyboardHeight({ bottom: 464, top: 0, height: 464, scale: 1 })).toBe(0)
})

test("a page that Safari slid up is covered by that much less", () => {
  expect(keyboardHeight({ bottom: 800, top: 150, height: 464, scale: 1 })).toBe(186)
})

test("a toolbar or a zoomed page isn't a keyboard", () => {
  expect(keyboardHeight({ bottom: 800, top: 0, height: 740, scale: 1 })).toBe(0)
  expect(keyboardHeight({ bottom: 800, top: 0, height: 400, scale: 2 })).toBe(0)
})

test("a measurement from before it has slid doesn't undo where it's going", () => {
  expect(agrees("up", 0)).toBe(false)
  expect(agrees("up", 336)).toBe(true)
  expect(agrees("down", 336)).toBe(false)
  expect(agrees("down", 0)).toBe(true)
  expect(agrees(null, 0)).toBe(true)
})
