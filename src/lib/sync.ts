import { handOff, tabStore, takeBack } from "./tab-store"
import { ApiRequestError, request } from "./api"
import { countChange } from "./metrics"

/** One request that changes something, as listed in docs/api.md. */
export type Change = { method: "POST" | "PUT" | "PATCH" | "DELETE"; path: string; body?: unknown }
/** Ids sort in the order the changes were made. */
export type Entry = Change & { id: string }

/** Whose account this browser was last opened with. */
export const USER_KEY = "skyhop:user"
const LATER_MS = 800
const MAX_DELAY_MS = 60_000

type Store = Pick<Storage, "length" | "key" | "getItem" | "setItem" | "removeItem">
type Lock = (name: string, run: () => Promise<void>) => Promise<void>
type Options = {
  send?: (change: Change) => Promise<unknown>
  /** The server refused a change, so it won't be sent again. */
  onDrop: (entry: Entry, error: Error) => void
  /** Logged out, or someone else logged in. What's waiting stays for next time. */
  onSignedOut: () => void
  /** Their plan doesn't save any more. What's waiting stays. */
  onPlanEnded?: () => void
  /** Keeps changes without ever sending them, for a plan that doesn't save. */
  held?: boolean
  /** True while changes can't be sent, false once they go through again. */
  onTrouble?: (stuck: boolean) => void
  storage?: Store
  lock?: Lock
  retryMs?: number
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

/** Later fields win, one level deep: `{ display: { view } }` keeps the other display fields. */
function merge(a: unknown, b: unknown): unknown {
  if (!isObject(a) || !isObject(b)) return b
  const nested = Object.entries(b).map(([k, v]) => [k, isObject(v) && isObject(a[k]) ? { ...a[k], ...v } : v])
  return { ...a, ...Object.fromEntries(nested) }
}

// One tab sends at a time, for all of them. Old browsers without locks send twice at worst, which changes nothing.
const webLock: Lock = (name, run) => (globalThis.navigator?.locks ? navigator.locks.request(name, run) : run())

const PREFIX = "skyhop:outbox:"
/** Chats with Sky: see sky-chat.ts. */
export const CHAT_PREFIX = "skyhop:sky:"
const prefixOf = (userId: string) => `${PREFIX}${userId}:`

/**
 * Changes waiting to be sent, strictly in order. Each is saved under its own key, so tabs never overwrite each
 * other's and closing the page loses nothing.
 */
export class Outbox {
  readonly userId: string
  readonly #prefix: string
  readonly #options: Options
  readonly #send: (change: Change) => Promise<unknown>
  readonly #storage: Store
  /** Changes that didn't fit in the browser's storage. */
  #memory: Entry[] = []
  #later = new Map<string, { change: Change; timer: ReturnType<typeof setTimeout> }>()
  #lastTime = 0
  #running = false
  #stopped = false
  #wake = () => {}
  #idle = new Set<() => void>()
  #adding = new Set<(entry: Entry) => void>()

  constructor(userId: string, options: Options) {
    this.userId = userId
    this.#prefix = prefixOf(userId)
    this.#options = options
    this.#send = options.send ?? (({ method, path, body }) => request(method, path, body))
    this.#storage = options.storage ?? localStorage
  }

  /** Every tab's waiting changes, oldest first. */
  pending(): Entry[] {
    const entries = [...this.#memory]
    for (let i = 0; i < this.#storage.length; i++) {
      const key = this.#storage.key(i)
      if (!key?.startsWith(this.#prefix)) continue
      try {
        entries.push(JSON.parse(this.#storage.getItem(key)!) as Entry)
      } catch {
        // Unreadable: nothing to send.
      }
    }
    return entries.sort((a, b) => (a.id < b.id ? -1 : 1))
  }

  get busy() {
    return this.#later.size > 0 || this.pending().length > 0
  }

  /** Some changes are only in this page and would be lost with it. */
  get unsaved() {
    return this.#memory.length > 0
  }

  add(change: Change) {
    countChange(change.method, change.path)
    this.commit()
    this.#put(change)
  }

  /** For settings that change many times in a row: sent once they've been left alone for a moment. */
  later(change: Change) {
    const key = `${change.method} ${change.path}`
    const waiting = this.#later.get(key)
    if (waiting) clearTimeout(waiting.timer)
    const body = waiting ? merge(waiting.change.body, change.body) : change.body
    this.#later.set(key, { change: { ...change, body }, timer: setTimeout(() => this.commit(), LATER_MS) })
  }

  /** Stops holding back what `later` was given. */
  commit() {
    const waiting = [...this.#later.values()]
    this.#later.clear()
    for (const { change, timer } of waiting) {
      clearTimeout(timer)
      this.#put(change)
    }
  }

  onAdd(listener: (entry: Entry) => void) {
    this.#adding.add(listener)
    return () => void this.#adding.delete(listener)
  }

  /** Sends now instead of waiting for the next try. */
  kick() {
    this.#wake()
    void this.#run()
  }

  /** Waits until everything is sent, or `ms` have passed. False if something is still waiting. */
  async settle(ms: number) {
    this.commit()
    if (this.#options.held || !this.pending().length) return true
    if (this.#stopped) return false
    let timer: ReturnType<typeof setTimeout> | undefined
    let done = () => {}
    await new Promise<void>((resolve) => {
      done = resolve
      this.#idle.add(done)
      timer = setTimeout(done, ms)
      this.kick()
    })
    clearTimeout(timer)
    this.#idle.delete(done)
    return !this.pending().length
  }

  /** Follows the page and the connection. */
  listen() {
    addEventListener("online", () => this.kick())
    addEventListener("pagehide", () => this.commit())
    addEventListener("beforeunload", (e) => {
      this.commit()
      if (this.unsaved) e.preventDefault()
    })
    document.addEventListener("visibilitychange", () => (document.hidden ? this.commit() : this.kick()))
  }

  #put(change: Change) {
    // After everything already waiting, even if the clock was moved back.
    const last = Number(this.pending().at(-1)?.id.split("-")[0] ?? 0)
    this.#lastTime = Math.max(Date.now(), this.#lastTime + 1, last + 1)
    const entry: Entry = { ...change, id: `${String(this.#lastTime).padStart(15, "0")}-${crypto.randomUUID().slice(0, 8)}` }
    try {
      this.#storage.setItem(this.#prefix + entry.id, JSON.stringify(entry))
    } catch {
      this.#memory.push(entry)
    }
    this.#adding.forEach((listener) => listener(entry))
    void this.#run()
  }

  #remove({ id }: Entry) {
    this.#storage.removeItem(this.#prefix + id)
    this.#memory = this.#memory.filter((e) => e.id !== id)
  }

  async #run(): Promise<void> {
    if (this.#running || this.#stopped || this.#options.held) return
    this.#running = true
    try {
      await (this.#options.lock ?? webLock)(this.#prefix, () => this.#drain())
    } finally {
      this.#running = false
    }
    // Something may have been added just as it finished.
    if (!this.#stopped && this.pending().length) return this.#run()
    this.#idle.forEach((done) => done())
  }

  async #drain() {
    let failures = 0
    while (!this.#stopped) {
      const [entry] = this.pending()
      if (!entry) return
      // The cookie is shared between tabs: never send one person's changes as another.
      const user = this.#storage.getItem(USER_KEY)
      if (user && user !== this.userId) return this.#stop()
      let refused: Error | null = null
      try {
        await this.#send(entry)
      } catch (e) {
        const status = e instanceof ApiRequestError ? e.status : 400
        if (status === 401) return this.#stop()
        if (status === 402) return this.#stop(this.#options.onPlanEnded)
        if (status === 0 || status === 429 || status >= 500) {
          // Not for a single hiccup.
          if (failures === 1) this.#options.onTrouble?.(true)
          await this.#pause(Math.min(MAX_DELAY_MS, (this.#options.retryMs ?? 1000) * 2 ** failures++))
          continue
        }
        refused = e as Error
      }
      this.#remove(entry)
      if (failures > 1) this.#options.onTrouble?.(false)
      failures = 0
      if (refused) this.#options.onDrop(entry, refused)
    }
  }

  #stop(tell = this.#options.onSignedOut) {
    this.#stopped = true
    tell?.()
  }

  #pause(ms: number) {
    return new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, ms)
      this.#wake = () => {
        clearTimeout(timer)
        resolve()
      }
    })
  }
}

let outbox: Outbox | null = null

/** This page's outbox; made once per person. */
export function openOutbox(userId: string, options: Options) {
  if (outbox?.userId === userId) return outbox
  outbox = new Outbox(userId, options)
  if (typeof document !== "undefined") outbox.listen()
  outbox.kick()
  return outbox
}

/** For a plan that doesn't save: changes last until the page is closed, also through a reload. Settings still go in the other one. */
export function holdOutbox(userId: string) {
  const held = new Outbox(userId, { held: true, storage: tabStore, onDrop: () => {}, onSignedOut: () => {} })
  addEventListener("pagehide", () => {
    held.commit()
    handOff()
  })
  addEventListener("pageshow", takeBack)
  return held
}

/**
 * Moves someone's waiting changes to where their plan keeps them: to this tab when it doesn't save, and from there to
 * the browser, to be sent, once it does. Chats with Sky come along then. One that doesn't fit stays where it is.
 */
export function moveWaiting(userId: string, saves: boolean) {
  const [from, to] = saves ? [tabStore, localStorage] : [localStorage, tabStore]
  const chats = saves ? keysIn(from, `${CHAT_PREFIX}${userId}:`) : []
  for (const key of [...keysIn(from, prefixOf(userId)).sort(), ...chats]) {
    const value = from.getItem(key)!
    if (!saves && isAlwaysSaved(value)) continue
    try {
      to.setItem(key, value)
    } catch {
      return
    }
    from.removeItem(key)
  }
}

/** Settings, and deleting a whole trip, on every plan. */
function isAlwaysSaved(entry: string) {
  try {
    const { method, path } = JSON.parse(entry) as Entry
    return path === "/me/settings" || (method === "DELETE" && /^\/itineraries\/[^/]+$/.test(path))
  } catch {
    return true // unreadable: nothing to move
  }
}

const keysIn = (storage: Store, prefix: string) => Array.from({ length: storage.length }, (_, i) => storage.key(i)!).filter((key) => key.startsWith(prefix))

/** Forgets trips and chats that were only in this tab. */
export function forgetHeld() {
  for (const key of keysIn(tabStore, "")) tabStore.removeItem(key)
}

/**
 * Call before logging out. Sends what's waiting, then forgets who was here. False if something couldn't be sent: it
 * stays in this browser, and is sent the next time the same person logs in here.
 */
export async function flushAndClear(): Promise<boolean> {
  if (outbox && !(await outbox.settle(10_000))) return false
  localStorage.removeItem(USER_KEY)
  forgetHeld()
  return true
}
