/**
 * Deep ocean geography, five streamed underwater biomes, and deterministic
 * bathymetry/ceiling fields — pure TypeScript, zero Three.js.
 *
 * The ocean connects seamlessly to the island's southern Lagoon & Sea Edge
 * corridor (z > 52, clearing Hidden Blue at [82, 58]) and unfolds southward
 * through five vertically and ecologically distinct underwater biomes:
 *
 *   1. Sunlit Coral Reef    (-2.8..-9.5 m)   at [26, 84]
 *   2. Whispering Kelp Forest (-5.0..-15.5 m) at [-24, 114]
 *   3. The Blue Canyon      (-7.5..-24.5 m)  at [48, 138]
 *   4. Luminous Caverns     (-13..-25.5 m, vaulted roof -9..-12 m) at [-18, 166]
 *   5. The Forgotten Depths (-18..-32.0 m)   at [26, 204]
 */
import { BIOMES, clamp, mix, shoreline, smooth, type XZ } from './layout'
import { nextStreamState, type StreamRadii, type StreamState } from './regions'

export type OceanBiomeId =
  | 'sunlit-reef'
  | 'kelp-forest'
  | 'blue-canyon'
  | 'luminous-caverns'
  | 'forgotten-depths'

export interface OceanLandmarkSpec {
  id: string
  biomeId: OceanBiomeId
  name: string
  at: XZ
  /** Approximate discovery radius in horizontal world units. */
  radius: number
  /** Maximum Y elevation where this underwater landmark can be discovered. */
  maxY: number
}

export interface OceanBiomeDef {
  id: OceanBiomeId
  name: string
  center: XZ
  /** Primary sculpted biome basin radius in metres. */
  radius: number
  /** Representative [shallowest, deepest] depth metres below sea level (y = 0). */
  depthRange: readonly [number, number]
  fogColor: string
  tintHex: string
  bedTone: readonly [string, string]
  /** Extra bioluminescence accent (0..1) for caverns and abyssal gardens. */
  biolumBonus: number
  neighbours: readonly OceanBiomeId[]
}

export const OCEAN_BIOMES: readonly OceanBiomeDef[] = [
  {
    id: 'sunlit-reef',
    name: 'Sunlit Coral Reef',
    center: [26, 84],
    radius: 34,
    depthRange: [2.8, 9.5],
    fogColor: '#3AA6BA',
    tintHex: '#7EDBEF',
    bedTone: ['#C4AD7E', '#E8D9B0'],
    biolumBonus: 0.08,
    neighbours: ['kelp-forest', 'blue-canyon'],
  },
  {
    id: 'kelp-forest',
    name: 'Whispering Kelp Forest',
    center: [-24, 114],
    radius: 36,
    depthRange: [5.0, 15.5],
    fogColor: '#257D7A',
    tintHex: '#63B8AF',
    bedTone: ['#477464', '#79A590'],
    biolumBonus: 0.2,
    neighbours: ['sunlit-reef', 'luminous-caverns'],
  },
  {
    id: 'blue-canyon',
    name: 'The Blue Canyon',
    center: [48, 138],
    radius: 38,
    depthRange: [7.5, 24.5],
    fogColor: '#175485',
    tintHex: '#4E94C9',
    bedTone: ['#305575', '#5C85A8'],
    biolumBonus: 0.35,
    neighbours: ['sunlit-reef', 'luminous-caverns', 'forgotten-depths'],
  },
  {
    id: 'luminous-caverns',
    name: 'Luminous Caverns',
    center: [-18, 166],
    radius: 35,
    depthRange: [13.0, 25.5],
    fogColor: '#153C66',
    tintHex: '#569ED6',
    bedTone: ['#2B3E66', '#506794'],
    biolumBonus: 0.78,
    neighbours: ['kelp-forest', 'blue-canyon', 'forgotten-depths'],
  },
  {
    id: 'forgotten-depths',
    name: 'The Forgotten Depths',
    center: [26, 204],
    radius: 40,
    depthRange: [18.0, 32.0],
    fogColor: '#0E284A',
    tintHex: '#3D78AD',
    bedTone: ['#1F3454', '#3E5E80'],
    biolumBonus: 0.95,
    neighbours: ['blue-canyon', 'luminous-caverns'],
  },
] as const

export const oceanBiomeById = Object.fromEntries(
  OCEAN_BIOMES.map((b) => [b.id, b]),
) as Record<OceanBiomeId, OceanBiomeDef>

