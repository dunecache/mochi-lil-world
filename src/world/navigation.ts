/**
 * Ocean navigation, island orientation bearing, and safe Return to Island logic.
 * Pure TypeScript so every threshold, arrival spot, and bearing calculation is
 * deterministically verified.
 */
import { isInWater, type AquaticState } from '../game/aquatic'
import { footing, type XZ } from './layout'
import { inOcean } from './ocean'

export interface IslandReturnArrival {
  x: number
  y: number
  z: number
  heading: number
}

/** Safe, dry Beach cove arrival coordinates facing inland toward the island. */
export const ISLAND_RETURN_ANCHOR: XZ = [30.5, 34.5]
export const ISLAND_RETURN_HEADING = -2.35

/** Reference landmark on the island (between Beach & Lighthouse) for ocean orientation. */
export const ISLAND_BEACON: XZ = [24, 18]

/** Radial distance from island origin beyond which contextual Return to Island is offered while swimming. */
export const OCEAN_RETURN_THRESHOLD_R = 54

/** Resolve the validated dry arrival pose on the island shore. */
export function resolveIslandReturnArrival(): IslandReturnArrival {
  const [ax, az] = ISLAND_RETURN_ANCHOR
  const f = footing(ax, az)
  if (f.ok) {
    return { x: ax, y: f.y, z: az, heading: ISLAND_RETURN_HEADING }
  }
  // Defensive fallback to guaranteed central garden clearing if shoreline ever changes.
  const fallback = footing(0, 29)
  return { x: 0, y: fallback.y, z: 29, heading: Math.PI }
}

/**
 * Contextual visibility predicate for Return to Island:
 * shown whenever Mochi is swimming out in the ocean or far off the coastal shore,
 * never cluttering inland pond/creek wading.
 */
export function shouldOfferIslandReturn(x: number, z: number, aquatic: AquaticState): boolean {
  if (!isInWater(aquatic)) return false
  if (inOcean(x, z)) return true
  return Math.hypot(x, z) > OCEAN_RETURN_THRESHOLD_R
}

export interface IslandBearing {
  /** Horizontal distance in metres from `(x, z)` to the island shoreline beacon. */
  distanceMeters: number
  /** World-space azimuth (radians, +X = sin, +Z = cos) pointing toward the island. */
  worldAngle: number
  /** Angle in degrees relative to camera forward direction (0° = straight ahead). */
  screenDegrees: number
}

/**
 * Compute distance and screen-relative compass bearing from `(x, z)` back toward
 * the island so the player always has a clear orientation reference.
 */
export function islandBearingFrom(x: number, z: number, cameraYaw: number): IslandBearing {
  const dx = ISLAND_BEACON[0] - x
  const dz = ISLAND_BEACON[1] - z
  const distanceMeters = Math.max(0, Math.round(Math.hypot(dx, dz)))
  const worldAngle = Math.atan2(dx, dz)
  // Camera looks from (look + sin(yaw), cos(yaw)) toward look, so camera forward is yaw + PI.
  const camForward = cameraYaw + Math.PI
  const rel = Math.atan2(Math.sin(camForward - worldAngle), Math.cos(camForward - worldAngle))
  return {
    distanceMeters,
    worldAngle,
    screenDegrees: (rel * 180) / Math.PI,
  }
}
