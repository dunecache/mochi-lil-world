/**
 * Pure aquatic movement state machine and physics step.
 *
 * Renderer-free so every transition, boundary, dive/surface arc, and shore exit
 * can be verified deterministically across frame rates.
 */

export type AquaticState =
  | 'Grounded'
  | 'EnteringWater'
  | 'SurfaceSwimming'
  | 'Diving'
  | 'UnderwaterSwimming'
  | 'Surfacing'
  | 'ExitingWater'

export const SWIM_SURFACE_SPEED = 2.4
export const SWIM_UNDERWATER_SPEED = 2.15
export const SWIM_SURFACE_DAMP = 4.5
export const SWIM_UNDERWATER_DAMP = 3.4
export const SWIM_TURN_SURFACE = 6.5
export const SWIM_TURN_UNDERWATER = 5.0
export const SURFACE_FLOAT_OFFSET = 0.22
export const UNDERWATER_FLOOR_CLEARANCE = 0.14
export const UNDERWATER_SURFACE_MARGIN = 0.52
export const MIN_SWIM_DEPTH = 0.16
export const MIN_DIVE_DEPTH = 0.55
export const MIN_UNDERWATER_DEPTH = 0.42
export const MAX_ENTRY_DROP = 1.45
export const MAX_EXIT_CLIMB = 0.98
export const EXIT_GRACE_SECONDS = 0.35

export interface WaterProbe {
  inVolume: boolean
  volumeId: string | null
  surfaceY: number
  floorY: number
  /** `surfaceY - floorY` when in volume, else 0. */
  depth: number
}

export interface LandProbe {
  ok: boolean
  y: number
}

export interface AquaticWorldProbes {
  waterAt: (x: number, z: number) => WaterProbe
  landAt: (x: number, z: number) => LandProbe
  /** Push (x, z) out of solid obstacles (trees, rocks, piers). Defaults to identity. */
  collide?: (x: number, z: number) => readonly [number, number]
}

export interface AquaticMotion {
  state: AquaticState
  volumeId: string | null
  surfaceY: number
  floorY: number
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  heading: number
  /** Seconds spent in the current state. */
  stateTime: number
  /** Seconds spent continuously in water (prevents immediate bounce-out on entry). */
  waterTime: number
  /** Continuous phase for paddling, bobbing, and idle drift. */
  phase: number
  /** Accumulated swim stroke distance for paw/tail animation. */
  swimStride: number
  /** Cooldown accumulator for periodic wake ripples and bubble trails. */
  wakeTimer: number
  bubbleTimer: number
  /** Endpoint interpolation data for EnteringWater / ExitingWater transitions. */
  transFromX: number
  transFromY: number
  transFromZ: number
  transToX: number
  transToY: number
  transToZ: number
  transDuration: number
}

export type AquaticEventKind =
  | 'enter-splash'
  | 'surface-splash'
  | 'exit-splash'
  | 'wake-ripple'
  | 'bubble'

export interface AquaticEvent {
  kind: AquaticEventKind
  x: number
  y: number
  z: number
  power: number
}

export interface AquaticStepInput {
  dt: number
  /** Desired world-space horizontal velocity direction (magnitude 0..1). */
  moveX: number
  moveZ: number
  /** Speed multiplier (e.g. touch pace). Defaults to 1. */
  pace?: number
  /** Camera pitch in radians (used gently for 3D underwater steering). */
  cameraPitch?: number
  /** True while the player requests diving (desktop Space held or mobile Dive active). */
  dive: boolean
  /** True while movement is permitted (walk mode, not carried, not feeding). */
  canMove: boolean
}

export interface AquaticStepResult {
  events: AquaticEvent[]
  prevState: AquaticState
  state: AquaticState
}

const { sin, cos, atan2, hypot, max, min, PI, exp } = Math

const clamp = (v: number, a: number, b: number) => min(max(v, a), b)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (t: number) => {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}
const dampVal = (current: number, target: number, lambda: number, dt: number) =>
  mix(current, target, 1 - exp(-lambda * dt))
const shortestTurn = (from: number, to: number) => atan2(sin(to - from), cos(to - from))

export function createAquaticMotion(x = 0, y = 0, z = 0, heading = 0): AquaticMotion {
  return {
    state: 'Grounded',
    volumeId: null,
    surfaceY: 0,
    floorY: 0,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading,
    stateTime: 0,
    waterTime: 0,
    phase: 0,
    swimStride: 0,
    wakeTimer: 0,
    bubbleTimer: 0,
    transFromX: x,
    transFromY: y,
    transFromZ: z,
    transToX: x,
    transToY: y,
    transToZ: z,
    transDuration: 0.3,
  }
}

