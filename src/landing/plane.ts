/** A small airliner in 3D, so it turns as it flies around the globe instead of being squashed. */

export type Vec = [number, number, number]
type Rgb = [number, number, number]
/** Where the plane is and which way it points, on screen: x right, y up, z towards the viewer. The globe's radius is 1. */
export type Pose = { at: Vec; ahead: Vec; right: Vec; up: Vec }

/** Its length, with the globe's radius as 1. */
const LENGTH = 0.62
const SUN: Vec = [-0.42, 0.7, 0.58]

const WHITE: [Rgb, Rgb] = [[142, 168, 204], [255, 255, 255]]
/** Never quite white, or the wings vanish against the page when the sun is full on them. */
const SILVER: [Rgb, Rgb] = [[128, 156, 196], [214, 227, 243]]
const BLUE: [Rgb, Rgb] = [[0, 72, 168], [46, 156, 255]]
const GLASS: [Rgb, Rgb] = [[24, 44, 78], [58, 92, 140]]
const ENGINE: [Rgb, Rgb] = [[96, 122, 160], [214, 226, 242]]

/** Points are ahead, right and up from the middle. `flat` ones are seen from both sides. */
type Face = { points: Vec[]; colours: [Rgb, Rgb]; flat?: boolean }

const SIDES = 12

/** A tube along the plane, from rings of: ahead, radius, up. */
function tube(rings: Vec[], right: number, colours: (ring: number, side: number) => [Rgb, Rgb]): Face[] {
  const at = ([ahead, radius, up]: Vec, side: number): Vec => {
    const a = (side / SIDES) * Math.PI * 2
    return [ahead, right + Math.sin(a) * radius, up + Math.cos(a) * radius]
  }
  return rings.slice(1).flatMap((ring, i) =>
    Array.from({ length: SIDES }, (_, side) => ({
      points: [at(rings[i], side), at(rings[i], side + 1), at(ring, side + 1), at(ring, side)],
      colours: colours(i, side),
    })),
  )
}

const mirrored = (points: Vec[]) => points.map(([a, r, u]): Vec => [a, -r, u]).reverse()
const both = (points: Vec[], colours: [Rgb, Rgb]): Face[] => [
  { points, colours, flat: true },
  { points: mirrored(points), colours, flat: true },
]

const WING: Vec[] = [[0.13, 0.04, -0.02], [-0.075, 0.4, 0.012], [-0.155, 0.4, 0.012], [-0.09, 0.04, -0.02]]
const TIP: Vec[] = [[-0.075, 0.4, 0.012], [-0.11, 0.47, 0.03], [-0.165, 0.47, 0.03], [-0.155, 0.4, 0.012]]
const TAIL: Vec[] = [[-0.35, 0.015, 0.02], [-0.45, 0.18, 0.03], [-0.5, 0.18, 0.03], [-0.46, 0.015, 0.02]]
const FIN: Vec[] = [[-0.29, 0, 0.045], [-0.44, 0, 0.21], [-0.51, 0, 0.21], [-0.47, 0, 0.03]]
const NOSE_TO_TAIL: Vec[] = [[0.5, 0.002, -0.012], [0.48, 0.024, -0.008], [0.435, 0.044, -0.003], [0.36, 0.056, 0], [-0.18, 0.056, 0], [-0.34, 0.038, 0.014], [-0.5, 0.006, 0.034]]
const POD: Vec[] = [[0.13, 0.026, -0.045], [0.08, 0.034, -0.045], [-0.02, 0.022, -0.04]]

const FACES: Face[] = [
  // The windscreen is the top of the third ring, just behind the nose.
  ...tube(NOSE_TO_TAIL, 0, (ring, side) => (ring === 2 && (side < 3 || side > SIDES - 4) ? GLASS : WHITE)),
  ...tube(POD, 0.17, () => ENGINE),
  ...tube(POD, -0.17, () => ENGINE),
  ...both(WING, SILVER),
  ...both(TIP, BLUE),
  ...both(TAIL, BLUE),
  { points: FIN, colours: BLUE, flat: true },
]

const place = ({ at, ahead, right, up }: Pose, [a, r, u]: Vec): Vec =>
  [0, 1, 2].map((i) => at[i] + (ahead[i] * a + right[i] * r + up[i] * u) * LENGTH) as Vec

/** `c` is the middle of the globe on the canvas and `r` its radius there. */
export function drawPlane(ctx: CanvasRenderingContext2D, c: number, r: number, pose: Pose) {
  // Nearer is a little bigger.
  const near = 1 + pose.at[2] * 0.12
  const [x, y] = pose.at
  const seen = FACES.flatMap(({ points, colours, flat }) => {
    const p = points.map((v) => place(pose, v))
    const [a, b] = [0, 1].map((i) => p[i + 2].map((v, k) => v - p[i][k]))
    const normal = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]
    const size = Math.hypot(...normal) || 1
    // Tubes only show the sides that face the viewer; flat parts show either.
    const facing = flat && normal[2] < 0 ? -1 : 1
    if (normal[2] * facing <= 0) return []
    const light = Math.max(0, (normal[0] * SUN[0] + normal[1] * SUN[1] + normal[2] * SUN[2]) * (facing / size))
    const colour = `rgb(${colours[0].map((v, i) => Math.round(v + (colours[1][i] - v) * Math.min(1, 0.25 + light * 0.85))).join(" ")})`
    return [{ p, colour, z: p.reduce((sum, v) => sum + v[2], 0) / p.length }]
  }).sort((a, b) => a.z - b.z)

  ctx.lineJoin = "round"
  // Closes the hairline gaps between neighbours.
  ctx.lineWidth = 0.6
  for (const { p, colour } of seen) {
    ctx.beginPath()
    for (const v of p) ctx.lineTo(c + (x + (v[0] - x) * near) * r, c - (y + (v[1] - y) * near) * r)
    ctx.closePath()
    ctx.fillStyle = ctx.strokeStyle = colour
    ctx.fill()
    ctx.stroke()
  }
}

/** All from above, going round the same way, so overlaps don't cancel out. */
const OUTLINE: Vec[][] = [
  WING, mirrored(WING), TIP, mirrored(TIP), TAIL, mirrored(TAIL),
  [[0.5, 0, 0], [0.42, 0.045, 0], [-0.2, 0.05, 0], [-0.5, 0, 0], [-0.2, -0.05, 0], [0.42, -0.045, 0]],
]

/** The plane's shadow on the ground below it, away from the sun. */
export function drawShadow(ctx: CanvasRenderingContext2D, c: number, r: number, pose: Pose) {
  if (pose.at[2] <= 0) return
  ctx.beginPath()
  for (const part of OUTLINE) {
    const p = part.map((v) => {
      const [x, y, z] = place(pose, v).map((n, i) => n - SUN[i] * 0.3)
      const far = Math.hypot(x, y, z)
      return [x / far, y / far, z]
    })
    if (p.some((v) => v[2] < 0)) continue
    p.forEach((v, i) => ctx[i ? "lineTo" : "moveTo"](c + v[0] * r, c - v[1] * r))
    ctx.closePath()
  }
  ctx.fillStyle = "rgb(3 34 84 / 0.24)"
  ctx.fill()
}
