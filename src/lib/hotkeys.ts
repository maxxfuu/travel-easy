import { useSyncExternalStore } from "react"

/** What a shortcut can do. */
export type Action = "sidebar" | "previous" | "next"
type Press = Pick<KeyboardEvent, "key" | "code" | "metaKey" | "ctrlKey" | "altKey" | "shiftKey">

/** Written like "Mod+Shift+b", where Mod is ⌘ or Ctrl. Kept in this browser, as keyboards differ. */
const KEY = "skyhop:hotkeys"
export const USUAL: Record<Action, string> = { sidebar: "Mod+b", previous: "ArrowLeft", next: "ArrowRight" }
const ACTIONS = Object.keys(USUAL) as Action[]
const HELD = new Set(["Meta", "Control", "Alt", "Shift", "CapsLock", "Fn", "Dead", "Process", "Unidentified"])
/** Moving around and pressing buttons with the keyboard needs these. */
const NEEDED = new Set(["Tab", "Enter", "Escape", "Space"])
/** The browser keeps some of these to itself, and the others are for editing text. */
const TAKEN = new Set([..."acfhlnpqrstvwxyz"].map((k) => `Mod+${k}`))

/** The shortcut being pressed, or null while only ⌘, Shift and the like are down. */
export function pressed(e: Press): string | null {
  if (HELD.has(e.key)) return null
  // Option makes other letters on a Mac, so then it goes by the key itself.
  const plain = e.altKey ? /^(?:Key|Digit)(.)$/.exec(e.code)?.[1] : undefined
  const key = plain ?? (e.key === " " ? "Space" : e.key)
  const mods = [(e.metaKey || e.ctrlKey) && "Mod", e.altKey && "Alt", e.shiftKey && "Shift"].filter(Boolean)
  return [...mods, key.length === 1 ? key.toLowerCase() : key].join("+")
}

function saved(): Record<Action, string> {
  try {
    const kept = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, unknown>
    return Object.fromEntries(ACTIONS.map((a) => [a, typeof kept[a] === "string" ? kept[a] : USUAL[a]])) as Record<Action, string>
  } catch {
    return USUAL
  }
}

let hotkeys = saved()
const listeners = new Set<() => void>()
const change = (next: Record<Action, string>) => {
  hotkeys = next
  listeners.forEach((changed) => changed())
}
// Other tabs follow.
globalThis.addEventListener?.("storage", (e) => (e as StorageEvent).key === KEY && change(saved()))

/** Why a shortcut can't be used for `action`: something else has it, or it's not free to use. */
export function problemWith(action: Action, combo: string): { usedFor: Action } | "reserved" | null {
  const other = ACTIONS.find((a) => a !== action && hotkeys[a] === combo)
  if (other) return { usedFor: other }
  return NEEDED.has(combo.replace(/^(?:(?:Mod|Alt|Shift)\+)+(?=.)/, "")) || TAKEN.has(combo) ? "reserved" : null
}

export function setHotkey(action: Action, combo: string) {
  const next = { ...hotkeys, [action]: combo }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    // Full: it lasts until the page is closed.
  }
  change(next)
}

/** Whether this press is the shortcut for `action`. One without ⌘ or Option is left alone while someone is writing. */
export function isHotkey(action: Action, e: Press & { target: EventTarget | null }) {
  if (pressed(e) !== hotkeys[action]) return false
  const writing = (e.target as Element | null)?.closest?.("input, textarea, select, [contenteditable=true]")
  return !writing || /^(Mod|Alt)\+/.test(hotkeys[action])
}

export const useHotkeys = () =>
  useSyncExternalStore((changed) => {
    listeners.add(changed)
    return () => void listeners.delete(changed)
  }, () => hotkeys)

const NAMES: Record<string, string> = { ArrowLeft: "←", ArrowRight: "→", ArrowUp: "↑", ArrowDown: "↓", Backspace: "⌫", Delete: "Del", PageUp: "PgUp", PageDown: "PgDn" }

/** The keys of a shortcut, one by one, as they're written on this computer's keyboard. */
export function keysOf(combo: string, mac = /Mac|iP/.test(navigator.platform)): string[] {
  const [mods] = /^(?:(?:Mod|Alt|Shift)\+)*/.exec(combo)!
  const key = combo.slice(mods.length)
  const names: Record<string, string> = mac ? { Mod: "⌘", Alt: "⌥", Shift: "⇧" } : { Mod: "Ctrl", Alt: "Alt", Shift: "Shift" }
  return [...mods.split("+").filter(Boolean).map((m) => names[m]), NAMES[key] ?? (key.length === 1 ? key.toUpperCase() : key)]
}
