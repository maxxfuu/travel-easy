import { useEffect, useRef } from "react"
import { useReducedMotion } from "motion/react"
import { facing, traceLand } from "./flight/globe"
import { drawPlane, drawShadow, type Pose, type Vec } from "./plane"

/** How far the drawing reaches past its box on each side, as a part of the box. */
const BLEED = 0.14
/** Seconds for the plane to fly around, and for the globe to turn once. */
const LAP = 14
const DAY = 70
/** How far out the plane flies, with the globe's radius as 1. */
const ORBIT = 1.27
/** The orbit is seen from a little above, and climbs to the right. */
const ABOVE = 0.36
const CLIMB = 0.24
/** Where everything stands with reduced motion. */
const STILL = 0.2

/** The trail: how far apart the clouds are, and how far behind the plane the last one is gone. In radians. */
const GAP = 0.19
const TRAIL = 2.3
/** The newest cloud appears just behind the tail. */
const CLEAR = 0.32

/** From the orbit's own plane to the screen: x right, y up, z towards the viewer. */
const tilt = ([x, y, z]: Vec): Vec => {
  const up = y * Math.cos(ABOVE) - z * Math.sin(ABOVE)
  return [
    x * Math.cos(CLIMB) - up * Math.sin(CLIMB),
    x * Math.sin(CLIMB) + up * Math.cos(CLIMB),
    y * Math.sin(ABOVE) + z * Math.cos(ABOVE),
  ]
}

/** Where on the orbit. 0 is in front, and it goes to the right from there. */
const around = (angle: number, height = 0): Vec => tilt([Math.sin(angle) * ORBIT, height, Math.cos(angle) * ORBIT])

function pose(angle: number): Pose {
  const [s, c] = [Math.sin(angle), Math.cos(angle)]
  // Up is away from the ground, leaning a little so its side shows too.
  const [out, lean] = [0.8, 0.6]
  return {
    at: around(angle),
    ahead: tilt([c, 0, -s]),
    up: tilt([s * out, lean, c * out]),
    right: tilt([-s * lean, out, -c * lean]),
  }
}

/** Little clouds, each a few circles: x, y and radius. */
const PUFFS = [
  [[-0.5, 0.12, 0.36], [0, -0.14, 0.5], [0.5, 0.1, 0.38], [0.05, 0.2, 0.42]],
  [[-0.45, 0.02, 0.42], [0.15, -0.1, 0.44], [0.56, 0.16, 0.3], [0, 0.2, 0.4]],
  [[-0.56, 0.16, 0.3], [-0.12, -0.06, 0.46], [0.42, 0.04, 0.42], [0.1, 0.22, 0.38]],
]

/** Drawn once, as a gradient per cloud per frame is slow. The blue underneath keeps them visible on a white page. */
const paintPuffs = () =>
  PUFFS.map((circles) => {
    const canvas = document.createElement("canvas")
    canvas.width = canvas.height = 128
    const ctx = canvas.getContext("2d")!
    ctx.translate(64, 64)
    ctx.scale(60, 60)
    const shade = ctx.createLinearGradient(0, -0.6, 0, 0.62)
    shade.addColorStop(0.2, "#fff")
    shade.addColorStop(0.62, "#e4f1fd")
    shade.addColorStop(1, "#a9cdee")
    ctx.fillStyle = shade
    ctx.beginPath()
    for (const [x, y, r] of circles) {
      ctx.moveTo(x + r, y)
      ctx.arc(x, y, r, 0, 7)
    }
    ctx.fill()
    return canvas
  })