/**
 * Authoritative underwater landmarks across the five ocean biomes.
 * Consumed by both 3D chunk builders and Phase 5f discovery/journal probes.
 */
export const OCEAN_LANDMARKS: readonly OceanLandmarkSpec[] = [
  {
    id: 'poi-coral-gardens',
    biomeId: 'sunlit-reef',
    name: 'Sunlit Coral Gardens',
    at: [26, 84],
    radius: 7.5,
    maxY: -1.8,
  },
  {
    id: 'poi-giant-shells',
    biomeId: 'sunlit-reef',
    name: 'Giant Pearl Shells',
    at: [14, 77],
    radius: 6.5,
    maxY: -1.6,
  },
  {
    id: 'poi-sunken-timber',
    biomeId: 'kelp-forest',
    name: 'Sunken Kelp Boat',
    at: [-24, 114],
    radius: 7.5,
    maxY: -4.0,
  },
  {
    id: 'poi-kelp-cathedral',
    biomeId: 'kelp-forest',
    name: 'Kelp Cathedral Ring',
    at: [-34, 102],
    radius: 7.0,
    maxY: -3.5,
  },
  {
    id: 'poi-canyon-bridge',
    biomeId: 'blue-canyon',
    name: 'Blue Canyon Arch Bridge',
    at: [48, 134],
    radius: 8.5,
    maxY: -6.5,
  },
  {
    id: 'poi-canyon-rift',
    biomeId: 'blue-canyon',
    name: 'Deep Canyon Rift',
    at: [49, 146],
    radius: 8.0,
    maxY: -14.0,
  },
  {
    id: 'poi-luminous-grotto',
    biomeId: 'luminous-caverns',
    name: 'Luminous Crystal Grotto',
    at: [-18, 166],
    radius: 8.5,
    maxY: -9.5,
  },
  {
    id: 'poi-cavern-tunnel',
    biomeId: 'luminous-caverns',
    name: 'Singing Cavern Tunnel',
    at: [-4, 158],
    radius: 7.5,
    maxY: -8.5,
  },
  {
    id: 'poi-ancient-sanctuary',
    biomeId: 'forgotten-depths',
    name: 'Sunken Observatory',
    at: [26, 204],
    radius: 9.5,
    maxY: -16.0,
  },
  {
    id: 'poi-secret-abyss-garden',
    biomeId: 'forgotten-depths',
    name: 'Secret Abyssal Garden',
    at: [11, 198],
    radius: 7.5,
    maxY: -15.5,
  },
] as const

/** Streaming hysteresis radii measured from camera to biome edge (`dist - radius`). */
export const OCEAN_STREAM_RADII: StreamRadii = { load: 50, unload: 80 }

const { sin, cos, atan2, hypot, max } = Math
const hiddenBlue = BIOMES.find((b) => b.id === 'hidden-blue')!

/** Connecting corridors ensuring smooth swimming from the entire Beach, Sea Edge, and Lagoon into every ocean biome. */
const OCEAN_CORRIDORS: readonly [XZ, XZ, number][] = [
  [[49, 28], [44, 52], 14], // Beach / Sea Edge -> open south channel (clears Hidden Blue at [82, 58])
  [[44, 48], [32, 74], 18], // Sea Edge -> Sunlit Reef
  [[32, 56], [26, 84], 22], // Lagoon -> Sunlit Reef
  [[18, 48], [26, 84], 20], // Western Dock cove -> Sunlit Reef
  [[2, 52], [-24, 114], 20], // Southern cove -> Whispering Kelp Forest
  [[26, 84], [-24, 114], 22], // Sunlit Reef -> Kelp Forest
  [[26, 84], [48, 138], 22], // Sunlit Reef -> Blue Canyon
  [[-24, 114], [48, 138], 22], // Kelp Forest <-> Blue Canyon central basin
  [[-24, 114], [-18, 166], 22], // Kelp Forest -> Luminous Caverns
  [[48, 138], [-18, 166], 20], // Blue Canyon -> Luminous Caverns
  [[48, 138], [26, 204], 24], // Blue Canyon -> Forgotten Depths
  [[-18, 166], [26, 204], 22], // Luminous Caverns -> Forgotten Depths
]

function distToSegment(px: number, pz: number, a: XZ, b: XZ): number {
  const vx = b[0] - a[0]
  const vz = b[1] - a[1]
  const len2 = vx * vx + vz * vz
  if (len2 < 1e-6) return hypot(px - a[0], pz - a[1])
  const t = clamp(((px - a[0]) * vx + (pz - a[1]) * vz) / len2)
  return hypot(px - (a[0] + vx * t), pz - (a[1] + vz * t))
}

