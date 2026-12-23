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
