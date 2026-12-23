import { useSyncExternalStore } from "react"

/** The app has two pages: the planner, and the profile over it. It's in the address, so going back works. */
const PROFILE = "#profile"

const listen = (changed: () => void) => {
  addEventListener("hashchange", changed)
  return () => removeEventListener("hashchange", changed)
}
export const useOnProfile = () => useSyncExternalStore(listen, () => location.hash === PROFILE)

/** Whether the planner is what going back leads to. */
let cameFromPlanner = false
let opener: Element | null = null

export function openProfile() {
  opener = document.activeElement
  cameFromPlanner = true
  location.hash = PROFILE
}

export function closeProfile() {
  if (cameFromPlanner) history.back()
  else {
    history.replaceState(null, "", location.pathname + location.search)
    dispatchEvent(new HashChangeEvent("hashchange"))
  }
  cameFromPlanner = false
}

/** Back to where they were, for the keyboard. Waits until the planner can be used again. */
export const focusOpener = () => requestAnimationFrame(() => opener instanceof HTMLElement && opener.focus({ preventScroll: true }))