/** True when `(x, z)` lies within the navigable five-biome ocean expanse. */
export function inOcean(x: number, z: number): boolean {
  // Fast outer bounding box rejection.
  if (z < 22 || z > 252 || x < -68 || x > 96) return false
  const r = hypot(x, z)
  const theta = atan2(z, x)
  // Stay cleanly seaward of the island shoreline.
  if (r < shoreline(theta) + 0.6) return false
  // Keep well clear of the Hidden Blue biome disc ([82, 58], radius 14 + halo).
  if (hypot(x - hiddenBlue.center[0], z - hiddenBlue.center[1]) < hiddenBlue.radius + 7.5) return false

  for (const b of OCEAN_BIOMES) {
    if (hypot(x - b.center[0], z - b.center[1]) <= b.radius) return true
  }
  for (const [a, b, w] of OCEAN_CORRIDORS) {
    if (distToSegment(x, z, a, b) <= w) return true
  }
  return false
}

/** Returns the dominant ocean biome at `(x, z)`, or null if outside ocean water. */
export function oceanBiomeAt(x: number, z: number): OceanBiomeDef | null {
  if (!inOcean(x, z)) return null
  let best: OceanBiomeDef = OCEAN_BIOMES[0]
  let bestScore = Infinity
  for (const b of OCEAN_BIOMES) {
    const score = hypot(x - b.center[0], z - b.center[1]) / b.radius
    if (score < bestScore) {
      bestScore = score
      best = b
    }
  }
  return best
}

/**
 * Continuous, deterministic underwater bathymetry across all five ocean biomes.
 *
 * Smoothly matches the Lagoon shelf (~-2.4..-3.2 m) near z = 54..64 and sculpts
 * distinct vertical terrain per biome: terraced reef shelves, rolling kelp hills,
 * a dramatic stepped canyon trench (-24.5 m), vaulted cavern grottoes (-25 m),
 * and a tranquil deep sunken sanctuary (-31.5 m).
 */
export function oceanFloorAt(x: number, z: number): number {
  const r = hypot(x, z)
  const gentleWaves = 0.42 * sin(x * 0.085 + 0.7) * cos(z * 0.075 - 0.4) + 0.22 * sin((x + z) * 0.16)

  // Baseline coastal-to-abyssal slope as you swim south away from the island.
  const slopeT = smooth(54, 210, z)
  let floor = mix(-2.8, -23.0, slopeT) + gentleWaves

  // 1. Sunlit Coral Reef: stepped sunny coral shelves & sandy valley (-3.4..-9.2 m).
  const reef = oceanBiomeById['sunlit-reef']
  const dReef = hypot(x - reef.center[0], z - reef.center[1])
  if (dReef < reef.radius + 14) {
    const w = 1 - smooth(reef.radius * 0.55, reef.radius + 12, dReef)
    const terrace = Math.sin(dReef * 0.26) * 0.95 + 0.45 * cos(x * 0.14 - z * 0.12)
    const target = -5.8 - 2.6 * (1 - smooth(4, 24, dReef)) + terrace
    floor = mix(floor, target, w * 0.85)
  }

  // 2. Whispering Kelp Forest: undulating emerald ridges & sheltered gullies (-6.0..-15.2 m).
  const kelp = oceanBiomeById['kelp-forest']
  const dKelp = hypot(x - kelp.center[0], z - kelp.center[1])
  if (dKelp < kelp.radius + 14) {
    const w = 1 - smooth(kelp.radius * 0.5, kelp.radius + 12, dKelp)
    const hills = 2.1 * sin(x * 0.11 + 1.2) * cos(z * 0.1 + 0.5) + 0.85 * sin(z * 0.21)
    const target = -10.8 - 2.4 * (1 - smooth(5, 28, dKelp)) + hills
    floor = mix(floor, target, w * 0.9)
  }

  // 3. The Blue Canyon: terraced high canyon walls plunging into a dramatic central rift (-24.5 m).
  const canyon = oceanBiomeById['blue-canyon']
  const dCanyon = hypot(x - canyon.center[0], z - canyon.center[1])
  if (dCanyon < canyon.radius + 14) {
    const w = 1 - smooth(canyon.radius * 0.55, canyon.radius + 12, dCanyon)
    // Meandering north-south rift axis through the canyon center.
    const riftAxisX = canyon.center[0] + sin((z - canyon.center[1]) * 0.09) * 5.2
    const riftDist = Math.abs(x - riftAxisX)
    const riftDrop = -14.2 * (1 - smooth(4.5, 16.5, riftDist)) * (1 - smooth(18, 34, Math.abs(z - canyon.center[1])))
    const shelfSteps = Math.floor(clamp((riftDist - 8) / 5.5, 0, 2)) * 1.45
    const target = -10.4 + shelfSteps + riftDrop + 0.45 * sin(z * 0.18)
    floor = mix(floor, target, w * 0.94)
  }

  // 4. Luminous Caverns: deep vaulted grotto floor (-16..-25 m) with amphitheater center.
  const cav = oceanBiomeById['luminous-caverns']
  const dCav = hypot(x - cav.center[0], z - cav.center[1])
  if (dCav < cav.radius + 14) {
    const w = 1 - smooth(cav.radius * 0.5, cav.radius + 12, dCav)
    const bowl = -7.2 * (1 - smooth(3, 24, dCav))
    const target = -17.2 + bowl + 0.65 * sin(x * 0.17) * cos(z * 0.17)
    floor = mix(floor, target, w * 0.92)
  }

  // 5. The Forgotten Depths: broad stepped sanctuary amphitheater descending to -31.5 m.
  const depths = oceanBiomeById['forgotten-depths']
  const dDepths = hypot(x - depths.center[0], z - depths.center[1])
  if (dDepths < depths.radius + 16) {
    const w = 1 - smooth(depths.radius * 0.55, depths.radius + 14, dDepths)
    const ringTier = smooth(10, 15, dDepths) * 2.8 + smooth(21, 27, dDepths) * 3.4
    const target = -31.2 + ringTier + 0.35 * sin(x * 0.12) * cos(z * 0.12)
    floor = mix(floor, target, w * 0.95)
  }

  // Smooth shoreline blend where Lagoon hands off to Sunlit Reef (r ~ 50..66) so there is zero vertical seam.
  const lagoonBlend = 1 - smooth(52, 66, r)
  if (lagoonBlend > 0) {
    floor = mix(floor, max(floor, -3.25), lagoonBlend)
  }

  return clamp(floor, -33.5, -1.35)
}

