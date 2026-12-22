import { useEffect, useState, useSyncExternalStore } from "react"
import { motion, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react"
import { cn } from "@/lib/utils"
import big from "./clouds/cloud-1.webp"
import small from "./clouds/cloud-2.webp"
import long from "./clouds/cloud-3.webp"

/** How far down the page the sky has completely gone. Also in theme.css. */
const GONE = 420

/** Fingers scroll without waiting for scripts, so there theme.css moves the sky instead. */
const TOUCH = matchMedia("(pointer: coarse)").matches

/** `part` is how far each cloud slides aside, and `rise` how much it lags behind the page, by the time the sky is gone. */
const CLOUDS = [
  { src: long, className: "top-6 left-[-9rem] w-[38rem] max-sm:left-[-15rem] max-sm:w-[26rem]", part: -170, rise: 90, drift: 26 },
  { src: big, className: "top-2 right-[-8rem] w-[34rem] max-sm:right-[-13rem] max-sm:w-[24rem]", part: 170, rise: 120, drift: 32 },
  { src: small, className: "top-[11.5rem] left-[9%] w-60 opacity-90 max-sm:top-[13rem] max-sm:left-[-4rem] max-sm:w-40", part: -110, rise: 40, drift: 20 },
  { src: small, className: "top-[13rem] right-[11%] w-52 -scale-x-100 opacity-85 max-sm:hidden", part: 110, rise: 30, drift: 23 },
  { src: small, className: "top-1 left-[41%] w-44 opacity-75 max-sm:hidden", part: -30, rise: 150, drift: 29 },
]

/** A bright sky behind the bar. Its lower edge curves gently and melts into the page; scrolling parts the clouds. */
export function Sky() {
  const still = useReducedMotion() ?? false
  const { scrollY } = useScroll()
  const opacity = useTransform(scrollY, [0, GONE], [1, 0])
  return (
    <motion.div
      aria-hidden
      style={TOUCH ? undefined : { opacity }}
      className="sky-fade pointer-events-none absolute inset-x-0 top-0 -z-10 h-[30rem] overflow-hidden bg-linear-to-b from-[#2ba3fb] via-[#7fcbff] to-[#d9f1ff] mask-[radial-gradient(130%_100%_at_50%_0%,#000_38%,rgb(0_0_0/0.82)_54%,rgb(0_0_0/0.45)_72%,rgb(0_0_0/0.14)_87%,transparent)] dark:from-[#1b5583] dark:via-[#1d3a52] dark:to-[#16181b]"
    >
      {CLOUDS.map((cloud, i) => (
        <Cloud key={i} {...cloud} delay={i * 0.04} scrollY={scrollY} still={still} />
      ))}
    </motion.div>
  )
}

const watchScroll = (changed: () => void) => {
  addEventListener("scroll", changed, { passive: true })
  return () => removeEventListener("scroll", changed)
}

/**
 * Carries the sky past the top of the page. theme.css does it for a mouse or trackpad, using `at-top`.
 * iPhones colour the strip around the clock like whatever is fixed to the top edge, so that gets one. */
export function SkyEdge() {
  const atTop = useSyncExternalStore(watchScroll, () => scrollY < 120)
  useEffect(() => {
    document.documentElement.classList.toggle("at-top", atTop)
  }, [atTop])
  // In front of the page, in the gap above the bar: Safari stops following it from behind.
  return TOUCH && atTop ? <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1.5 bg-[#2ba3fb] dark:bg-[#1b5583]" /> : null
}

function Cloud({ src, className, part, rise, drift, delay, scrollY, still }: (typeof CLOUDS)[number] & { delay: number; scrollY: MotionValue<number>; still: boolean }) {
  const x = useTransform(scrollY, [0, GONE], [0, still ? 0 : part])
  const y = useTransform(scrollY, [0, GONE], [0, still ? 0 : rise])
  const [loaded, setLoaded] = useState(false)
  // Starts out of sight past the edge it later parts towards. A percentage is of the sky's width.
  const away = still ? "none" : `translateX(${Math.sign(part) * 75}%)`
  const home = still ? "none" : "translateX(0%)"
  return (
    <motion.div
      style={TOUCH ? ({ "--part": `${part}px`, "--rise": `${rise}px` } as React.CSSProperties) : { x, y }}
      className="sky-part absolute inset-0"
    >
      <motion.div
        className="absolute inset-0"
        initial={{ opacity: still ? 0 : 1, transform: away }}
        animate={loaded ? { opacity: 1, transform: home } : undefined}
        // A beat after the page appears, so the arrival is noticed without being waited for.
        transition={{ duration: still ? 0.4 : 0.7, delay: still ? 0 : 0.1 + delay, ease: [0.23, 1, 0.32, 1] }}
      >
        <img
          src={src}
          alt=""
          onLoad={() => setLoaded(true)}
          draggable={false}
          style={{ animationDuration: `${drift}s` }}
          className={cn("absolute max-w-none animate-cloud dark:opacity-60 dark:brightness-50 dark:saturate-150", className)}
        />
      </motion.div>
    </motion.div>
  )
}