export const isInWater = (state: AquaticState): boolean => state !== 'Grounded'

export const isSubmerged = (state: AquaticState): boolean =>
  state === 'Diving' || state === 'UnderwaterSwimming' || state === 'Surfacing'

export const isValidWaterEntry = (curY: number, water: WaterProbe, land: LandProbe): boolean => {
  if (!water.inVolume || water.depth < MIN_SWIM_DEPTH) return false
  // Do not enter water when standing on dry land/bridge/dock well above the surface.
  if (land.ok && land.y >= water.surfaceY - 0.16 && Math.abs(land.y - curY) <= 0.75) return false
  // Reject dropping off high cliffs or high bridges that are far above the water surface.
  if (curY > water.surfaceY + MAX_ENTRY_DROP) return false
  return true
}

export const isValidShoreExit = (surfaceY: number, land: LandProbe): boolean => {
  if (!land.ok) return false
  // Must be genuine dry ground/shore/jetty, not a submerged streambed.
  if (land.y < surfaceY - 0.12) return false
  // Reject steep cliffs or high bridge decks above climb-out reach.
  if (land.y > surfaceY + MAX_EXIT_CLIMB) return false
  return true
}

const floatHeightFor = (water: WaterProbe): number =>
  max(water.floorY + UNDERWATER_FLOOR_CLEARANCE, water.surfaceY - SURFACE_FLOAT_OFFSET)

function enterState(m: AquaticMotion, next: AquaticState) {
  m.state = next
  m.stateTime = 0
}

/**
 * Check whether a grounded step from `(m.x, m.y, m.z)` toward `(nx, nz)` should
 * transition Mochi from `Grounded` into `EnteringWater`.
 */
export function tryEnterWater(
  m: AquaticMotion,
  nx: number,
  nz: number,
  probes: AquaticWorldProbes,
): AquaticEvent | null {
  if (m.state !== 'Grounded') return null
  const collide = probes.collide ?? ((px: number, pz: number) => [px, pz] as const)
  const [cx, cz] = collide(nx, nz)
  let water = probes.waterAt(cx, cz)
  const land = probes.landAt(cx, cz)

  // If the immediate edge step is right on the shallow waterline (between dry land
  // and swimmable depth), look just slightly further along the step direction so
  // there is never a dead-zone blocking entry into a water body.
  const dx = cx - m.x
  const dz = cz - m.z
  const len = hypot(dx, dz)
  const ux = len > 1e-4 ? dx / len : 0
  const uz = len > 1e-4 ? dz / len : 0
  if ((!water.inVolume || water.depth < MIN_SWIM_DEPTH) && !land.ok && len > 1e-4) {
    for (const look of [0.28, 0.55, 0.85]) {
      const [px, pz] = collide(cx + ux * look, cz + uz * look)
      const pw = probes.waterAt(px, pz)
      if (pw.inVolume && pw.depth >= MIN_SWIM_DEPTH) {
        water = pw
        break
      }
    }
  }

  if (!isValidWaterEntry(m.y, water, land)) return null

  // Nudge the entry target slightly into the water so Mochi clears the shoreline cleanly.
  let tx = cx
  let tz = cz
  if (len > 1e-4) {
    for (const nudge of [0.65, 0.4, 0.18]) {
      const [px, pz] = collide(cx + ux * nudge, cz + uz * nudge)
      const pw = probes.waterAt(px, pz)
      if (pw.inVolume && pw.depth >= MIN_SWIM_DEPTH) {
        tx = px
        tz = pz
        break
      }
    }
  }
  const tw = probes.waterAt(tx, tz)
  const targetWater = tw.inVolume ? tw : water
  const targetY = floatHeightFor(targetWater)
  const drop = max(0, m.y - targetWater.surfaceY)

  m.volumeId = targetWater.volumeId
  m.surfaceY = targetWater.surfaceY
  m.floorY = targetWater.floorY
  m.transFromX = m.x
  m.transFromY = m.y
  m.transFromZ = m.z
  m.transToX = tx
  m.transToY = targetY
  m.transToZ = tz
  m.transDuration = clamp(0.24 + drop * 0.16, 0.24, 0.42)
  m.waterTime = 0
  m.wakeTimer = 0
  m.bubbleTimer = 0
  m.vy = 0
  enterState(m, 'EnteringWater')

  return {
    kind: 'enter-splash',
    x: tx,
    y: targetWater.surfaceY,
    z: tz,
    power: clamp(0.85 + drop * 0.35, 0.8, 1.35),
  }
}

