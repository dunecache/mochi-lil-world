import { MathUtils } from 'three'
import type { MovementProfile } from './environments'

const { damp } = MathUtils

const turnToward = (from: number, to: number, max: number) => {
  let d = (to - from) % (Math.PI * 2)
  if (d > Math.PI) d -= Math.PI * 2
  if (d < -Math.PI) d += Math.PI * 2
  return from + Math.max(-max, Math.min(max, d))
}

// ---------------------------------------------------------------------------
// Land movement (environment-aware)
// ---------------------------------------------------------------------------
export interface LandState {
  x: number
  z: number
  vx: number
  vz: number
  heading: number
  grounded: boolean
}

export interface LandInput {
  ix: number
  iz: number
  dt: number
  /** Base walking speed (units/sec) before the environment multiplier. */
  baseSpeed: number
}

/**
 * Damped, acceleration-based land movement. The environment supplies `speed` (a multiplier)
 * and `accel` (how snappy), so a meadow feels open and a forest feels careful without
 * simply making Mochi faster everywhere.
 */
export function stepLand(s: LandState, input: LandInput, profile: MovementProfile): LandState {
  const len = Math.hypot(input.ix, input.iz)
  const target = input.baseSpeed * profile.speed * Math.min(len, 1)
  let tx = 0
  let tz = 0
  if (len > 1e-4) {
    tx = (input.ix / len) * target
    tz = (input.iz / len) * target
  }
  s.vx = damp(s.vx, tx, profile.accel, input.dt)
  s.vz = damp(s.vz, tz, profile.accel, input.dt)
  s.x += s.vx * input.dt
  s.z += s.vz * input.dt
  if (len > 1e-4) s.heading = turnToward(s.heading, Math.atan2(s.vx, s.vz), profile.turn * input.dt)
  return s
}

// ---------------------------------------------------------------------------
// Underwater movement (full 3D, buoyant, dreamy)
// ---------------------------------------------------------------------------
export interface UnderwaterState {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  heading: number
  pitch: number
}

export interface UnderwaterInput {
  ix: number
  iz: number
  /** -1 descend … +1 ascend. */
  iy: number
  dt: number
}

const BASE_UNDERWATER_SPEED = 2.2
const NEUTRAL_DEPTH = -8

export function createUnderwaterState(x: number, y: number, z: number, heading = Math.PI): UnderwaterState {
  return { x, y, z, vx: 0, vy: 0, vz: 0, heading, pitch: 0 }
}

/**
 * Soft, weightless 3D swimming. Velocity eases toward the input direction (never instant),
 * a gentle buoyancy restores a calm depth, and water resistance bleeds off momentum so the
 * hamster never feels like he is walking underwater.
 */
export function stepUnderwater(s: UnderwaterState, input: UnderwaterInput, profile: MovementProfile): UnderwaterState {
  const dt = input.dt
  const len = Math.hypot(input.ix, input.iz)
  const horiz = BASE_UNDERWATER_SPEED * profile.speed * Math.min(len, 1)
  let tx = 0
  let tz = 0
  if (len > 1e-4) {
    tx = (input.ix / len) * horiz
    tz = (input.iz / len) * horiz
  }
  s.vx = damp(s.vx, tx, profile.accel, dt)
  s.vz = damp(s.vz, tz, profile.accel, dt)
  // A gentle spring toward a calm depth (equilibrium exactly at NEUTRAL_DEPTH), plus the
  // ascend/descend input; water resistance bleeds off momentum so he never feels like he
  // is walking underwater.
  const spring = (NEUTRAL_DEPTH - s.y) * 0.35 + input.iy * (profile.vertical || 1.4)
  s.vy += spring * dt
  s.x += s.vx * dt
  s.y += s.vy * dt
  s.z += s.vz * dt
  const k = Math.exp(-(profile.drag || 0) * dt)
  s.vx *= k
  s.vz *= k
  s.vy *= Math.exp(-2.2 * dt)
  if (len > 1e-4) s.heading = turnToward(s.heading, Math.atan2(s.vx, s.vz), profile.turn * dt)
  const pitchTarget = Math.max(-1, Math.min(1, input.iy)) * 0.5
  s.pitch = damp(s.pitch, pitchTarget, 3, dt)
  return s
}

/** Keep Mochi within the pond-fed volume so surfacing always returns to the garden. */
export function clampUnderwater(
  s: UnderwaterState,
  cx: number,
  cz: number,
  radius: number,
  floor: number,
): UnderwaterState {
  const dx = s.x - cx
  const dz = s.z - cz
  const d = Math.hypot(dx, dz)
  if (d > radius) {
    s.x = cx + (dx / d) * radius
    s.z = cz + (dz / d) * radius
  }
  if (s.y < floor) s.y = floor
  if (s.y > 2.6) s.y = 2.6
  return s
}

/** Depth below the pond surface, for the HUD gauge. */
export function depthBelow(s: UnderwaterState, surfaceY = 2.5): number {
  return Math.max(0, surfaceY - s.y)
}
