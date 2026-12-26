import { catchUp } from "./library"
import { listen } from "./push"

/** How soon others' changes show, while someone is at the screen. */
const EVERY_MS = 2_500
/** Left open with nobody there, or when the server can't be reached. */
const SLOW_MS = 15_000
/** Some hear changes at once, through push.ts. Asking is then only for one that went unheard. */
const HEARD_MS = 30_000
const AWAY_MS = 5 * 60_000
const USED = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const

/** Shows what the others change in an itinerary, while it's open and in view. Returns how to stop. */
export function followTrip(itineraryId: string) {
  let stopped = false
  let timer = 0
  let running = false
  let again = false
  let listening = false
  let usedAt = Date.now()
  const look = async () => {
    // One that comes while it's looking may be about something newer.
    if (running) again = true
    clearTimeout(timer)
    // In the background nobody sees it. Coming back looks at once.
    if (stopped || running || document.hidden) return
    running = true
    again = false
    const reached = await catchUp(itineraryId)
    running = false
    if (stopped) return
    if (again) return void look()
    // One after the other, so a slow connection never piles them up.
    timer = window.setTimeout(look, !reached || Date.now() - usedAt >= AWAY_MS ? SLOW_MS : listening ? HEARD_MS : EVERY_MS)
  }
  const used = () => {
    const wasAway = Date.now() - usedAt >= AWAY_MS
    usedAt = Date.now()
    if (wasAway) void look()
  }
  const stopListening = listen(itineraryId, {
    changed: () => void look(),
    listening: (is) => {
      if (is === listening) return
      listening = is
      // Just joined: something may have changed before. Just lost: back to asking often.
      void look()
    },
  })
  void look()
  document.addEventListener("visibilitychange", look)
  addEventListener("online", look)
  for (const event of USED) addEventListener(event, used, { passive: true, capture: true })
  return () => {
    stopped = true
    clearTimeout(timer)
    stopListening()
    document.removeEventListener("visibilitychange", look)
    removeEventListener("online", look)
    for (const event of USED) removeEventListener(event, used, { capture: true })
  }
}
