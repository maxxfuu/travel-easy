import { useSyncExternalStore } from "react"
import type { Invitation } from "@shared/api"
import { getInvitations } from "./api"

/** How often it looks for new ones while the page is in view. */
const EVERY_MS = 30_000
const NONE: Invitation[] = []

let waiting = NONE
const listeners = new Set<() => void>()
const listen = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}
function set(next: Invitation[]) {
  waiting = next
  listeners.forEach((changed) => changed())
}

/** Itineraries someone is invited to and hasn't joined yet. */
export const useInvitations = () => useSyncExternalStore(listen, () => waiting)

/** Not shown any more once it's accepted. */
export const dropInvitation = (id: string) => set(waiting.filter((i) => i.id !== id))

async function look() {
  if (document.hidden) return
  const found = await getInvitations().catch(() => null) // offline: next time
  if (found) set(found.invitations)
}

/** Keeps up while the page is open. Returns how to stop. */
export function followInvitations() {
  void look()
  const timer = setInterval(look, EVERY_MS)
  addEventListener("focus", look)
  document.addEventListener("visibilitychange", look)
  return () => {
    clearInterval(timer)
    removeEventListener("focus", look)
    document.removeEventListener("visibilitychange", look)
  }
}
