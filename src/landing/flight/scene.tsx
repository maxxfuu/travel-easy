import { useEffect, useImperativeHandle, useRef, type Ref } from "react"
import { motion, useTransform, type MotionValue } from "motion/react"
import { cn } from "@/lib/utils"
import big from "../clouds/cloud-1.webp"
import small from "../clouds/cloud-2.webp"
import long from "../clouds/cloud-3.webp"
import { drawGlobe, layout, type Layout } from "./globe"
import "./flight.css"

/** `slide` is how far the plane's journey carries each cloud, and `dark` how much of it is left at night. */
const BEHIND = [
  { src: long, className: "top-[17%] left-[-7rem] w-[34rem] aspect-[812/265] max-sm:w-[21rem]", slide: -110, dark: 0.34, drift: 26 },
  { src: big, className: "top-[24%] right-[-7rem] w-[30rem] aspect-[var(--big)] max-sm:top-[21%] max-sm:w-[17rem]", slide: -150, dark: 0.24, drift: 32 },
  { src: small, className: "top-[13%] left-[44%] w-52 aspect-[var(--small)] opacity-80 max-sm:w-32", slide: -70, dark: 0.26, drift: 22 },
]
const FRONT = [
  { src: big, className: "bottom-[-4rem] left-[-9rem] w-[36rem] aspect-[var(--big)] max-sm:bottom-[-1rem] max-sm:w-[20rem]", slide: -170, dark: 0.4, drift: 24 },
  { src: long, className: "bottom-[-3rem] right-[-12rem] w-[42rem] aspect-[812/265] max-sm:bottom-[-1rem] max-sm:w-[24rem]", slide: -230, dark: 0.32, drift: 29 },
]

/** The same scatter every time. More of them towards the top. */
const STARS = Array.from({ length: 110 }, (_, i) => {
  const at = (n: number) => ((Math.sin(i * n + n) * 43758.5453) % 1 + 1) % 1
  return { x: at(12.9898) * 100, y: at(78.233) ** 1.5 * 70, r: 0.5 + at(37.719) ** 3 * 1.1, twinkle: i % 4 === 0, delay: at(9.17) * -4 }
})

type Props = { ref: Ref<HTMLDivElement>; lift: MotionValue<number>; flight: MotionValue<number>; open: boolean; still: boolean }

export default function Scene({ ref, lift, flight, open, still }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const plane = useRef<HTMLDivElement>(null)
  useImperativeHandle(ref, () => root.current!)

  const y = useTransform(lift, (v) => (still ? "0%" : `${(1 - v) * 100}%`))
  const opacity = useTransform(lift, (v) => (still ? v : 1))
  const dusk = useTransform(flight, [0.12, 0.5], [0, 1])
  const night = useTransform(flight, [0.42, 0.85], [0, 1])
  const day = useTransform(night, (v) => 1 - v)
  const sunY = useTransform(flight, [0, 0.55], ["0cqh", "42cqh"])
  const sunset = useTransform(flight, [0.4, 0.55], [1, 0])
  const moonY = useTransform(flight, [0.42, 0.95], ["52cqh", "0cqh"])
  const moonlight = useTransform(flight, [0.42, 0.6], [0, 1])

  useEffect(() => {
    const ctx = canvas.current!.getContext("2d")!
    let at: Layout | undefined
    const draw = () => {
      if (!at) return
      const f = flight.get()
      const angle = at.end * (2 * f - 1)
      drawGlobe(ctx, at, f, night.get(), angle)
      plane.current!.style.transform = `translate(${at.cx + at.orbit * Math.sin(angle)}px, ${at.cy - at.orbit * Math.cos(angle)}px) rotate(${angle}rad)`
    }
    const size = new ResizeObserver(() => {
      const { offsetWidth: w, offsetHeight: h } = root.current!
      const dpr = Math.min(devicePixelRatio, 2)
      canvas.current!.width = w * dpr
      canvas.current!.height = h * dpr
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      at = layout(w, h)
      draw()
    })
    size.observe(root.current!)
    const stop = flight.on("change", draw)
    return () => {
      size.disconnect()
      stop()
    }
  }, [flight, night])

  const cloud = { flight, day, night, still }
  return (
    <motion.div
      ref={root}
      aria-hidden
      style={{ y, opacity, visibility: open ? "visible" : "hidden" }}
      className="flight pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[min(82svh,48rem)] max-sm:h-[78svh] overflow-hidden [container-type:size]"
    >
      <div className="absolute inset-0 bg-linear-to-b from-[#ff9a62] via-[#ffb978] via-40% to-[#ffe0a6]" />
      <motion.div style={{ opacity: dusk }} className="absolute inset-0 bg-linear-to-b from-[#5b3f8f] via-[#c25f8c] via-45% to-[#ff9f7a]" />
      <motion.div style={{ opacity: night }} className="absolute inset-0 bg-linear-to-b from-[#0b1036] via-[#231d5c] via-50% to-[#4d3585]" />
      <motion.svg style={{ opacity: night }} className="absolute inset-0 size-full">
        {STARS.map((s, i) => (
          <circle key={i} cx={`${s.x}%`} cy={`${s.y}%`} r={s.r} fill="#fff" opacity={0.85} className={s.twinkle ? "twinkle" : undefined} style={{ animationDelay: `${s.delay}s` }} />
        ))}
      </motion.svg>
      <motion.div style={{ y: sunY, opacity: sunset }} className="sun absolute top-[30%] left-[20%] size-24 rounded-full max-sm:left-[14%] max-sm:size-18" />
      <motion.div style={{ y: moonY, opacity: moonlight }} className="absolute top-[13%] right-[17%] size-24 max-sm:right-[14%] max-sm:size-18">
        <Moon />
      </motion.div>
      {BEHIND.map((c, i) => (
        <Cloud key={i} {...c} {...cloud} />
      ))}
      <canvas ref={canvas} className="absolute inset-0 size-full" />
      <div ref={plane} className="absolute top-0 left-0 size-0">
        <Plane night={night} />
      </div>
      {FRONT.map((c, i) => (
        <Cloud key={i} {...c} {...cloud} />
      ))}
    </motion.div>
  )
}

