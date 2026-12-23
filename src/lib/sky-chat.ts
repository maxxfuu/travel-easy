import type { FoundSpot } from "./sky"
import { inMyLanguage } from "./google-find"
import { USER_KEY } from "./sync"

/** The conversation with Sky, one for each itinerary. It's only kept in this browser, until a new one or logging out. */

/** One question and what came back. */
export type Turn = {
  id: string
  question: string
  /** The names of what was sent along. */
  files: string[]
  /** What Sky saw in them, so it still knows later. */
  saw: string
  sample: boolean
  answer: string
  spots: (FoundSpot & { /** It's in the trip now. */ added?: boolean })[]
  /** Names that couldn't be found on the map. */
  missing: string[]
  /** How many it found that were already in the trip. */
  planned: number
  error: string
}

const PREFIX = "skyhop:sky:"
const KEEP = 60
const keyOf = (itineraryId: string) => `${PREFIX}${localStorage.getItem(USER_KEY) ?? ""}:${itineraryId}`

export function loadChat(itineraryId: string): Turn[] {
  try {
    const turns = JSON.parse(localStorage.getItem(keyOf(itineraryId)) ?? "[]") as Turn[]
    return turns.map((turn) => ({ ...turn, spots: turn.spots.map((s) => ({ ...s, resolve: () => (s.googlePlaceId ? inMyLanguage(s) : Promise.resolve(s)) })) }))
  } catch {
    return []
  }
}

export function saveChat(itineraryId: string, turns: Turn[]) {
  const key = keyOf(itineraryId)
  try {
    if (turns.length > 0) localStorage.setItem(key, JSON.stringify(turns.slice(-KEEP)))
    else localStorage.removeItem(key)
  } catch {
    // Full: it lasts until the page is closed.
  }
}

/** Forgets the conversation of one itinerary, or all of them. */
export function forgetChats(itineraryId?: string) {
  if (itineraryId) return localStorage.removeItem(keyOf(itineraryId))
  for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX)) localStorage.removeItem(key)
}