/**
 * Reset aquatic motion back to Grounded (e.g. on teleport or postcard switch).
 */
export function resetToGrounded(m: AquaticMotion, x: number, y: number, z: number, heading?: number) {
  m.state = 'Grounded'
  m.volumeId = null
  m.x = x
  m.y = y
  m.z = z
  m.vx = 0
  m.vy = 0
  m.vz = 0
  if (heading !== undefined) m.heading = heading
  m.stateTime = 0
  m.waterTime = 0
  m.wakeTimer = 0
  m.bubbleTimer = 0
}

/**
 * Advance the aquatic state machine by `dt` seconds.
 * When `m.state === 'Grounded'`, this is a no-op (land movement runs in the
 * character controller and calls `tryEnterWater` when approaching a water boundary).
 */
export function stepAquatic(
  m: AquaticMotion,
  input: AquaticStepInput,
  probes: AquaticWorldProbes,
): AquaticStepResult {
  const prevState = m.state
  const events: AquaticEvent[] = []
  const dt = clamp(input.dt, 0, 0.1)
  if (m.state === 'Grounded' || dt <= 0) {
    return { events, prevState, state: m.state }
  }

  const collide = probes.collide ?? ((px: number, pz: number) => [px, pz] as const)
  const pace = input.pace ?? 1
  const push = input.canMove ? min(hypot(input.moveX, input.moveZ), 1) : 0
  const dirX = push > 1e-4 ? input.moveX / max(hypot(input.moveX, input.moveZ), 1) : 0
  const dirZ = push > 1e-4 ? input.moveZ / max(hypot(input.moveX, input.moveZ), 1) : 0

  m.stateTime += dt
  m.waterTime += dt
  m.phase += dt

  switch (m.state) {
    case 'EnteringWater': {
      const t = clamp(m.stateTime / max(m.transDuration, 0.05), 0, 1)
      const s = smoothstep(t)
      m.x = mix(m.transFromX, m.transToX, s)
      m.z = mix(m.transFromZ, m.transToZ, s)
      // Gentle downward plunge with tiny buoyant rebound into float height.
      const dip = sin(t * PI) * 0.12
      m.y = mix(m.transFromY, m.transToY, s) - dip
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) {
        m.volumeId = w.volumeId
        m.surfaceY = w.surfaceY
        m.floorY = w.floorY
        m.y = max(m.y, w.floorY + UNDERWATER_FLOOR_CLEARANCE)
      }
      if (push > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(dirX, dirZ)) * (1 - exp(-SWIM_TURN_SURFACE * dt))
      }
      m.swimStride += dt * 4.5
      if (t >= 1) {
        m.y = m.transToY
        m.vy = 0
        enterState(m, 'SurfaceSwimming')
      }
      break
    }

    case 'SurfaceSwimming': {
      const maxSpeed = SWIM_SURFACE_SPEED * pace
      const wantVx = dirX * push * maxSpeed
      const wantVz = dirZ * push * maxSpeed
      m.vx = dampVal(m.vx, wantVx, SWIM_SURFACE_DAMP, dt)
      m.vz = dampVal(m.vz, wantVz, SWIM_SURFACE_DAMP, dt)
      const horizSpeed = hypot(m.vx, m.vz)

      // Attempt horizontal movement or valid shore exit.
      if (horizSpeed > 0.015) {
        const dx = m.vx * dt
        const dz = m.vz * dt

        // First check if the player is intentionally swimming into a valid shore exit.
        let exited = false
        if (push > 0.15 && m.waterTime >= EXIT_GRACE_SECONDS) {
          const probeDist = max(hypot(dx, dz) + 0.45, 0.55)
          const [ex, ez] = collide(m.x + dirX * probeDist, m.z + dirZ * probeDist)
          const land = probes.landAt(ex, ez)
          const aheadWater = probes.waterAt(ex, ez)
          const isDryEnough = !aheadWater.inVolume || aheadWater.depth < MIN_SWIM_DEPTH || land.y >= m.surfaceY - 0.06
          if (isDryEnough && isValidShoreExit(m.surfaceY, land)) {
            // Confirm a slightly further step onto dry land so Mochi clears the water edge cleanly.
            let landX = ex
            let landZ = ez
            let landY = land.y
            const [fx, fz] = collide(m.x + dirX * (probeDist + 0.35), m.z + dirZ * (probeDist + 0.35))
            const furtherLand = probes.landAt(fx, fz)
            if (isValidShoreExit(m.surfaceY, furtherLand) && Math.abs(furtherLand.y - land.y) <= 0.65) {
              landX = fx
              landZ = fz
              landY = furtherLand.y
            }
            const climb = max(0, landY - m.y)
            m.transFromX = m.x
            m.transFromY = m.y
            m.transFromZ = m.z
            m.transToX = landX
            m.transToY = landY
            m.transToZ = landZ
            m.transDuration = clamp(0.26 + climb * 0.18, 0.26, 0.42)
            m.vx = 0
            m.vy = 0
            m.vz = 0
            enterState(m, 'ExitingWater')
            events.push({ kind: 'exit-splash', x: m.x, y: m.surfaceY, z: m.z, power: 0.72 })
            exited = true
          }
        }

        if (!exited) {
          const canSwimAt = (tx: number, tz: number) => {
            const [cx, cz] = collide(tx, tz)
            const w = probes.waterAt(cx, cz)
            if (!w.inVolume || w.depth < MIN_SWIM_DEPTH * 0.7) return null
            return { x: cx, z: cz, w }
          }
          const moved =
            canSwimAt(m.x + dx, m.z + dz) ??
            canSwimAt(m.x + dx, m.z) ??
            canSwimAt(m.x, m.z + dz)
          if (moved) {
            m.x = moved.x
            m.z = moved.z
            m.volumeId = moved.w.volumeId
            m.surfaceY = moved.w.surfaceY
            m.floorY = moved.w.floorY
          } else {
            // Invalid shore or outer boundary: damp velocity smoothly, allow swimming away.
            m.vx *= exp(-10 * dt)
            m.vz *= exp(-10 * dt)
          }
        }
      }

      if (m.state === 'SurfaceSwimming') {
        const w = probes.waterAt(m.x, m.z)
        if (w.inVolume) {
          m.volumeId = w.volumeId
          m.surfaceY = w.surfaceY
          m.floorY = w.floorY
        }
        const targetY = floatHeightFor(w.inVolume ? w : { inVolume: true, volumeId: m.volumeId, surfaceY: m.surfaceY, floorY: m.floorY, depth: max(0.5, m.surfaceY - m.floorY) })
        const bob = sin(m.phase * 2.8) * 0.045
        m.y = dampVal(m.y, targetY + bob, 9, dt)
        m.y = max(m.y, m.floorY + UNDERWATER_FLOOR_CLEARANCE)
        m.vy = 0

        if (push > 0.05 && horizSpeed > 0.05) {
          m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_SURFACE * dt))
        }
        m.swimStride += (0.55 + horizSpeed * 1.4) * dt * 2.4

        // Soft wake behind Mochi while paddling.
        m.wakeTimer += dt
        if (horizSpeed > 0.35 && m.wakeTimer >= 0.34) {
          m.wakeTimer = 0
          events.push({
            kind: 'wake-ripple',
            x: m.x - sin(m.heading) * 0.32,
            y: m.surfaceY + 0.015,
            z: m.z - cos(m.heading) * 0.32,
            power: clamp(horizSpeed / SWIM_SURFACE_SPEED, 0.4, 1),
          })
        }

        // Player-controlled diving.
        const depth = m.surfaceY - m.floorY
        if (input.canMove && input.dive && depth >= MIN_DIVE_DEPTH) {
          m.vy = -1.6
          m.bubbleTimer = 0
          enterState(m, 'Diving')
          events.push({ kind: 'bubble', x: m.x, y: m.y + 0.3, z: m.z, power: 0.9 })
        }
      }
      break
    }

    case 'Diving': {
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) {
        m.volumeId = w.volumeId
        m.surfaceY = w.surfaceY
        m.floorY = w.floorY
      }
      const depth = m.surfaceY - m.floorY
      if (!input.dive || depth < MIN_UNDERWATER_DEPTH) {
        enterState(m, 'Surfacing')
        break
      }

      const maxSpeed = SWIM_UNDERWATER_SPEED * pace
      m.vx = dampVal(m.vx, dirX * push * maxSpeed, SWIM_UNDERWATER_DAMP, dt)
      m.vz = dampVal(m.vz, dirZ * push * maxSpeed, SWIM_UNDERWATER_DAMP, dt)
      const horizSpeed = hypot(m.vx, m.vz)
      if (horizSpeed > 0.015) {
        const tryMove = (tx: number, tz: number) => {
          const [cx, cz] = collide(tx, tz)
          const pw = probes.waterAt(cx, cz)
          return pw.inVolume && pw.depth >= MIN_UNDERWATER_DEPTH ? { x: cx, z: cz, w: pw } : null
        }
        const moved =
          tryMove(m.x + m.vx * dt, m.z + m.vz * dt) ??
          tryMove(m.x + m.vx * dt, m.z) ??
          tryMove(m.x, m.z + m.vz * dt)
        if (moved) {
          m.x = moved.x
          m.z = moved.z
          m.volumeId = moved.w.volumeId
          m.surfaceY = moved.w.surfaceY
          m.floorY = moved.w.floorY
        }
      }
      if (push > 0.05 && horizSpeed > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_UNDERWATER * dt))
      }

      const floorClamp = m.floorY + UNDERWATER_FLOOR_CLEARANCE
      const cruiseTarget = max(floorClamp, m.surfaceY - min(1.05, max(0.55, (m.surfaceY - m.floorY) * 0.55)))
      m.vy = dampVal(m.vy, -1.9, 6, dt)
      m.y = max(floorClamp, m.y + m.vy * dt)
      m.swimStride += (0.8 + horizSpeed * 1.2) * dt * 2.5

      m.bubbleTimer += dt
      if (m.bubbleTimer >= 0.16) {
        m.bubbleTimer = 0
        events.push({ kind: 'bubble', x: m.x, y: m.y + 0.35, z: m.z, power: 0.85 })
      }

      if (m.y <= cruiseTarget + 0.06 || m.stateTime >= 0.55) {
        m.vy = dampVal(m.vy, 0, 8, dt)
        enterState(m, 'UnderwaterSwimming')
      }
      break
    }

    case 'UnderwaterSwimming': {
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) {
        m.volumeId = w.volumeId
        m.surfaceY = w.surfaceY
        m.floorY = w.floorY
      }
      const depth = m.surfaceY - m.floorY
      if (!input.dive || depth < MIN_UNDERWATER_DEPTH * 0.8) {
        enterState(m, 'Surfacing')
        break
      }

      const maxSpeed = SWIM_UNDERWATER_SPEED * pace
      m.vx = dampVal(m.vx, dirX * push * maxSpeed, SWIM_UNDERWATER_DAMP, dt)
      m.vz = dampVal(m.vz, dirZ * push * maxSpeed, SWIM_UNDERWATER_DAMP, dt)
      const horizSpeed = hypot(m.vx, m.vz)

      if (horizSpeed > 0.015) {
        const tryMove = (tx: number, tz: number) => {
          const [cx, cz] = collide(tx, tz)
          const pw = probes.waterAt(cx, cz)
          return pw.inVolume && pw.depth >= MIN_UNDERWATER_DEPTH ? { x: cx, z: cz, w: pw } : null
        }
        const moved =
          tryMove(m.x + m.vx * dt, m.z + m.vz * dt) ??
          tryMove(m.x + m.vx * dt, m.z) ??
          tryMove(m.x, m.z + m.vz * dt)
        if (moved) {
          m.x = moved.x
          m.z = moved.z
          m.volumeId = moved.w.volumeId
          m.surfaceY = moved.w.surfaceY
          m.floorY = moved.w.floorY
        } else {
          m.vx *= exp(-8 * dt)
          m.vz *= exp(-8 * dt)
        }
      }

      if (push > 0.05 && horizSpeed > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_UNDERWATER * dt))
      }

      // Gentle 3D vertical motion: looking down swims deeper toward seabed,
      // looking level/up cruises smoothly mid-water; idle has soft buoyant drift.
      const floorClamp = m.floorY + UNDERWATER_FLOOR_CLEARANCE
      const ceilingClamp = max(floorClamp, m.surfaceY - UNDERWATER_SURFACE_MARGIN)
      const pitch = input.cameraPitch ?? 0.25
      // Neutral camera pitch (~0.22 rad) holds steady cruise depth; steeper pitch
      // (looking down at seabed) descends gently; flatter/negative pitch rises gently.
      const pitchSteer = push > 0.08 ? clamp((0.22 - pitch) * 1.6, -1.1, 1.1) * push : 0
      const idleDrift = (1 - push) * sin(m.phase * 1.45) * 0.16
      const wantVy = pitchSteer + idleDrift
      m.vy = dampVal(m.vy, wantVy, 4.2, dt)
      m.y = clamp(m.y + m.vy * dt, floorClamp, ceilingClamp)
      if (m.y <= floorClamp + 1e-4 && m.vy < 0) m.vy = 0
      if (m.y >= ceilingClamp - 1e-4 && m.vy > 0) m.vy = 0

      m.swimStride += (0.5 + horizSpeed * 1.25) * dt * 2.2

      m.bubbleTimer += dt
      const bubbleInterval = horizSpeed > 0.35 ? 0.24 : 0.48
      if (m.bubbleTimer >= bubbleInterval) {
        m.bubbleTimer = 0
        events.push({
          kind: 'bubble',
          x: m.x - sin(m.heading) * 0.18,
          y: m.y + 0.36,
          z: m.z - cos(m.heading) * 0.18,
          power: 0.72,
        })
      }
      break
    }

    case 'Surfacing': {
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) {
        m.volumeId = w.volumeId
        m.surfaceY = w.surfaceY
        m.floorY = w.floorY
      }

      const maxSpeed = SWIM_UNDERWATER_SPEED * pace
      m.vx = dampVal(m.vx, dirX * push * maxSpeed, SWIM_UNDERWATER_DAMP, dt)
      m.vz = dampVal(m.vz, dirZ * push * maxSpeed, SWIM_UNDERWATER_DAMP, dt)
      const horizSpeed = hypot(m.vx, m.vz)
      if (horizSpeed > 0.015) {
        const tryMove = (tx: number, tz: number) => {
          const [cx, cz] = collide(tx, tz)
          const pw = probes.waterAt(cx, cz)
          return pw.inVolume && pw.depth >= MIN_SWIM_DEPTH * 0.7 ? { x: cx, z: cz, w: pw } : null
        }
        const moved =
          tryMove(m.x + m.vx * dt, m.z + m.vz * dt) ??
          tryMove(m.x + m.vx * dt, m.z) ??
          tryMove(m.x, m.z + m.vz * dt)
        if (moved) {
          m.x = moved.x
          m.z = moved.z
          m.volumeId = moved.w.volumeId
          m.surfaceY = moved.w.surfaceY
          m.floorY = moved.w.floorY
        }
      }
      if (push > 0.05 && horizSpeed > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_SURFACE * dt))
      }

      const targetY = floatHeightFor({
        inVolume: true,
        volumeId: m.volumeId,
        surfaceY: m.surfaceY,
        floorY: m.floorY,
        depth: max(0.5, m.surfaceY - m.floorY),
      })
      const distToSurface = targetY - m.y
      const riseSpeed = clamp(distToSurface * 3.8, 1.4, 2.8)
      m.vy = dampVal(m.vy, riseSpeed, 7, dt)
      m.y = min(targetY, max(m.floorY + UNDERWATER_FLOOR_CLEARANCE, m.y + m.vy * dt))
      m.swimStride += (0.7 + horizSpeed * 1.2) * dt * 2.4

      m.bubbleTimer += dt
      if (m.bubbleTimer >= 0.18) {
        m.bubbleTimer = 0
        events.push({ kind: 'bubble', x: m.x, y: m.y + 0.32, z: m.z, power: 0.75 })
      }

      // Allow re-diving smoothly if Space is pressed again before reaching the surface.
      if (input.canMove && input.dive && m.surfaceY - m.floorY >= MIN_DIVE_DEPTH && distToSurface > 0.25) {
        enterState(m, 'Diving')
        break
      }

      if (m.y >= targetY - 0.05) {
        m.y = targetY
        m.vy = 0
        enterState(m, 'SurfaceSwimming')
        events.push({ kind: 'surface-splash', x: m.x, y: m.surfaceY, z: m.z, power: 0.85 })
      }
      break
    }

    case 'ExitingWater': {
      const t = clamp(m.stateTime / max(m.transDuration, 0.05), 0, 1)
      const s = smoothstep(t)
      m.x = mix(m.transFromX, m.transToX, s)
      m.z = mix(m.transFromZ, m.transToZ, s)
      const hopArc = sin(t * PI) * (0.28 + max(0, m.transToY - m.transFromY) * 0.22)
      m.y = mix(m.transFromY, m.transToY, s) + hopArc
      m.swimStride += dt * 4
      if (t >= 1) {
        m.x = m.transToX
        m.y = m.transToY
        m.z = m.transToZ
        m.vx = 0
        m.vy = 0
        m.vz = 0
        m.volumeId = null
        m.waterTime = 0
        enterState(m, 'Grounded')
      }
      break
    }
  }

  return { events, prevState, state: m.state }
}
