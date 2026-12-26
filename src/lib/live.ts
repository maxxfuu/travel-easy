import { catchUp } from "./library"

/** How soon others' changes show, while someone is at the screen. */
const EVERY_MS = 2_500
/** Left open with nobody there, or when the server can't be reached. */
const SLOW_MS = 15_000
const AWAY_MS = 5 * 60_000
const USED = ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"] as const

/** Shows what the others change in an itinerary, while it's open and in view. Returns how to stop. */
export function followTrip(itineraryId: string) {
  let stopped = false
  let timer = 0
  let running = false
  let usedAt = Date.now()
  const look = async () => {
    clearTimeout(timer)
    // In the background nobody sees it. Coming back looks at once.
    if (stopped || running || document.hidden) return
    running = true
    const reached = await catchUp(itineraryId)
    running = false
    // One after the other, so a slow connection never piles them up.
    if (!stopped) timer = window.setTimeout(look, reached && Date.now() - usedAt < AWAY_MS ? EVERY_MS : SLOW_MS)
  }
  const used = () => {
    const wasAway = Date.now() - usedAt >= AWAY_MS
    usedAt = Date.now()
    if (wasAway) void look()
  }
  void look()
  document.addEventListener("visibilitychange", look)
  addEventListener("online", look)
  for (const event of USED) addEventListener(event, used, { passive: true, capture: true })
  return () => {
    stopped = true
    clearTimeout(timer)
    document.removeEventListener("visibilitychange", look)
    removeEventListener("online", look)
    for (const event of USED) removeEventListener(event, used, { capture: true })
  }
}
