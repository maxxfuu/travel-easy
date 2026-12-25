/** Doing a big task in pieces. */
import { expect, test } from "vitest"
import { inTurn } from "../server/in-turn.js"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const never = new AbortController().signal

test("starts the next as soon as one is done, and gives everything in order", async () => {
  const log: string[] = []
  let busy = 0
  let most = 0
  const piece = (name: string, ms: number) =>
    async function* () {
      log.push(name)
      most = Math.max(most, ++busy)
      yield `${name}1`
      await wait(ms)
      yield `${name}2`
      busy--
      log.push(`${name} done`)
    }
  const got: string[] = []
  for await (const part of inTurn([piece("a", 120), piece("b", 20), piece("c", 20), piece("d", 20)], 2, never)) got.push(part)
  expect(got).toEqual(["a1", "a2", "b1", "b2", "c1", "c2", "d1", "d2"])
  expect(most).toBe(2)
  // Not in rounds: c and d don't wait for the slow first one.
  expect(log.indexOf("d")).toBeLessThan(log.indexOf("a done"))
})

test("stops the others when nobody reads on", async () => {
  let stopped = 0
  let started = 0
  const piece = async function* (signal: AbortSignal) {
    started++
    signal.addEventListener("abort", () => stopped++)
    yield 1
    await wait(30)
    signal.throwIfAborted()
  }
  for await (const _ of inTurn([piece, piece, piece], 2, never)) break
  await wait(60)
  expect([started, stopped]).toEqual([2, 2])
})

test("ends with an error when time is up, also for what never started", async () => {
  const time = AbortSignal.timeout(30)
  const stuck = async function* (signal: AbortSignal) {
    yield 1
    await new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason as Error)))
  }
  const got: number[] = []
  await expect((async () => { for await (const part of inTurn([stuck, stuck, stuck], 1, time)) got.push(part) })()).rejects.toThrow()
  expect(got).toEqual([1])
})
