/**
 * Water volume definitions and underwater terrain queries — pure math, no Three.js.
 *
 * Every swimmable body on the island and its surrounding biome discs declares:
 * - stable identity and surface height
 * - navigable region and deterministic underwater floor height
 * - representative valid entry/exit anchors
 * - underwater environment profile (fog, tint, seabed palette)
 * - creature population & discovery configuration (consumed in Phases 5c/5d)
 *
 * `footing(x, z)` in `layout.ts` remains the single source of truth for dry
 * walkable ground; `waterAt(x, z)` complements it for swimming and diving.
 */
import type { WaterProbe } from '../game/aquatic'
import {
  BIOMES,
  BIOME_WATER_Y,
  CREEK_LINE,
  POND_LEVEL,
  biomeGround,
  clamp,
  distToLine,
  mix,
  pondDist,
  rim,
  shoreline,
  smooth,
  terrain,
  type XZ,
} from './layout'
import { inOcean, oceanBiomeAt, oceanCeilingAt, oceanFloorAt, type OceanBiomeId } from './ocean'

export type WaterVolumeId = 'lagoon' | 'pond' | 'crystal-creek' | 'sea-edge' | 'hidden-blue'
export type AnyWaterId = WaterVolumeId | OceanBiomeId

export interface UnderwaterEnvironmentProfile {
  /** Underwater fog & depth tint hex. */
  fogColor: string
  fogNear: number
  fogFar: number
  /** Ambient underwater light colour tint. */
  tintHex: string
  /** Seabed clay tone pair [low, high] for vertex-coloured terrain. */
  bedTone: readonly [string, string]
}

export interface AquaticPopulationProfile {
  fishSpecies: 'lagoon' | 'creek' | 'pond' | 'deepwater' | null
  fishCount: { low: number; medium: number; high: number }
  hasTurtle?: boolean
  hasFrog?: boolean
  hasDucks?: boolean
}

export interface WaterVolume {
  id: WaterVolumeId
  name: string
  surfaceY: number
  /** Representative walkable land points adjacent to valid water entries. */
  entryPoints: readonly XZ[]
  /** Representative walkable land points suitable for shore climb-outs. */
  exitPoints: readonly XZ[]
  environment: UnderwaterEnvironmentProfile
  population: AquaticPopulationProfile
  discoveries: readonly string[]
  contains: (x: number, z: number) => boolean
  floorY: (x: number, z: number) => number
}

const { sin, cos, atan2, hypot, min } = Math

const creekDisc = BIOMES.find((b) => b.id === 'crystal-creek')!
const hiddenDisc = BIOMES.find((b) => b.id === 'hidden-blue')!

// Angle bounds for the two coastal water volumes along the SE beach, dock & southern cove.
export const SEA_EDGE_THETA_MIN = 0.16 // ~9° (east lighthouse shore & sandy beach)
export const SEA_EDGE_THETA_MAX = 0.75 // ~43° (joins Lagoon seamlessly)
export const LAGOON_THETA_MIN = SEA_EDGE_THETA_MAX
export const LAGOON_THETA_MAX = 1.65 // ~95° (south & west of dock cove)

/** Center of the deeper sheltered Lagoon basin (for the Sunken Rowboat). */
export const LAGOON_BASIN: XZ = [34.5, 48.5]

/**
 * Shared coastal seabed height field for both Sea Edge and Lagoon.
 * Blends seamlessly with `terrain(x, z)` at the sandy beach shoreline so there
 * is never a vertical seam or sudden drop when wading in from the beach.
 */
export function coastalFloor(x: number, z: number): number {
  const theta = atan2(z, x)
  const r = hypot(x, z)
  const R = rim(theta)
  const sh = shoreline(theta)
  // Smoothly leave the painted beach height behind as we move past the shoreline.
  const base = terrain(x, z)
  const outDist = r - sh
  const ripples = 0.12 * sin(x * 0.38 + 0.6) * cos(z * 0.34 - 0.5)
  // Smoothly divable sandy shelf (~-1.95 m) across Sea Edge, deepening into the Lagoon basin (~-3.25 m).
  const shelf = -1.95 + ripples
  const basinDist = hypot(x - LAGOON_BASIN[0], z - LAGOON_BASIN[1])
  const lagoonBowl = -1.35 * (1 - smooth(2.5, 13.5, basinDist)) * smooth(0.68, 0.84, theta)
  const outerRise = 0.35 * smooth(R + 12, R + 19, r)
  const deep = shelf + lagoonBowl + outerRise
  const t = smooth(0, 5.5, outDist)
  return mix(base, min(base, deep), t)
}

