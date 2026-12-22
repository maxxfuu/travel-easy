import { useCallback, useEffect, useRef, useState } from "react"
import { skipMotion } from "@/lib/motion"

/** The map's first flight takes 800 ms, and opening the sidebar resizes the map, so that waits for it to land. */
const FLIGHT_MS = 850
/** Long enough to see that it was closed. */
const PAUSE_MS = 250

/** Once per visit: changing itinerary starts the planner over, with the sidebar simply open. */
let arrived = false

/**
 * The sidebar starts closed and slides open, so people see where it came from.
 * `revealed` is false while something still covers the planner; it opens once that's gone.
 */
export function useSidebarArrival(revealed: boolean) {
  const [state, setState] = useState<"arriving" | "open" | "closed">(() => (arrived || skipMotion() ? "open" : "arriving"))
  const [first] = useState(() => !arrived)
  const mounted = useRef(0)
  useEffect(() => {
    mounted.current = performance.now()
  }, [])

  const setOpen = useCallback((open: boolean) => {
    arrived = true
    setState(open ? "open" : "closed")
  }, [])

  const arriving = state === "arriving"
  useEffect(() => {
    if (!arriving) arrived = true
  }, [arriving])
  useEffect(() => {
    if (!arriving || !revealed) return
    let timer = 0
    // In a background tab nobody would see it, so it waits for them there too.
    const schedule = () => {
      clearTimeout(timer)
      if (document.hidden) return
      timer = window.setTimeout(() => setOpen(true), Math.max(PAUSE_MS, mounted.current + FLIGHT_MS - performance.now()))
    }
    schedule()
    document.addEventListener("visibilitychange", schedule)
    return () => {
      clearTimeout(timer)
      document.removeEventListener("visibilitychange", schedule)
    }
  }, [arriving, revealed, setOpen])

  return { open: state === "open", setOpen, arriving, /** Whether this is the visit's first planner. */ first }
}
