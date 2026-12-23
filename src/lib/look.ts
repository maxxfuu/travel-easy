import { useSyncExternalStore } from "react"
import { flushSync } from "react-dom"

/** How the app looks on this device: chosen on the profile page, and kept in this browser. */
export type Look = {
  theme: "system" | "light" | "dark"
  text: "small" | "normal" | "large"
  lessMotion: boolean
  moreContrast: boolean
}

// app.html reads this too, so the first thing shown is already right.
const KEY = "skyhop:look"
const USUAL: Look = { theme: "system", text: "normal", lessMotion: false, moreContrast: false }
const systemDark = matchMedia("(prefers-color-scheme: dark)")
const systemStill = matchMedia("(prefers-reduced-motion: reduce)")

function saved(): Look {
  try {
    const kept = { ...USUAL, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Look>) }
    // There used to be a size above large.
    return (kept.text as string) === "larger" ? { ...kept, text: "large" } : kept
  } catch {
    return USUAL
  }
}

let look = saved()
const listeners = new Set<() => void>()
const listen = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}

const isDark = () => look.theme === "dark" || (look.theme === "system" && systemDark.matches)

function apply() {
  const root = document.documentElement
  root.classList.toggle("dark", isDark())
  root.dataset.text = look.text
  root.toggleAttribute("data-less-motion", look.lessMotion)
  root.toggleAttribute("data-more-contrast", look.moreContrast)
  listeners.forEach((changed) => changed())
}

/** Called by the app only: the landing page and logging in are always light. */
export function startLook() {
  apply()
  systemDark.addEventListener("change", apply)
  systemStill.addEventListener("change", apply)
  // Other tabs follow.
  addEventListener("storage", (e) => {
    if (e.key !== KEY) return
    look = saved()
    apply()
  })
}

export function setLook(changes: Partial<Look>) {
  const wasDark = isDark()
  look = { ...look, ...changes }
  try {
    localStorage.setItem(KEY, JSON.stringify(look))
  } catch {
    // Full: it lasts until the page is closed.
  }
  // Everything changes color at once, so the whole page fades as one instead of each part by itself.
  if (isDark() !== wasDark && !stillness() && "startViewTransition" in document) document.startViewTransition(() => flushSync(apply))
  else apply()
}

/** Whether things should stay still, because of the device or what was chosen here. */
export const stillness = () => look.lessMotion || systemStill.matches

export const useLook = () => useSyncExternalStore(listen, () => look)
export const useDark = () => useSyncExternalStore(listen, isDark)
/** The device itself asks for less motion. */
export const useSystemStill = () => useSyncExternalStore(listen, () => systemStill.matches)
