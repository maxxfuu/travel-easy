import { beforeAll, beforeEach, expect, test, vi } from "vitest"

type Turn = { id: string; question: string; spots: unknown[]; [more: string]: unknown }
type Chat = { id: string; at: number; turns: Turn[] }
type Chats = {
  newChat(): Chat
  lastChat(trip: string): Chat
  loadChat(trip: string, id: string): Chat | null
  listChats(trip: string): Chat[]
  saveChat(trip: string, chat: Chat): void
  deleteChat(trip: string, id: string): void
  restoreChat(trip: string, chat: Chat): void
  forgetChats(trip?: string): void
  saysMissing(turn: { missing: string[]; spots: object[] }): boolean
  priceNow(spot: { hotel?: object }): object | undefined
}

/** Just enough of the browser's storage, with a limit. */
class Store {
  static limit = Infinity
  getItem(key: string) {
    return Object.hasOwn(this, key) ? (this as unknown as Record<string, string>)[key] : null
  }
  setItem(key: string, value: string) {
    if (value.length > Store.limit) throw new Error("Full")
    Object.assign(this, { [key]: value })
  }
  removeItem(key: string) {
    delete (this as unknown as Record<string, string>)[key]
  }
}

let chats: Chats
beforeAll(async () => {
  // The app looks at these as soon as it's imported.
  vi.stubGlobal("localStorage", new Store())
  vi.stubGlobal("sessionStorage", { getItem: () => null, setItem: () => {}, removeItem: () => {} })
  const node = { appendChild: () => {} }
  vi.stubGlobal("addEventListener", () => {})
  vi.stubGlobal("document", { documentElement: {}, head: node, createElement: () => node, createTextNode: () => node, addEventListener: () => {} })
  // Not by its plain name, or the app's code would be checked as the server's.
  const name = "sky-chat"
  chats = (await import(/* @vite-ignore */ `../src/lib/${name}.ts`)) as Chats
})

beforeEach(() => {
  Store.limit = Infinity
  vi.stubGlobal("localStorage", new Store())
})

const turn = (question: string): Turn => ({ id: question, question, files: [], saw: "", sample: false, answer: "Yes", spots: [], missing: [], planned: 0, error: "" })
const chat = (id: string, at: number, questions = [id]): Chat => ({ id, at, turns: questions.map(turn) })
const ids = () => chats.listChats("trip").map((c) => c.id)

test("a new chat keeps the earlier ones, newest first", () => {
  chats.saveChat("trip", chat("a", 1))
  chats.saveChat("trip", chat("b", 2))
  expect(ids()).toEqual(["b", "a"])
  expect(chats.lastChat("trip").id).toBe("b")
  chats.saveChat("trip", chats.newChat())
  expect(ids()).toEqual(["b", "a"])
  expect(chats.lastChat("trip").turns).toEqual([])
  expect(chats.loadChat("trip", "a")?.turns[0].question).toBe("a")
  expect(chats.listChats("other")).toEqual([])
})

test("the one chat from before is still there", () => {
  localStorage.setItem("skyhop:sky::trip", JSON.stringify([turn("old")]))
  expect(chats.lastChat("trip").turns[0].question).toBe("old")
  chats.saveChat("trip", chat("b", Date.now() + 1000))
  expect(chats.listChats("trip").map((c) => c.turns[0].question)).toEqual(["b", "old"])
})

test("deleting one can be undone, and leaves the rest", () => {
  const a = chat("a", 1)
  chats.saveChat("trip", a)
  chats.saveChat("trip", chat("b", 2))
  chats.deleteChat("trip", "a")
  expect(ids()).toEqual(["b"])
  chats.restoreChat("trip", a)
  expect(ids()).toEqual(["b", "a"])
  expect(chats.lastChat("trip").id).toBe("b")
  chats.deleteChat("trip", "b")
  expect(chats.lastChat("trip").turns).toEqual([])
})

test("the oldest make room when it's full", () => {
  chats.saveChat("trip", chat("a", 1))
  chats.saveChat("trip", chat("b", 2))
  Store.limit = localStorage.getItem("skyhop:sky::trip")!.length
  chats.saveChat("trip", chat("c", 3))
  expect(ids()).toEqual(["c", "b"])
})

test("forgetting covers one itinerary or all of them", () => {
  chats.saveChat("trip", chat("a", 1))
  chats.saveChat("other", chat("b", 1))
  chats.forgetChats("trip")
  expect([ids(), chats.listChats("other").length]).toEqual([[], 1])
  chats.forgetChats()
  expect(chats.listChats("other")).toEqual([])
})

test("a chat from before Sky could change a trip still opens, and what's new comes back too", async () => {
  const old = { ...turn("old"), spots: [{ id: "s", name: "Osaka Castle", address: "Osaka", lat: 34, lng: 135 }] }
  const hotel = { night: 100, total: 200, currency: "USD", at: Date.now() }
  const later = { ...turn("new"), undone: true, kept: ["Hotel A"], spots: [{ id: "h", name: "Hotel B", address: "", lat: 34, lng: 135, hotel }] }
  localStorage.setItem("skyhop:sky::trip", JSON.stringify({ openId: "a", chats: [{ id: "a", at: 1, turns: [old, later] }] }))
  const [first, second] = chats.lastChat("trip").turns
  expect(first).toMatchObject(old)
  expect(chats.priceNow(first!.spots[0] as object)).toBeUndefined()
  expect(second).toMatchObject(later)
  const spot = second!.spots[0] as { resolve(): Promise<object>; hotel: object }
  expect(await spot.resolve()).toMatchObject({ name: "Hotel B" })
  expect(chats.priceNow(spot)).toEqual(hotel)
})

test("a hotel's price only counts on the day it was found", () => {
  const found = (at: Date) => ({ hotel: { night: 100, at: at.getTime() } })
  vi.useFakeTimers({ now: new Date(2026, 11, 24, 23, 59) })
  expect(chats.priceNow(found(new Date(2026, 11, 24, 0, 1)))).toBeDefined()
  vi.setSystemTime(new Date(2026, 11, 25, 0, 1))
  expect(chats.priceNow(found(new Date(2026, 11, 24, 23, 59)))).toBeUndefined()
  vi.useRealTimers()
})

test("hotels to choose from don't hide that a stop isn't on the map", () => {
  const [hotel, stop, idea] = [{ hotel: {} }, { added: true }, {}]
  const says = (...spots: object[]) => chats.saysMissing({ missing: ["Nowhere"], spots })
  expect(says(stop, stop, stop, hotel, hotel, hotel)).toBe(true)
  expect(says(idea, idea, idea)).toBe(false)
  expect(chats.saysMissing({ missing: [], spots: [stop] })).toBe(false)
})
