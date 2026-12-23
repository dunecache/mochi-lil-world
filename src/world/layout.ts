/**
 * The island as pure functions. Terrain mesh, painted ground, prop placement, the map and
 * Mochi's feet all read from here, so they can never disagree.
 *
 * 1 unit is about one Mochi. +X east, +Z south, sea level at y = 0.
 */
export type XZ = readonly [number, number]
export type XYZ = readonly [number, number, number]

const { sin, cos, hypot, atan2, abs, min, max, PI, exp } = Math
export const clamp = (v: number, a = 0, b = 1) => min(max(v, a), b)
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const wrap = (a: number) => atan2(sin(a), cos(a))

// ---------------------------------------------------------------------------
// Zones
// ---------------------------------------------------------------------------
export type ZoneId = 'garden' | 'cottage' | 'meadow' | 'strawberry' | 'grove' | 'pond' | 'beach' | 'stars'

export interface Zone {
  id: ZoneId
  name: string
  at: XZ
  /** Inside this radius Mochi has arrived. */
  radius: number
  /** Where Mochi stands when the visitor starts walking from here, and which way he faces. */
  spawn: XZ
  heading: number
  /** Postcard camera: direction and distance from the look-at point. */
  view: { look: XYZ; yaw: number; pitch: number; distance: number }
}

export const ZONES: Zone[] = [
  { id: 'garden', name: 'Welcome Garden', at: [0, 29], radius: 9, spawn: [0.7, 32.4], heading: PI, view: { look: [0, 5.4, 22], yaw: 0.05, pitch: 0.065, distance: 25 } },
  { id: 'cottage', name: 'Cottage Hill', at: [0, -3], radius: 9.5, spawn: [-0.3, 3.7], heading: PI, view: { look: [0, 11.8, -4], yaw: 0.36, pitch: 0.17, distance: 19 } },
  { id: 'meadow', name: 'Flower Meadow', at: [-28, 5], radius: 11, spawn: [-21.8, 5.6], heading: -PI / 2, view: { look: [-28, 5.6, 4], yaw: 0.95, pitch: 0.2, distance: 18 } },
  { id: 'strawberry', name: 'Strawberry Garden', at: [9, -29], radius: 10, spawn: [11.4, -24.7], heading: PI, view: { look: [10, 5.6, -30], yaw: 0.35, pitch: 0.36, distance: 18 } },
  { id: 'grove', name: 'Mushroom Grove', at: [-24, -26], radius: 9, spawn: [-22.5, -20.6], heading: -2.8, view: { look: [-24, 6, -25.5], yaw: 0.5, pitch: 0.17, distance: 18 } },
  { id: 'pond', name: 'Pond and Bridge', at: [28, -9], radius: 10, spawn: [27, -5.4], heading: PI, view: { look: [28, 3.8, -9], yaw: -0.62, pitch: 0.34, distance: 19 } },
  { id: 'beach', name: 'Beach and Lighthouse', at: [31, 24], radius: 13, spawn: [29.2, 24.8], heading: 2.3, view: { look: [34.6, 5.8, 20], yaw: -0.42, pitch: 0.1, distance: 27 } },
  { id: 'stars', name: 'Starry Island', at: [-37, -51], radius: 8, spawn: [-36.2, -46.2], heading: 3.4, view: { look: [-37.6, 17.6, -51], yaw: 0.55, pitch: 0.1, distance: 29 } },
]
export const zoneById = Object.fromEntries(ZONES.map((z) => [z.id, z])) as Record<ZoneId, Zone>
export const AERIAL = { look: [-2, 0, -2.5] as XYZ, yaw: 0.32, pitch: 0.56, distance: 151 }

// ---------------------------------------------------------------------------
// Coastline
// ---------------------------------------------------------------------------
const BEACH_ANGLE = atan2(27, 27)
/** 1 on the beach, 0 along the rocky coast. */
export const beachMask = (theta: number) => 1 - smooth(0.42, 0.8, abs(wrap(theta - BEACH_ANGLE)))

/** Radius of the island's edge in direction `theta` (= atan2(z, x)). */
export const rim = (theta: number) =>
  44 + 2.4 * sin(2 * theta + 0.6) + 1.7 * sin(3 * theta + 2.1) + sin(5 * theta + 0.7) + 0.45 * sin(9 * theta + 1.3) + 7.2 * beachMask(theta) ** 4

/** Radius where turf gives way to sand, per direction. */
export const sandLine = (theta: number) => rim(theta) + 3 - 20.5 * beachMask(theta) ** 1.6 + 0.6 * sin(theta * 23) + 0.4 * sin(theta * 41 + 1)
/** On the sand, or within `margin` of it. */
export const onSand = (x: number, z: number, margin = 0) => {
  const a = atan2(z, x)
  return beachMask(a) > 0.02 && hypot(x, z) > sandLine(a) - margin
}