function inCoastalArc(x: number, z: number, minTheta: number, maxTheta: number, extraReach: number): boolean {
  const r = hypot(x, z)
  if (r < 40 || r > 76) return false
  const theta = atan2(z, x)
  if (theta < minTheta || theta > maxTheta) return false
  const sh = shoreline(theta)
  const R = rim(theta)
  if (r < sh - 0.4 || r > R + extraReach) return false
  return coastalFloor(x, z) < -0.08
}

export const WATER_VOLUMES: readonly WaterVolume[] = [
  {
    id: 'pond',
    name: 'Pond',
    surfaceY: POND_LEVEL,
    entryPoints: [
      [21.0, -9.0],
      [28.4, -3.5],
      [37.4, -8.2],
      [28.4, -14.6],
    ],
    exitPoints: [
      [21.0, -9.0],
      [28.4, -3.5],
      [37.4, -8.2],
      [28.4, -14.6],
    ],
    environment: {
      fogColor: '#4E9F96',
      fogNear: 2.5,
      fogFar: 22,
      tintHex: '#7CCAC0',
      bedTone: ['#8B785E', '#A89678'],
    },
    population: {
      fishSpecies: 'pond',
      fishCount: { low: 4, medium: 7, high: 11 },
      hasFrog: true,
      hasDucks: true,
    },
    discoveries: ['creature-koi', 'creature-frog', 'poi-frog-hole-nook'],
    contains: (x, z) => pondDist(x, z) < -0.15 && terrain(x, z) < POND_LEVEL - 0.12,
    floorY: (x, z) => terrain(x, z),
  },
  {
    id: 'crystal-creek',
    name: 'Crystal Creek',
    surfaceY: BIOME_WATER_Y,
    entryPoints: [
      [89.5, -28.0],
      [90.5, -28.2],
      [90.5, -21.4],
      [96.0, -21.0],
    ],
    exitPoints: [
      [89.5, -28.0],
      [90.5, -28.2],
      [90.5, -21.4],
      [96.0, -21.0],
    ],
    environment: {
      fogColor: '#74D1E6',
      fogNear: 4,
      fogFar: 30,
      tintHex: '#B6EEFA',
      bedTone: ['#C4B596', '#E4D8BC'],
    },
    population: {
      fishSpecies: 'creek',
      fishCount: { low: 4, medium: 8, high: 12 },
      hasDucks: true,
    },
    discoveries: ['creature-creek-minnow', 'poi-crystal-shallows'],
    contains: (x, z) => {
      const d = hypot(x - creekDisc.center[0], z - creekDisc.center[1])
      if (d >= creekDisc.radius * 0.9) return false
      if (distToLine(CREEK_LINE, x, z).d >= 2.2) return false
      return biomeGround(creekDisc, x, z) < BIOME_WATER_Y - 0.14
    },
    floorY: (x, z) => biomeGround(creekDisc, x, z),
  },
  {
    id: 'hidden-blue',
    name: 'Hidden Blue',
    surfaceY: BIOME_WATER_Y,
    entryPoints: [
      [72.1, 51.6],
      [72.5, 50.4],
      [79.3, 55.8],
    ],
    exitPoints: [
      [72.1, 51.6],
      [72.5, 50.4],
      [79.3, 55.8],
      [84.6, 60.0],
    ],
    environment: {
      fogColor: '#2A698A',
      fogNear: 3,
      fogFar: 26,
      tintHex: '#5FA6CC',
      bedTone: ['#5B7E8C', '#8AB0BC'],
    },
    population: {
      fishSpecies: 'deepwater',
      fishCount: { low: 4, medium: 8, high: 12 },
      hasDucks: true,
    },
    discoveries: ['creature-deepwater-fish', 'poi-hidden-passage'],
    contains: (x, z) => {
      const d = hypot(x - hiddenDisc.center[0], z - hiddenDisc.center[1])
      if (d >= hiddenDisc.radius * 0.87) return false
      return biomeGround(hiddenDisc, x, z) < BIOME_WATER_Y - 0.12
    },
    floorY: (x, z) => biomeGround(hiddenDisc, x, z),
  },
  {
    id: 'sea-edge',
    name: 'Sea Edge',
    surfaceY: 0,
    entryPoints: [
      [42.2, 22.0],
      [38.5, 27.5],
      [35.2, 31.0],
    ],
    exitPoints: [
      [42.2, 22.0],
      [38.5, 27.5],
      [35.2, 31.0],
    ],
    environment: {
      fogColor: '#6EE2F2',
      fogNear: 15,
      fogFar: 78,
      tintHex: '#AEF0FA',
      bedTone: ['#E2CCA0', '#F8ECCB'],
    },
    population: {
      fishSpecies: 'lagoon',
      fishCount: { low: 4, medium: 6, high: 8 },
      hasTurtle: true,
    },
    discoveries: ['creature-lagoon-fish', 'creature-sea-turtle'],
    contains: (x, z) => inCoastalArc(x, z, SEA_EDGE_THETA_MIN, SEA_EDGE_THETA_MAX, 14.5),
    floorY: coastalFloor,
  },
  {
    id: 'lagoon',
    name: 'Lagoon',
    surfaceY: 0,
    entryPoints: [
      [32.0, 33.5],
      [27.5, 36.8],
      [20.0, 38.0],
      [32.2, 44.8],
    ],
    exitPoints: [
      [32.0, 33.5],
      [27.5, 36.8],
      [20.0, 38.0],
    ],
    environment: {
      fogColor: '#5CD8EA',
      fogNear: 14,
      fogFar: 76,
      tintHex: '#96E8F5',
      bedTone: ['#DAC599', '#F5E7C4'],
    },
    population: {
      fishSpecies: 'lagoon',
      fishCount: { low: 5, medium: 9, high: 14 },
      hasTurtle: true,
    },
    discoveries: ['creature-lagoon-fish', 'creature-sea-turtle', 'poi-sunken-rowboat', 'poi-pearl-bed'],
    contains: (x, z) => inCoastalArc(x, z, LAGOON_THETA_MIN, LAGOON_THETA_MAX, 16.5),
    floorY: coastalFloor,
  },
]

