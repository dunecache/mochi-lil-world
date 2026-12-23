import type { StarId } from '../game/stars'
import { STAR_BY_ID, STAR_DEFS } from '../game/stars'
import { BRIDGE, footing, POND_LEVEL, terrain, type XZ } from './layout'

export interface StarSpot {
  id: StarId
  at: XZ
  y: number
  radius: number
}

function spot(id: StarId, at: XZ, radius: number): StarSpot {
  return { id, at, y: footing(at[0], at[1]).y, radius }
}

/** The six places a keepsake moment can happen. All are on walkable ground. */
export const STAR_SPOTS: readonly StarSpot[] = [
  spot('garden', [1.6, 27.0], 2.6),
  spot('meadow', [-27.4, 6.2], 2.8),
  spot('grove', [-26.2, -25.4], 2.8),
  spot('pond', [BRIDGE.x, BRIDGE.z], 2.8),
  spot('beach', [32.6, 29.4], 2.8),
  spot('stars', [-37.6, -48.8], 2.8),
]

if (STAR_SPOTS.length !== STAR_DEFS.length) throw new Error('star spots out of sync')

export const STAR_SPOT_BY_ID = Object.fromEntries(
  STAR_SPOTS.map((s) => [s.id, s]),
) as Record<StarId, StarSpot>

/** Rings for each skipped stone land on open pond water beside the bridge. */
export const SKIP_TARGETS: readonly XZ[] = [
  [29.6, -9.2],
  [30.8, -10.1],
  [31.6, -8.8],
]

export const SKIP_WATER_Y = POND_LEVEL + 0.035

/** A sandcastle rises beside the patting spot, clear of Mochi's feet. */
export const SANDCASTLE_AT: XZ = [33.5, 30.2]

export const STAR_HOVER = 1.3

export function starSpotY(id: StarId) {
  return STAR_SPOT_BY_ID[id].y
}

export function nearestUncollectedSpot(
  x: number,
  z: number,
  stars: readonly string[],
): StarSpot | null {
  let best: StarSpot | null = null
  let bestD = Infinity
  for (const s of STAR_SPOTS) {
    if (stars.includes(s.id)) continue
    const d = Math.hypot(x - s.at[0], z - s.at[1])
    if (d < bestD) {
      best = s
      bestD = d
    }
  }
  return best
}

export function spotForDeed(
  x: number,
  z: number,
  y: number,
  stars: readonly string[],
): StarSpot | null {
  for (const s of STAR_SPOTS) {
    if (stars.includes(s.id)) continue
    if (Math.abs(y - s.y) > 3.5) continue
    if (Math.hypot(x - s.at[0], z - s.at[1]) <= s.radius) return s
  }
  return null
}

/** Shallow puddles on the paths that splash under Mochi's feet. */
export const PUDDLES: readonly { x: number; z: number; r: number; y: number; ry: number }[] = (
  [
    [0.9, 30.4, 1.05],
    [-4.2, 18.4, 0.95],
    [-13.7, 7.9, 1.1],
    [8.6, -25.6, 0.95],
    [24.2, 17.2, 1.05],
  ] as const
).map(([x, z, r], i) => ({ x, z, r, y: terrain(x, z) + 0.035, ry: i * 0.7 }))

/** Short hints painted on small signposts beside each place. */
export const STAR_SIGNS: { id: StarId; at: XZ; ry: number; w: number; h: number; y: number }[] = [
  { id: 'garden', at: [5.0, 28.3], ry: -0.5, w: 1.85, h: 0.55, y: 1.1 },
  { id: 'meadow', at: [-25.0, 8.7], ry: 0.8, w: 1.75, h: 0.55, y: 1.1 },
  { id: 'grove', at: [-22.9, -26.5], ry: -1.2, w: 1.9, h: 0.55, y: 1.1 },
  { id: 'pond', at: [24.7, -2.9], ry: 0.9, w: 1.65, h: 0.55, y: 1.1 },
  { id: 'beach', at: [35.0, 30.6], ry: -1.4, w: 1.65, h: 0.55, y: 1.1 },
  { id: 'stars', at: [-32.2, -28.4], ry: 0.6, w: 1.9, h: 0.55, y: 1.1 },
]

export const starSignText = (id: StarId) => STAR_BY_ID[id].signHint