function draw(ctx: CanvasRenderingContext2D, puffs: HTMLCanvasElement[], size: number, time: number) {
  const c = size / 2
  const r = (size / (1 + BLEED * 2)) * 0.385
  const angle = (time / LAP) * Math.PI * 2 + STILL
  ctx.clearRect(0, 0, size, size)

  const plane = pose(angle)
  const things = [{ z: plane.at[2], paint: () => drawPlane(ctx, c, r, plane) }]
  // Each cloud stays where the plane left it, puffs up, and shrinks away.
  const newest = Math.floor((angle - CLEAR) / GAP)
  for (let i = newest; angle - i * GAP < TRAIL; i--) {
    const age = (angle - i * GAP - CLEAR) / (TRAIL - CLEAR)
    const nth = ((i % 7) + 7) % 7
    const [x, y, z] = around(i * GAP, ((nth % 3) - 1) * 0.02)
    const s = r * (0.1 + 0.035 * (nth % 2)) * (1 - (1 - Math.min(1, age * 6)) ** 3) * (1.15 - age * 0.6) * (1 + z * 0.16)
    things.push({
      z,
      paint: () => {
        ctx.globalAlpha = 1 - age ** 2.5
        ctx.drawImage(puffs[nth % 3], c + x * r - s, c - y * r - s, s * 2, s * 2)
        ctx.globalAlpha = 1
      },
    })
  }
  things.sort((a, b) => a.z - b.z)

  for (const t of things) if (t.z < 0) t.paint()
  drawEarth(ctx, c, r, time, plane)
  for (const t of things) if (t.z >= 0) t.paint()
}

function drawEarth(ctx: CanvasRenderingContext2D, c: number, r: number, time: number, plane: Pose) {
  const air = ctx.createRadialGradient(c, c, r * 0.98, c, c, r * 1.1)
  air.addColorStop(0, "rgb(90 190 255 / 0.4)")
  air.addColorStop(1, "rgb(90 190 255 / 0)")
  ctx.fillStyle = air
  ctx.beginPath()
  ctx.arc(c, c, r * 1.1, 0, 7)
  ctx.fill()

  /** Lit from the top left. */
  const lit = (...stops: [number, string][]) => {
    const g = ctx.createRadialGradient(c - r * 0.4, c - r * 0.5, 0, c - r * 0.4, c - r * 0.5, r * 1.65)
    for (const [at, colour] of stops) g.addColorStop(at, colour)
    return g
  }
  ctx.save()
  ctx.beginPath()
  ctx.arc(c, c, r, 0, 7)
  ctx.fillStyle = lit([0, "#7fd2ff"], [0.45, "#2b9df4"], [1, "#0a5fc4"])
  ctx.fill()
  ctx.clip()

  // It turns to the east, as the real one does. Starts with Europe and Africa in front.
  traceLand(ctx, c, c, r, facing(0.35 - (time / DAY) * Math.PI * 2, 0.3))
  ctx.fillStyle = lit([0, "#a5e58a"], [0.45, "#4fbf68"], [1, "#1d7f4d"])
  ctx.fill()
  ctx.strokeStyle = "rgb(255 255 255 / 0.28)"
  ctx.lineWidth = r * 0.008
  ctx.stroke()

  drawShadow(ctx, c, r, plane)
  ctx.fillStyle = lit([0, "rgb(255 255 255 / 0.3)"], [0.4, "rgb(255 255 255 / 0)"], [0.7, "rgb(4 40 100 / 0)"], [1, "rgb(4 40 100 / 0.34)"])
  ctx.fillRect(c - r, c - r, r * 2, r * 2)
  ctx.restore()
}

/** A plane flying around the globe, with small clouds behind it. Only for show, and only moves while on screen. */
export default function Globe() {
  const ref = useRef<HTMLCanvasElement>(null)
  const still = useReducedMotion()

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext("2d")!
    const puffs = paintPuffs()
    let size = 0
    let time = 0
    let last = 0
    let frame = 0
    const paint = () => size && draw(ctx, puffs, size, time)
    const tick = (now: number) => {
      // Don't leap ahead after a pause.
      time += Math.min(now - last, 50) / 1000
      last = now
      paint()
      frame = requestAnimationFrame(tick)
    }
    const resize = new ResizeObserver(() => {
      size = canvas.offsetWidth
      const dpr = Math.min(devicePixelRatio, 2)
      canvas.width = canvas.height = Math.round(size * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      paint()
    })
    resize.observe(canvas)
    const seen = new IntersectionObserver(([e]) => {
      cancelAnimationFrame(frame)
      if (!e.isIntersecting || still) return
      last = performance.now()
      frame = requestAnimationFrame(tick)
    })
    seen.observe(canvas)
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      seen.disconnect()
    }
  }, [still])

  return (
    <div aria-hidden className="pointer-events-none relative size-full">
      <canvas ref={ref} className="absolute max-w-none" style={{ inset: `${-BLEED * 100}%`, width: `${100 + BLEED * 200}%`, height: `${100 + BLEED * 200}%` }} />
    </div>
  )
}
