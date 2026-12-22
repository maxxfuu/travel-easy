import { useCallback, useEffect, useRef, useState } from "react"

const TICK = 50
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/**
 * A repeating timeline. Drawings read `t` and switch states; CSS transitions do the actual movement, so a slow
 * tick is enough. It only runs while on screen, and starts paused on `still` when reduced motion is on.
 */
export function useLoop(length: number, still: number) {
  const ref = useRef<HTMLDivElement>(null)
  const [t, setT] = useState(() => (reducedMotion() ? still : 0))
  const [playing, setPlaying] = useState(() => !reducedMotion())
  const [visible, setVisible] = useState(false)
  const [seeks, setSeeks] = useState(0)

  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.2 })
    io.observe(ref.current!)
    return () => io.disconnect()
  }, [])

  useEffect(() => {
    if (!playing || !visible) return
    let last = performance.now()
    const id = setInterval(() => {
      const now = performance.now()
      // Browsers slow timers in background tabs; don't leap ahead on return.
      const step = Math.min(now - last, TICK * 4)
      last = now
      setT((v) => (v + step) % length)
    }, TICK)
    return () => clearInterval(id)
  }, [playing, visible, length])

  const seek = useCallback((to: number) => {
    setT(to)
    setSeeks((n) => n + 1)
  }, [])
  return { ref, t, playing, running: playing && visible, /** Changes with every jump. */ seeks, toggle: () => setPlaying((p) => !p), play: () => setPlaying(true), seek }
}

/** The part of `text` typed so far. */
export const typed = (text: string, t: number, start: number, perChar = 75) =>
  text.slice(0, Math.max(0, Math.floor((t - start) / perChar)))
