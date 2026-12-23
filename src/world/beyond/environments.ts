import type { ZoneId } from '../layout'

/**
 * The world is bigger than it looks. Each environment changes how Mochi moves, how the
 * camera frames him, and how the light falls — so the same hamster feels tiny in a garden
 * and weightless in a pond.
 */

export type EnvironmentId =
  | 'garden'
  | 'meadow'
  | 'forest'
  | 'creek'
  | 'underwater'
  | 'underground'
  | 'cave'

export interface CameraProfile {
  /** Follow distance in world units. */
  distance: number
  /** Look-down angle in radians. */
  pitch: number
  /** Field of view in degrees. */
  fov: number
  /** How strongly the camera tracks Mochi's heading (1 = full follow, 0 = free orbit). */
  follow: number
}

export interface MovementProfile {
  /** Multiplier on the base walking speed. */
  speed: number
  /** How quickly velocity reaches its target (higher = snappier). */
  accel: number
  /** Turn responsiveness (higher = faster heading changes). */
  turn: number
  /** Whether movement is full 3D (underwater / caves). */
  threeD: boolean
  /** Vertical control authority when threeD. */
  vertical: number
  /** Extra water resistance per second. */
  drag: number
}

export interface LightingPreset {
  top: string
  mid: string
  low: string
  fog: string
  fogNear: number
  fogFar: number
  sun: string
  sunIntensity: number
  hemiSky: string
  hemiGround: string
  hemiIntensity: number
  /** Base ambient light, so darker places feel enclosed without losing the soft look. */
  ambient: number
}

export interface Environment {
  id: EnvironmentId
  name: string
  movement: MovementProfile
  camera: CameraProfile
  lighting: LightingPreset
}

/**
 * Movement profiles from the design: a garden is normal, a meadow is open and fast, the
 * forest is careful, the creek is normal, the pond becomes an entire ocean at 0.65x, and
 * currents and underground passages drift or restrict.
 */
export const ENVIRONMENTS: Record<EnvironmentId, Environment> = {
  garden: {
    id: 'garden',
    name: 'The Little Garden',
    movement: { speed: 1.0, accel: 11, turn: 11, threeD: false, vertical: 0, drag: 0 },
    camera: { distance: 10, pitch: 0.436, fov: 36, follow: 1 },
    lighting: {
      top: '#93CEF0', mid: '#BFE6F5', low: '#F6F3E6', fog: '#E6F3EE', fogNear: 95, fogFar: 360,
      sun: '#FFF0D0', sunIntensity: 1.85, hemiSky: '#EAF3FF', hemiGround: '#F6E2C4', hemiIntensity: 1.86, ambient: 1.0,
    },
  },
  meadow: {
    id: 'meadow',
    name: 'The Whispering Meadow',
    movement: { speed: 1.15, accel: 9, turn: 9, threeD: false, vertical: 0, drag: 0 },
    camera: { distance: 14, pitch: 0.4, fov: 42, follow: 0.9 },
    lighting: {
      top: '#9AD8F0', mid: '#D7F0E0', low: '#FFF3D6', fog: '#EAF6EE', fogNear: 110, fogFar: 420,
      sun: '#FFF4D6', sunIntensity: 2.05, hemiSky: '#EAF6FF', hemiGround: '#EAD9B0', hemiIntensity: 1.95, ambient: 1.05,
    },
  },
  forest: {
    id: 'forest',
    name: 'The Mushroom Forest',
    movement: { speed: 0.85, accel: 13, turn: 13, threeD: false, vertical: 0, drag: 0 },
    camera: { distance: 8, pitch: 0.5, fov: 34, follow: 0.7 },
    lighting: {
      top: '#7FB3A8', mid: '#A9C9A0', low: '#D8E0B8', fog: '#CFE0C8', fogNear: 60, fogFar: 240,
      sun: '#E8F0D0', sunIntensity: 1.4, hemiSky: '#CFE0D8', hemiGround: '#9C8E6E', hemiIntensity: 1.5, ambient: 0.85,
    },
  },
  creek: {
    id: 'creek',
    name: 'The Crystal Creek',
    movement: { speed: 1.0, accel: 11, turn: 11, threeD: false, vertical: 0, drag: 0 },
    camera: { distance: 10.5, pitch: 0.38, fov: 37, follow: 1 },
    lighting: {
      top: '#8FD0E6', mid: '#C7ECF0', low: '#EAF6F2', fog: '#DFF2F2', fogNear: 90, fogFar: 340,
      sun: '#EAF6FF', sunIntensity: 1.9, hemiSky: '#E6F6FF', hemiGround: '#CFE6E0', hemiIntensity: 1.8, ambient: 0.95,
    },
  },
  underwater: {
    id: 'underwater',
    name: 'The Hidden Blue',
    movement: { speed: 0.65, accel: 2.6, turn: 2.2, threeD: true, vertical: 1.5, drag: 0.5 },
    camera: { distance: 7, pitch: 0.2, fov: 55, follow: 1 },
    lighting: {
      top: '#0B3A52', mid: '#0E5A7A', low: '#0A2E40', fog: '#0C4A63', fogNear: 5, fogFar: 58,
      sun: '#9FDCFF', sunIntensity: 0.65, hemiSky: '#1E6E8C', hemiGround: '#06222E', hemiIntensity: 1.2, ambient: 0.6,
    },
  },
  underground: {
    id: 'underground',
    name: 'The Ancient Hollow',
    movement: { speed: 0.8, accel: 10, turn: 10, threeD: false, vertical: 0, drag: 0 },
    camera: { distance: 9, pitch: 0.45, fov: 36, follow: 0.85 },
    lighting: {
      top: '#2A2438', mid: '#3A3450', low: '#241F30', fog: '#2A2438', fogNear: 18, fogFar: 90,
      sun: '#C9B6E8', sunIntensity: 0.5, hemiSky: '#6A5A8C', hemiGround: '#2A2230', hemiIntensity: 0.9, ambient: 0.8,
    },
  },
  cave: {
    id: 'cave',
    name: 'The Blue Caves',
    movement: { speed: 0.7, accel: 8, turn: 8, threeD: true, vertical: 1.2, drag: 0.6 },
    camera: { distance: 6, pitch: 0.25, fov: 50, follow: 1 },
    lighting: {
      top: '#06222E', mid: '#0A3344', low: '#04161E', fog: '#062430', fogNear: 3, fogFar: 34,
      sun: '#7FE0FF', sunIntensity: 0.4, hemiSky: '#103A4A', hemiGround: '#03121A', hemiIntensity: 0.8, ambient: 0.7,
    },
  },
}

const ZONE_ENV: Partial<Record<ZoneId, EnvironmentId>> = {
  meadow: 'meadow',
  grove: 'forest',
  pond: 'creek',
  strawberry: 'garden',
}

/** Which movement profile the current garden zone maps to. */
export function environmentForZone(z: ZoneId | null): EnvironmentId {
  if (!z) return 'garden'
  return ZONE_ENV[z] ?? 'garden'
}

/** The headline feature: a meadow is open and fast, the mushroom grove is careful. */
export function speedMultiplierForZone(z: ZoneId | null): number {
  return ENVIRONMENTS[environmentForZone(z)].movement.speed
}

export function profileFor(id: EnvironmentId): MovementProfile {
  return ENVIRONMENTS[id].movement
}

export function lightingFor(id: EnvironmentId): LightingPreset {
  return ENVIRONMENTS[id].lighting
}

export function cameraFor(id: EnvironmentId): CameraProfile {
  return ENVIRONMENTS[id].camera
}