type CloudProps = (typeof BEHIND)[number] & { flight: MotionValue<number>; day: MotionValue<number>; night: MotionValue<number>; still: boolean }

/** A white cloud dyed twice, once for each sky, and faded from one to the other. */
function Cloud({ src, className, slide, dark, drift, flight, day, night, still }: CloudProps) {
  const x = useTransform(flight, [0, 1], [0, still ? 0 : slide])
  const thin = useTransform(night, (v) => v * dark)
  const style = { "--cloud": `url("${src}")` } as React.CSSProperties
  return (
    <motion.div style={{ x }} className="absolute inset-0">
      <div className={cn("absolute animate-cloud", className)} style={{ animationDuration: `${drift}s` }}>
        <motion.div style={{ ...style, opacity: day }} className="cloud-sunset absolute inset-0" />
        <motion.div style={{ ...style, opacity: thin }} className="cloud-night absolute inset-0" />
      </div>
    </motion.div>
  )
}

const Moon = () => (
  <svg viewBox="0 0 100 100" className="moon size-full overflow-visible">
    <defs>
      <radialGradient id="flight-moon" cx="38%" cy="34%" r="75%">
        <stop offset="0" stopColor="#fffdf3" />
        <stop offset=".6" stopColor="#f0ebdc" />
        <stop offset="1" stopColor="#b9b6cf" />
      </radialGradient>
    </defs>
    <circle cx="50" cy="50" r="50" fill="url(#flight-moon)" />
    <g fill="#a9a6bd" opacity=".34">
      <path d="M24 34c4-11 17-15 26-10 6 4 3 11-4 13-6 2-7 9-14 10-7 0-10-6-8-13z" />
      <path d="M58 26c7-4 18 2 21 11 2 8-5 12-12 9-7-2-16-15-9-20z" />
      <path d="M38 58c8-5 20-3 23 5 3 9-7 16-16 14-10-2-15-14-7-19z" />
      <circle cx="75" cy="62" r="6" />
      <circle cx="24" cy="60" r="4" />
      <circle cx="62" cy="84" r="4" />
    </g>
  </svg>
)

/** An airliner from the side, nose to the right, centred on its parent. */
function Plane({ night }: { night: MotionValue<number> }) {
  return (
    <svg viewBox="0 0 120 48" className="plane absolute top-[-1.35rem] left-[-3.25rem] w-26 max-w-none max-sm:top-[-.95rem] max-sm:left-[-2.25rem] max-sm:w-18">
      <defs>
        <linearGradient id="flight-body" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" />
          <stop offset=".55" stopColor="#f3f6fb" />
          <stop offset="1" stopColor="#a9bad3" />
        </linearGradient>
      </defs>
      {/* Far wing and tailplane */}
      <path d="M62 21 50 7h6l20 14z" fill="#a9b8cf" />
      {/* Fin */}
      <path d="M8 21 3 3h9l15 17z" fill="#0a84ff" />
      {/* Body */}
      <path d="M5 20c10-3 26-4 44-4h42c12 0 22 4 25 9 1 3-6 7-22 7H48C28 32 12 27 5 20z" fill="url(#flight-body)" />
      <path d="M101 18.300c5 1.2 9 3 11.5 5h-9.500c-2 0-3.3-2.7-2-5z" fill="#29405f" />
      <g fill="#4a6488">
        {Array.from({ length: 13 }, (_, i) => (
          <rect key={i} x={35 + i * 4.7} y="20.5" width="2.3" height="3" rx="1" />
        ))}
      </g>
      <motion.g style={{ opacity: night }} fill="#ffdf94">
        {Array.from({ length: 13 }, (_, i) => (
          <rect key={i} x={35 + i * 4.7} y="20.5" width="2.3" height="3" rx="1" />
        ))}
      </motion.g>
      {/* Tailplane, engine and near wing */}
      <path d="M9 22h13l-9 5H5z" fill="#c3cfe0" />
      <rect x="56" y="32" width="17" height="7.5" rx="3.7" fill="#dfe7f2" />
      <path d="M69.5 32.200a3.7 3.7 0 0 1 0 7.200c-1.5-2-1.5-5.2 0-7.200z" fill="#4a6488" />
      <path d="M54 27h23c2 0 2 2 .5 3L46 45h-7z" fill="#d3ddeb" />
      <path d="M54 27h23c2 0 2 2 .5 3l-1 .5H51.500z" fill="#eef3f9" />
      <motion.circle style={{ opacity: night }} cx="42" cy="44" r="1.8" fill="#ff5a5a" className="blink" />
    </svg>
  )
}