export const waterVolumeById = Object.fromEntries(
  WATER_VOLUMES.map((v) => [v.id, v]),
) as Record<WaterVolumeId, WaterVolume>

const DRY: WaterProbe = {
  inVolume: false,
  volumeId: null,
  surfaceY: 0,
  floorY: 0,
  depth: 0,
}

/** Find the water volume containing `(x, z)`, or null if dry/outside designed water. */
export function waterVolumeAt(x: number, z: number): WaterVolume | null {
  for (const vol of WATER_VOLUMES) {
    if (vol.contains(x, z)) return vol
  }
  return null
}

/** Sample water surface, underwater floor, ceiling, and depth at `(x, z)`. */
export function waterAt(x: number, z: number): WaterProbe {
  const vol = waterVolumeAt(x, z)
  if (vol) {
    const floorY = vol.floorY(x, z)
    const depth = Math.max(0, vol.surfaceY - floorY)
    return {
      inVolume: true,
      volumeId: vol.id,
      surfaceY: vol.surfaceY,
      floorY,
      depth,
    }
  }
  const ocean = oceanBiomeAt(x, z)
  if (ocean) {
    const floorY = oceanFloorAt(x, z)
    return {
      inVolume: true,
      volumeId: ocean.id,
      surfaceY: 0,
      floorY,
      depth: Math.max(0, -floorY),
      ceilingY: oceanCeilingAt(x, z),
    }
  }
  return DRY
}

/**
 * Underwater floor elevation at `(x, z)` — matches the visual seabed/terrain
 * mesh so neither Mochi nor the underwater camera can ever clip underneath.
 */
export function waterFloorAt(x: number, z: number): number {
  const vol = waterVolumeAt(x, z)
  if (vol) return vol.floorY(x, z)
  if (inOcean(x, z)) return oceanFloorAt(x, z)
  if (z > 58 && hypot(x, z) > 54) return oceanFloorAt(x, z)
  // Fallback for points just outside a coastal boundary (e.g. camera orbit).
  const theta = atan2(z, x)
  if (theta >= SEA_EDGE_THETA_MIN - 0.15 && theta <= LAGOON_THETA_MAX + 0.15 && hypot(x, z) > 42) {
    return coastalFloor(x, z)
  }
  return terrain(x, z)
}

/**
 * Helper to generate polar rings for the coastal seabed mesh (Sea Edge + Lagoon),
 * kept here so tests and `ground.ts` agree on exact angular/radial coverage.
 */
export const COASTAL_BED_BOUNDS = {
  thetaMin: SEA_EDGE_THETA_MIN - 0.04,
  thetaMax: LAGOON_THETA_MAX + 0.08,
  extraReach: 22,
  innerInset: 1.2,
  sampleFloor: (theta: number, s: number) => {
    const sh = shoreline(theta) - 1.2
    const outer = rim(theta) + 22
    const r = mix(sh, outer, clamp(s))
    const x = cos(theta) * r
    const z = sin(theta) * r
    return { x, y: Math.min(coastalFloor(x, z), 0.15), z, r }
  },
} as const
