import { useEffect, useState } from "react"
import { useMotionValueEvent, useSpring } from "motion/react"

/** Effort is counted in wheel pixels. Nothing at all shows for the first SECRET of it, so nobody finds this by accident. */
const SECRET = 480
const FULL = 2800
/** What a finger's travel, and its speed in px/ms on letting go, are worth in wheel pixels. */
const FINGER = 3.5
const FLICK = 400
/** Scrolling back counts for this much more than pushing on, so it's easy to leave. */
const LET_GO = 4
/** A pause in wheel events this long means a new swipe, not the last one coasting. */
const PAUSE = 150

const clamp = (v: number) => Math.min(1, Math.max(0, v))
const atBottom = () => {
  const page = document.documentElement
  return scrollY > 0 && scrollY + innerHeight >= page.scrollHeight - 2
}

/**
 * Turns pushing on past the bottom of the page into `lift`, how far the page has been raised, and `flight`, how far
 * the plane has got. Both run 0 to 1. Once lifted, the page stays where it was left until they scroll on or back.
 */
export function usePull() {
  const lift = useSpring(0, { stiffness: 170, damping: 26 })
  const flight = useSpring(0, { stiffness: 38, damping: 14 })
  const [near, setNear] = useState(false)
  const [open, setOpen] = useState(false)

  useMotionValueEvent(lift, "change", (v) => {
    setOpen(v > 0.002)
    // Back to the start only once out of sight, so the plane is never seen flying home.
    if (v <= 0.002) flight.jump(0)
  })

  useEffect(() => {
    let listening = false
    let effort = 0
    let timer = 0

    const push = (by: number) => {
      effort = Math.min(SECRET + FULL, Math.max(0, effort + (by < 0 ? by * LET_GO : by)))
      const x = clamp((effort - SECRET) / FULL)
      if (by < 0 && x === 0) return close()
      lift.set(1 - (1 - clamp(x / 0.35)) ** 2)
      if (x > 0) flight.set(clamp((x - 0.12) / 0.88))
    }
    const close = () => {
      clearTimeout(timer)
      effort = 0
      lift.set(0)
    }
    const settle = () => {
      clearTimeout(timer)
      // Only getting past the bottom takes one go. After that nothing hurries them.
      if (effort <= SECRET) timer = window.setTimeout(close, 500)
    }

    // Coasting into the bottom doesn't count: it takes a fresh swipe, seen as a pause or a sudden jump in speed.
    let fresh = false
    let last = 0
    let calm = Infinity
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.defaultPrevented || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return
      const by = e.deltaY * [1, 16, innerHeight][e.deltaMode]
      const now = performance.now()
      const paused = now - last > PAUSE
      last = now
      if (paused || Math.abs(by) > calm * 2 + 8) fresh = true
      calm = paused ? Math.abs(by) : Math.min(calm, Math.abs(by))
      if (by < 0 && effort <= SECRET) return
      e.preventDefault()
      if (!fresh) return
      push(Math.min(by, 200))
      if (effort > 0) settle()
    }

    let touch: { x: number; y: number; at: number; speed: number; ours: boolean } | null = null
    const touchStart = (e: TouchEvent) => {
      const t = e.touches[0]
      touch = e.touches.length === 1 ? { x: t.clientX, y: t.clientY, at: e.timeStamp, speed: 0, ours: false } : null
      if (effort > 0) clearTimeout(timer)
      if (!touch && effort > 0) settle()
    }
    const touchMove = (e: TouchEvent) => {
      if (!touch) return
      const t = e.touches[0]
      const up = touch.y - t.clientY
      if (!touch.ours) {
        // Anything but a push past the end is an ordinary scroll.
        if (!e.cancelable || (effort <= SECRET && (up <= 0 || Math.abs(t.clientX - touch.x) > up))) {
          touch = null
          if (effort > 0) settle()
          return
        }
        touch.ours = true
      }
      e.preventDefault()
      const dt = Math.max(1, e.timeStamp - touch.at)
      touch.speed = touch.speed * 0.6 + (up / dt) * 0.4
      touch.x = t.clientX
      touch.y = t.clientY
      touch.at = e.timeStamp
      push(up * FINGER)
    }
    const touchEnd = (e: TouchEvent) => {
      // A finger that stopped before letting go isn't a flick.
      if (touch?.ours && effort > SECRET && touch.speed > 0 && e.timeStamp - touch.at < 80) push(touch.speed * FLICK)
      touch = null
      if (effort > 0) settle()
    }

    // These can hold up scrolling, so they're only attached at the very bottom.
    const attach = () => {
      listening = true
      fresh = false
      calm = Infinity
      last = performance.now()
      setNear(true)
      addEventListener("wheel", wheel, { passive: false })
      addEventListener("touchstart", touchStart, { passive: true })
      addEventListener("touchmove", touchMove, { passive: false })
      addEventListener("touchend", touchEnd)
      addEventListener("touchcancel", touchEnd)
    }
    const detach = () => {
      listening = false
      touch = null
      close()
      removeEventListener("wheel", wheel)
      removeEventListener("touchstart", touchStart)
      removeEventListener("touchmove", touchMove)
      removeEventListener("touchend", touchEnd)
      removeEventListener("touchcancel", touchEnd)
    }
    const check = () => {
      if (atBottom() !== listening) (listening ? detach : attach)()
    }
    const resize = () => {
      // The page got longer or shorter: stay at its end, as moving off it would close the view.
      if (listening && effort > SECRET) scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" })
      check()
    }
    check()
    addEventListener("scroll", check, { passive: true })
    addEventListener("resize", resize)
    return () => {
      removeEventListener("scroll", check)
      removeEventListener("resize", resize)
      if (listening) detach()
    }
  }, [lift, flight])

  return { lift, flight, /** Whether the bottom has been reached yet, so the drawing can load ahead. */ near, open }
}