/** Distance inland from the edge (negative = out at sea). Radial, which is close enough for such a round island. */
export const inland = (x: number, z: number) => rim(atan2(z, x)) - hypot(x, z)

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------
function spline(pts: XZ[], step = 0.5): XZ[] {
  const out: XZ[] = []
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[max(i - 1, 0)]
    const [p1, p2] = [pts[i], pts[i + 1]]
    const p3 = pts[min(i + 2, pts.length - 1)]
    const n = max(2, Math.ceil(hypot(p2[0] - p1[0], p2[1] - p1[1]) / step))
    for (let k = 0; k < n; k++) {
      const t = k / n
      const c = (j: 0 | 1) =>
        0.5 * (2 * p1[j] + (p2[j] - p0[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t * t + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * t * t * t)
      out.push([c(0), c(1)])
    }
  }
  out.push(pts[pts.length - 1])
  return out
}

export interface Path {
  points: XZ[]
  /** Half width. */
  half: number
}

/** The sandy main path: garden, cottage, meadow, strawberries, pond, beach. */
export const MAIN_PATH: Path = {
  half: 1.35,
  points: spline([
    [1.2, 37], [0.4, 31], [-3.6, 24.5], [-4.6, 18], [0.2, 12.6], [2.4, 7.6], [-1.6, 5.4], [-8, 6.2], [-14, 8], [-20.5, 5.4], [-27, 4.6],
    [-32, -1.5], [-31, -9.5], [-24, -14.8], [-15, -17], [-7, -21.5], [1, -25.2], [9, -25.4], [17, -24.6], [23.6, -20.6], [26.8, -15.4],
    [27, -9], [27, -2.6], [26.6, 4], [23.6, 11], [24.4, 18], [28, 23.4],
  ]),
}
export const SIDE_PATHS: Path[] = [
  { half: 0.85, points: spline([[-24, -14.8], [-22, -19.5], [-25, -25], [-29.6, -29.4], [-32.4, -31.8]]) }, // grove, then the secret way up
  { half: 0.85, points: spline([[24.4, 18], [16.4, 22.8], [8, 26.6], [-1.4, 27.6]]) }, // beach back to the garden
  { half: 0.8, points: spline([[31.6, 23.6], [36.4, 18.6], [39.6, 14.6]]) }, // up to the lighthouse
]
export const PATHS = [MAIN_PATH, ...SIDE_PATHS]

function distToLine(pts: readonly XZ[], x: number, z: number) {
  let best = Infinity
  let along = 0
  for (let i = 0; i < pts.length - 1; i++) {
    const [ax, az] = pts[i]
    // Points are half a unit apart, so far-away segments cannot be the closest.
    if (abs(ax - x) > best + 1.5 && best < Infinity) continue
    const dx = pts[i + 1][0] - ax
    const dz = pts[i + 1][1] - az
    const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))
    const d = hypot(x - ax - dx * t, z - az - dz * t)
    if (d < best) {
      best = d
      along = (i + t) / (pts.length - 1)
    }
  }
  return { d: best, t: along }
}
/** Distance to the nearest path edge (negative = on the path). */
export const pathEdge = (x: number, z: number) => min(...PATHS.map((p) => distToLine(p.points, x, z).d - p.half))

// ---------------------------------------------------------------------------
// Water inland
// ---------------------------------------------------------------------------
export const POND_LEVEL = 2.5
const POND: XZ = [28.4, -9]
/** Pond edge radius factor around its ellipse. */
export const pondEdge = (phi: number): XZ => {
  const k = 1 + 0.08 * sin(3 * phi + 1) + 0.05 * sin(2 * phi + 2.2)
  return [POND[0] + cos(phi) * 7.8 * k, POND[1] + sin(phi) * 5.2 * k]
}
/** Roughly signed distance to the pond's edge (negative = in the pond). */
export function pondDist(x: number, z: number) {
  const dx = (x - POND[0]) / 7.8
  const dz = (z - POND[1]) / 5.2
  const phi = atan2(dz, dx)
  return (hypot(dx, dz) - (1 + 0.08 * sin(3 * phi + 1) + 0.05 * sin(2 * phi + 2.2))) * 6
}
/** The stream leaves the pond and spills over the rocky edge. */
export const STREAM: XZ[] = spline([[34.6, -10.4], [37.4, -12.6], [40, -13], [42.6, -14.4], [45.6, -15.6]], 0.4)
export const streamDist = (x: number, z: number) => (x < 32 || abs(z + 13) > 6 ? 9 : distToLine(STREAM, x, z).d)

// ---------------------------------------------------------------------------
// Terrain
// ---------------------------------------------------------------------------
export const COTTAGE: XZ = [0, -5]
export const LIGHTHOUSE: XZ = [42, 11.6]
const from = (c: XZ, x: number, z: number) => hypot(x - c[0], z - c[1])

