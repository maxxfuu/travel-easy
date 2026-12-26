import { useSyncExternalStore } from "react"
import type { Member } from "@shared/api"
import { sayHere } from "./api"

/** The server calls someone active until it hasn't heard from them for about two of these. */
const EVERY_MS = 15_000
const NONE: Member[] = []

let people = NONE
const listeners = new Set<() => void>()
const listen = (changed: () => void) => {
  listeners.add(changed)
  return () => void listeners.delete(changed)
}
function set(next: Member[]) {
  people = next
  listeners.forEach((changed) => changed())
}

/** Everyone in the open itinerary, the host first. Empty until someone is invited. */
export const usePeople = () => useSyncExternalStore(listen, () => people)

let again = () => {}
/** After inviting someone, to show them at once. */
export const lookAgain = () => again()

/** Tells the others that this itinerary is open here, and hears who else has it open. Returns how to stop. */
export function followPeople(itineraryId: string) {
  let stopped = false
  const beat = async () => {
    if (document.hidden) return
    const found = await sayHere(itineraryId).catch(() => null) // offline: next time
    if (found && !stopped) set(found.people)
  }
  void beat()
  again = () => void beat()
  const timer = setInterval(beat, EVERY_MS)
  document.addEventListener("visibilitychange", beat)
  return () => {
    stopped = true
    again = () => {}
    clearInterval(timer)
    document.removeEventListener("visibilitychange", beat)
    set(NONE)
  }
}
