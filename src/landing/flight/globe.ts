import land from "./land.json"

const RAD = Math.PI / 180
type Rgb = [number, number, number]

/** A place as a point on a ball of radius 1. */
const point = (lon: number, lat: number) => {
  const c = Math.cos(lat * RAD)
  return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)]
}

const LAND = land.map((ring) => {
  const out = new Float32Array((ring.length / 2) * 3)
  for (let i = 0; i < ring.length / 2; i++) out.set(point(ring[i * 2], ring[i * 2 + 1]), i * 3)
  return out
})

/** Longitude, latitude and size of the lights that come on at night. */
const CITIES = [
  [-0.1, 51.5, 3], [2.3, 48.9, 3], [-3.7, 40.4, 2.4], [-9.1, 38.7, 1.8], [2.2, 41.4, 1.8], [4.9, 52.4, 2], [13.4, 52.5, 2.2], [12.5, 41.9, 2.2], [9.2, 45.5, 2],
  [16.4, 48.2, 1.8], [21, 52.2, 1.8], [18, 59.3, 1.8], [10.7, 59.9, 1.5], [24.9, 60.2, 1.5], [30.3, 59.9, 2], [37.6, 55.8, 3], [30.5, 50.5, 2], [26.1, 44.4, 1.7],
  [23.7, 38, 2], [29, 41, 3], [32.9, 39.9, 1.8], [31.2, 30, 3], [3, 36.8, 1.7], [-7.6, 33.6, 1.8], [44.4, 33.3, 2], [51.4, 35.7, 2.6], [46.7, 24.7, 2], [55.3, 25.2, 2.4],
  [60.6, 56.8, 1.6], [69.2, 41.3, 1.7], [82.9, 55, 1.6], [67, 24.9, 2.5], [74.3, 31.5, 2.2], [77.2, 28.6, 3.2], [72.9, 19.1, 3], [77.6, 13, 2.4], [80.3, 13.1, 2],
  [88.4, 22.6, 2.6], [90.4, 23.8, 2.6], [96.2, 16.8, 1.6], [100.5, 13.8, 2.6], [105.8, 21, 2], [106.7, 10.8, 2.3], [101.7, 3.1, 2], [103.8, 1.4, 2.4], [106.8, -6.2, 2.8],
  [114.2, 22.3, 3], [113.3, 23.1, 2.6], [121.5, 31.2, 3.2], [114.3, 30.6, 2.2], [104.1, 30.7, 2.3], [106.6, 29.6, 2.2], [108.9, 34.3, 2], [116.4, 39.9, 3], [117.2, 39.1, 2],
  [123.4, 41.8, 1.9], [126.6, 45.8, 1.7], [121.6, 25, 2.3], [121, 14.6, 2.6], [127, 37.6, 3], [129.1, 35.2, 2], [130.4, 33.6, 2], [135.5, 34.7, 2.8], [136.9, 35.2, 2.3],
  [139.7, 35.7, 3.4], [140.9, 38.3, 1.7], [141.4, 43.1, 2], [151.2, -33.9, 2.2], [104.3, 52.3, 1.4], [131.9, 43.1, 1.5],
].map(([lon, lat, size]) => ({ at: point(lon, lat), size }))

const mix = (a: Rgb, b: Rgb, t: number, alpha = 1) =>
  `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(" ")} / ${alpha})`

/** Where the globe sits in a scene of this size, and the arc the plane follows over it. */
export function layout(w: number, h: number) {
  const r = Math.max(w * 0.34, h * 0.47)
  const cy = h * (w < 640 ? 0.5 : 0.44) + r
  const orbit = r + (w < 640 ? 38 : 54)
  // The arc begins and ends just inside the scene.
  const inset = w < 640 ? 34 : 70
  const end = Math.min(Math.asin(Math.min(0.95, (w / 2 - inset) / orbit)), Math.acos(Math.max(0, Math.min(1, (cy - h + 60) / orbit))))
  return { r, cx: w / 2, cy, orbit, end }
}

export type Layout = ReturnType<typeof layout>

type Turn = (x: number, y: number, z: number) => number[]

/** Turns the ball so this place, in radians, faces the viewer: x is then right, y up and z towards them. */
export function facing(lon: number, lat: number): Turn {
  const [sl, cl, sa, ca] = [Math.sin(lon), Math.cos(lon), Math.sin(lat), Math.cos(lat)]
  return (x: number, y: number, z: number) => {
    const back = x * sl + z * cl
    return [x * cl - z * sl, y * ca - back * sa, y * sa + back * ca]
  }
}