export function terrain(x: number, z: number): number {
  const theta = atan2(z, x)
  const e = rim(theta) - hypot(x, z)
  const beach = beachMask(theta)

  // Middle level: soft rolling ground.
  let h = 3.7 + 0.5 * sin(x * 0.13 + 1) * cos(z * 0.11 - 0.4) + 0.28 * sin(x * 0.23 - z * 0.19 + 2)
  h = mix(h, 3.1, 1 - smooth(6, 15, from([0, 29], x, z)))
  h = mix(h, 4 + 0.32 * sin(x * 0.5) * cos(z * 0.45), 1 - smooth(8, 16, from([-28, 5], x, z)))
  const grove = from([-24, -26], x, z)
  h = mix(h, 3.4, 1 - smooth(6, 12, grove)) + 1.25 * exp(-(((grove - 12) / 2.7) ** 2)) // sheltered by a low bank
  h = mix(h, 4.7, 1 - smooth(8, 14, from([8.6, -30.5], x, z)))
  h = mix(h, 3, 1 - smooth(9, 15, from(POND, x, z)))

  // Upper level: Cottage Hill.
  h = mix(h, 10.4, 1 - smooth(7.6, 24, from([0, -3.4], x, z)))

  // Water carved into the ground.
  h = mix(h, 1.1, 1 - smooth(-2, 0.8, pondDist(x, z)))
  h = mix(h, 1.8, 1 - smooth(0.4, 1.9, streamDist(x, z)))

  // Lower level: the beach slides under the sea, everywhere else ends in a soft rounded lip.
  h = mix(h, -1.5 + 4.8 * smooth(-6, 22, e), beach * (1 - smooth(20, 30, e)))
  h = mix(h, 2.9, 1 - smooth(3.2, 9, from(LIGHTHOUSE, x, z)))
  h -= (1 - beach) * 0.95 * (1 - clamp(e / 2.6)) ** 2
  return h
}

export function terrainNormal(x: number, z: number, d = 0.35): XYZ {
  const nx = terrain(x - d, z) - terrain(x + d, z)
  const nz = terrain(x, z - d) - terrain(x, z + d)
  const l = hypot(nx, 2 * d, nz)
  return [nx / l, (2 * d) / l, nz / l]
}

/** Where the sea meets the island, per direction. The water shader rings its foam around this. */
export function shoreline(theta: number) {
  const r = rim(theta)
  if (beachMask(theta) < 0.02) return r + 0.5
  for (let q = r; q > r - 22; q -= 0.2) if (terrain(cos(theta) * q, sin(theta) * q) > 0) return q
  return r
}

// ---------------------------------------------------------------------------
// Things to walk on that are not terrain
// ---------------------------------------------------------------------------
export const BRIDGE = { x: 27, z: -9, half: 7, width: 1.15 }
export const bridgeDeck = (z: number) => 3.02 + 1.35 * (1 - ((z - BRIDGE.z) / BRIDGE.half) ** 2)

export const DOCK = { from: [23.4, 30.2] as XZ, to: [32.2, 44.8] as XZ, width: 1.25, y: 0.95 }

export const STARS = { x: -37, z: -51, r: 8, y: 17 }
export const starsGround = (x: number, z: number) => STARS.y + 0.9 * (1 - (from([STARS.x, STARS.z], x, z) / STARS.r) ** 2)
export const starsRim = (phi: number) => STARS.r + 0.5 * sin(3 * phi + 0.4) + 0.35 * sin(5 * phi)

/** Cloud steps from behind the grove up to the starry island. */
export const STAIR = { points: spline([[-32.4, -31.8], [-38.5, -31.4], [-46, -33.6], [-51, -39.4], [-49.6, -46], [-43.2, -49.2]]), half: 1.5 }
export const stairY = (t: number) => mix(4.72, STARS.y + 0.4, smooth(0.02, 1.02, t))

export interface Footing {
  y: number
  ok: boolean
}
/** Height under Mochi's feet, and whether he may stand there. */
export function footing(x: number, z: number): Footing {
  if (from([STARS.x, STARS.z], x, z) < starsRim(atan2(z - STARS.z, x - STARS.x)) - 0.7) return { y: starsGround(x, z), ok: true }
  if (x < -30 && z < -28) {
    const s = distToLine(STAIR.points, x, z)
    if (s.d < STAIR.half - 0.35 && inland(x, z) < 1.9) return { y: stairY(s.t), ok: true }
  }
  if (abs(x - BRIDGE.x) < BRIDGE.width && abs(z - BRIDGE.z) < BRIDGE.half) return { y: max(bridgeDeck(z), terrain(x, z)), ok: true }
  const y = terrain(x, z)
  if (z > 30 && distToLine([DOCK.from, DOCK.to], x, z).d < DOCK.width - 0.3) return { y: max(y, DOCK.y), ok: true }
  const beach = beachMask(atan2(z, x))
  const edge = inland(x, z)
  // Never step past the cliff edge into open sea, even where the beach shelf stays above water.
  const onLand = edge > 0.65 && (beach > 0.5 ? y > -0.05 : edge > 1) && y > -0.05 && pondDist(x, z) > -0.35 && streamDist(x, z) > 0.75
  return { y, ok: onLand }
}

/** Everything a prop must keep clear of, as one signed distance (negative = occupied). */
export function clearance(x: number, z: number) {
  return min(
    pathEdge(x, z),
    pondDist(x, z),
    streamDist(x, z) - 1.4,
    from(COTTAGE, x, z) - 6.4,
    from(LIGHTHOUSE, x, z) - 2.6,
    distToLine([DOCK.from, DOCK.to], x, z).d - 2,
    inland(x, z) - 1.4,
  )
}