/**
 * Overhead rock vault ceiling inside Luminous Caverns, returning `undefined`
 * everywhere in open water. Wide arched northern & eastern entry portals keep
 * navigation inviting and ensure at least 9 m of vertical headroom inside.
 */
export function oceanCeilingAt(x: number, z: number): number | undefined {
  const cav = oceanBiomeById['luminous-caverns']
  const dx = x - cav.center[0]
  const dz = z - cav.center[1]
  const d = hypot(dx, dz)
  if (d > 21) return undefined

  // Carve wide open entrance corridors to the north (toward Kelp Forest) and east (toward Blue Canyon).
  const northPortal = dz < -6 && Math.abs(dx) < 8.5
  const eastPortal = dx > 7 && Math.abs(dz + 3) < 8.5
  if (northPortal || eastPortal) return undefined

  // Smooth vaulted dome: highest at the cathedral center (-8.8 m), curving lower near the rim (-12.5 m).
  const vaultT = smooth(3, 20, d)
  const domeY = mix(-8.8, -12.4, vaultT) + 0.45 * sin(x * 0.22) * cos(z * 0.22)
  const floorY = oceanFloorAt(x, z)
  // Always guarantee generous vertical clearance (>= 8.2 m) above the cavern floor.
  return max(domeY, floorY + 8.2)
}

/** Compute next streaming state for one ocean biome from camera position `(cx, cz)`. */
export function nextOceanBiomeState(
  prev: StreamState,
  biome: OceanBiomeDef,
  cx: number,
  cz: number,
  radii: StreamRadii = OCEAN_STREAM_RADII,
): StreamState {
  const edgeDist = max(0, hypot(cx - biome.center[0], cz - biome.center[1]) - biome.radius)
  return nextStreamState(prev, edgeDist, radii)
}

/** Pure helper returning which ocean biomes should be loaded from `(cx, cz)`. */
export function oceanBiomesToLoad(
  cx: number,
  cz: number,
  radii: StreamRadii = OCEAN_STREAM_RADII,
): OceanBiomeDef[] {
  return OCEAN_BIOMES.filter((b) => nextOceanBiomeState('far', b, cx, cz, radii) === 'loaded')
}