/** Makes all the land in view the current path, closed along the globe's edge. */
export function traceLand(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, turn: Turn) {
  ctx.beginPath()
  for (const ring of LAND) {
    const points: number[][] = []
    for (let i = 0; i < ring.length; i += 3) points.push(turn(ring[i], ring[i + 1], ring[i + 2]))
    // Start where the coast comes into view, so each visible stretch is drawn whole.
    const n = points.length
    const start = points.findIndex((p, i) => p[2] > 0 && points[(i + n - 1) % n][2] <= 0)
    if (start < 0 && points[0][2] <= 0) continue
    let begun = false
    let left: number | null = null
    const line = (x: number, y: number) => {
      ctx[begun ? "lineTo" : "moveTo"](cx + x * r, cy - y * r)
      begun = true
    }
    /** Where the coast crosses the horizon between two points, as an angle around the globe's edge. */
    const crossing = (p: number[], q: number[]) => {
      const t = p[2] / (p[2] - q[2])
      return Math.atan2(-(p[1] + (q[1] - p[1]) * t), p[0] + (q[0] - p[0]) * t)
    }
    /** Follows the edge the short way round, to where the coast comes back. */
    const along = (from: number, to: number) => {
      const by = Math.atan2(Math.sin(to - from), Math.cos(to - from))
      ctx.arc(cx, cy, r, from, from + by, by < 0)
      begun = true
    }
    let first: number | null = null
    for (let i = 0; i < n; i++) {
      const p = points[(Math.max(start, 0) + i) % n]
      const before = points[(Math.max(start, 0) + i + n - 1) % n]
      if (p[2] > 0) {
        if (before[2] <= 0) {
          const enter = crossing(before, p)
          if (left === null) {
            first = enter
            line(Math.cos(enter), -Math.sin(enter))
          } else along(left, enter)
        }
        line(p[0], p[1])
      } else if (before[2] > 0) {
        left = crossing(before, p)
        line(Math.cos(left), -Math.sin(left))
      }
    }
    if (left !== null && first !== null) along(left, first)
    ctx.closePath()
  }
}

/** Draws the globe and the plane's trail. `angle` is the plane's, from straight up; `night` runs 0 to 1. */
export function drawGlobe(ctx: CanvasRenderingContext2D, { r, cx, cy, orbit, end }: Layout, flight: number, night: number, angle: number) {
  const { width, height } = ctx.canvas
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, width, height)
  ctx.restore()

  // Air, glowing around the edge.
  const air = ctx.createRadialGradient(cx, cy, r * 0.97, cx, cy, r * 1.17)
  air.addColorStop(0, mix([255, 226, 178], [138, 160, 255], night, 0.75 - night * 0.2))
  air.addColorStop(0.3, mix([255, 176, 130], [104, 110, 230], night, 0.28))
  air.addColorStop(1, mix([255, 150, 120], [90, 80, 200], night, 0))
  ctx.fillStyle = air
  ctx.beginPath()
  ctx.arc(cx, cy, r * 1.17, 0, 7)
  ctx.fill()

  ctx.save()
  ctx.beginPath()
  ctx.arc(cx, cy, r, 0, 7)
  ctx.clip()
  const sea = ctx.createLinearGradient(0, cy - r, 0, cy)
  sea.addColorStop(0, mix([112, 150, 196], [40, 50, 118], night))
  sea.addColorStop(1, mix([52, 84, 146], [13, 17, 52], night))
  ctx.fillStyle = sea
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2)

  // From Europe to Japan: the ground turns under the plane.
  const lon = (8 + 122 * flight) * RAD
  const lat = -2 * RAD
  const turn = facing(lon, lat)
  traceLand(ctx, cx, cy, r, turn)
  const ground = ctx.createLinearGradient(0, cy - r, 0, cy)
  ground.addColorStop(0, mix([255, 214, 160], [84, 92, 172], night))
  ground.addColorStop(1, mix([214, 142, 112], [34, 38, 92], night))
  ctx.fillStyle = ground
  ctx.fill()

  if (night > 0) {
    ctx.globalCompositeOperation = "lighter"
    for (const { at, size } of CITIES) {
      const [x, y, z] = turn(at[0], at[1], at[2])
      if (z < 0.04) continue
      const s = (size * Math.max(r, 380)) / 420
      const light = ctx.createRadialGradient(cx + x * r, cy - y * r, 0, cx + x * r, cy - y * r, s * 3)
      const a = night * Math.min(1, z * 4)
      light.addColorStop(0, `rgb(255 236 190 / ${a})`)
      light.addColorStop(0.25, `rgb(255 196 110 / ${a * 0.6})`)
      light.addColorStop(1, "rgb(255 160 70 / 0)")
      ctx.fillStyle = light
      ctx.fillRect(cx + x * r - s * 3, cy - y * r - s * 3, s * 6, s * 6)
    }
    ctx.globalCompositeOperation = "source-over"
  }

  // Light from the sun on the left, then from the moon on the right.
  const side = (from: number, colour: string, clear: string) => {
    const g = ctx.createRadialGradient(cx + from * r * 0.62, cy - r * 0.8, 0, cx + from * r * 0.62, cy - r * 0.8, r * 0.95)
    g.addColorStop(0, colour)
    g.addColorStop(1, clear)
    ctx.fillStyle = g
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  side(-1, `rgb(255 190 110 / ${0.5 * (1 - night)})`, "rgb(255 150 90 / 0)")
  side(1, `rgb(170 185 255 / ${0.24 * night})`, "rgb(150 160 255 / 0)")
  // A bright rim where the air is seen edge on.
  const rim = ctx.createRadialGradient(cx, cy, r * 0.93, cx, cy, r)
  rim.addColorStop(0, mix([255, 220, 170], [150, 170, 255], night, 0))
  rim.addColorStop(1, mix([255, 232, 196], [168, 184, 255], night, 0.6))
  ctx.fillStyle = rim
  ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
  ctx.restore()

  // The trail, thinning out behind.
  const length = Math.min(angle + end, 0.62)
  const STEPS = 40
  for (let i = 0; i < STEPS && length > 0.001; i++) {
    const to = angle - 0.02 - (i / STEPS) * length
    ctx.beginPath()
    ctx.arc(cx, cy, orbit, to - length / STEPS - Math.PI / 2, to - Math.PI / 2)
    ctx.strokeStyle = mix([255, 250, 240], [205, 214, 255], night, (1 - i / STEPS) ** 1.6 * (0.8 - night * 0.3))
    ctx.lineWidth = 2 + (i / STEPS) * 4
    ctx.stroke()
  }
}
