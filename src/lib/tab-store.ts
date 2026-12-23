/**
 * Keeps things as long as this page is open, for a plan that doesn't save. They're in memory rather than in
 * sessionStorage, which browsers bring back when a closed tab or window is opened again. Only while the page reloads are
 * they written down, for the next one to pick up at once.
 */

const HANDOFF_KEY = "skyhop:handoff"
/** Long enough for a slow reload. After that, the page was closed. */
const HANDOFF_MS = 60_000

const kept = new Map<string, string>(pickUp())

function pickUp(): [string, string][] {
  try {
    const { at, items } = JSON.parse(sessionStorage.getItem(HANDOFF_KEY) ?? "null") as { at: number; items: [string, string][] }
    return Math.abs(Date.now() - at) < HANDOFF_MS ? items : []
  } catch {
    return [] // nothing there, or unreadable
  } finally {
    sessionStorage.removeItem(HANDOFF_KEY)
  }
}

export function handOff() {
  if (kept.size === 0) return
  try {
    sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ at: Date.now(), items: [...kept] }))
  } catch {
    // Too big for the browser: it doesn't last through a reload.
  }
}

/** The browser kept the page itself, for the back button, so it still has everything. */
export const takeBack = () => sessionStorage.removeItem(HANDOFF_KEY)

export const tabStore = {
  get length() {
    return kept.size
  },
  key: (i: number) => [...kept.keys()][i] ?? null,
  getItem: (key: string) => kept.get(key) ?? null,
  setItem: (key: string, value: string) => void kept.set(key, value),
  removeItem: (key: string) => void kept.delete(key),
}
