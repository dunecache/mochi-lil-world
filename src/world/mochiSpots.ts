import { ZONES, type ZoneId } from './layout'

export type SleepPose = 'curl' | 'side' | 'loaf'

export interface SleepSpot {
  x: number
  z: number
  heading: number
  pose: SleepPose
}

export const SLEEP_SPOTS: SleepSpot[] = [
  { x: 0.7, z: 32.4, heading: 2.9, pose: 'curl' },
  { x: 0.4, z: 31, heading: 0.5, pose: 'side' },
  { x: -1.7, z: 27.7, heading: 1.9, pose: 'loaf' },
]

export function pickSleepSpot(rand: () => number = Math.random): SleepSpot {
  const i = Math.min(
    SLEEP_SPOTS.length - 1,
    Math.max(0, Math.floor(rand() * SLEEP_SPOTS.length)),
  )
  return SLEEP_SPOTS[i]
}

export const SIT_SPOTS: { x: number; z: number; radius: number }[] = [
  { x: 6.4, z: 25, radius: 1.9 },
  { x: -4.7, z: 0.2, radius: 1.9 },
  { x: 33.6, z: -2.4, radius: 1.9 },
  { x: 30.9, z: 42.2, radius: 1.7 },
]

export function nearSitSpot(x: number, z: number): boolean {
  return SIT_SPOTS.some((s) => Math.hypot(x - s.x, z - s.z) <= s.radius)
}

export const SNIFF_ZONES: ZoneId[] = ['garden', 'meadow', 'strawberry', 'grove']

export const BUTTERFLY_ZONES: ZoneId[] = [
  'garden',
  'meadow',
  'cottage',
  'strawberry',
  'pond',
  'stars',
]

export interface WonderHint {
  zone: ZoneId
  dx: number
  dz: number
  yaw: number
  distance: number
}

export function nearestWonder(
  x: number,
  z: number,
  found: readonly ZoneId[],
): WonderHint | null {
  let best: WonderHint | null = null
  for (const zone of ZONES) {
    if (found.includes(zone.id)) continue
    const dx = zone.at[0] - x
    const dz = zone.at[1] - z
    const distance = Math.hypot(dx, dz)
    if (!best || distance < best.distance) {
      best = {
        zone: zone.id,
        dx,
        dz,
        yaw: Math.atan2(dx, dz),
        distance,
      }
    }
  }
  return best
}
