/**
 * Pure aquatic movement state machine and 3D buoyant physics step.
 *
 * Renderer-free so every transition, boundary, dive/surface arc, neutral
 * buoyancy hover, ceiling clamp, and shore exit can be verified
 * deterministically across frame rates.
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
export const SWIM_SURFACE_BOOST_SPEED = 3.35
export const SWIM_UNDERWATER_SPEED = 2.35
export const SWIM_UNDERWATER_BOOST_SPEED = 3.75
export const SWIM_VERTICAL_SPEED = 2.15
export const SWIM_VERTICAL_BOOST_SPEED = 3.05
export const SWIM_SURFACE_DAMP = 4.5
export const SWIM_UNDERWATER_DAMP = 3.3
export const SWIM_VERTICAL_DAMP = 4.4
export const SWIM_TURN_SURFACE = 6.5
export const SWIM_TURN_UNDERWATER = 5.2
export const SURFACE_FLOAT_OFFSET = 0.22
export const UNDERWATER_FLOOR_CLEARANCE = 0.14
export const UNDERWATER_CEILING_CLEARANCE = 0.42
export const UNDERWATER_SURFACE_MARGIN = 0.48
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
  /** Optional overhead cavern ceiling elevation when swimming beneath rock arches/caves. */
  ceilingY?: number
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
  ceilingY: number | null
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  heading: number
  /** Smooth body pitch in radians (+nose down while diving, -nose up while rising). */
  swimPitch: number
  /** Smooth glide/boost intensity (0..1) for animation and bubble trails. */
  glide: number
  /** Seconds spent in the current state. */
  stateTime: number
  /** Seconds spent continuously in water (prevents immediate bounce-out on entry). */
  waterTime: number
  /** Continuous phase for paddling, bobbing, and neutral buoyancy drift. */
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
  /** Camera pitch in radians (used gently for 3D underwater steering when swimming forward). */
  cameraPitch?: number
  /**
   * Legacy hold-to-dive flag. When `ascend`, `descend`, and `surface` are all
   * omitted, `dive: true` dives/stays underwater and `dive: false` surfaces.
   */
  dive: boolean
  /** Explicit 3D buoyant control: swim downward (from surface or deeper underwater). */
  descend?: boolean
  /** Explicit 3D buoyant control: swim upward (reaches surface cleanly when clear overhead). */
  ascend?: boolean
  /** Explicit glide/boost request (smoothly faster cruise & ascent/descent). */
  boost?: boolean
  /** Explicit one-tap request to surface smoothly from any depth. */
  surface?: boolean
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
    ceilingY: null,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading,
    swimPitch: 0,
    glide: 0,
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

function applyWaterSample(m: AquaticMotion, w: WaterProbe) {
  m.volumeId = w.volumeId
  m.surfaceY = w.surfaceY
  m.floorY = w.floorY
  m.ceilingY = w.ceilingY !== undefined && Number.isFinite(w.ceilingY) ? w.ceilingY : null
}

function ceilingClampFor(m: AquaticMotion): number {
  const floorClamp = m.floorY + UNDERWATER_FLOOR_CLEARANCE
  const openCeiling = m.surfaceY - UNDERWATER_SURFACE_MARGIN
  const rockCeiling = m.ceilingY !== null ? m.ceilingY - UNDERWATER_CEILING_CLEARANCE : openCeiling
  return max(floorClamp, min(openCeiling, rockCeiling))
}

function hasOverheadCeiling(m: AquaticMotion): boolean {
  return m.ceilingY !== null && m.ceilingY < m.surfaceY - 0.25
}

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

  applyWaterSample(m, targetWater)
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
  m.swimPitch = 0.25
  m.glide = 0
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
 * Reset aquatic motion back to Grounded (e.g. on teleport, return-to-island, or postcard switch).
 */
export function resetToGrounded(m: AquaticMotion, x: number, y: number, z: number, heading?: number) {
  m.state = 'Grounded'
  m.volumeId = null
  m.ceilingY = null
  m.x = x
  m.y = y
  m.z = z
  m.vx = 0
  m.vy = 0
  m.vz = 0
  m.swimPitch = 0
  m.glide = 0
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

  // Distinguish full 3D buoyant control mode from legacy binary hold-to-dive callers.
  const isBuoyantMode = input.descend !== undefined || input.ascend !== undefined || input.surface !== undefined
  const wantDescend = input.canMove && Boolean(input.descend || (!isBuoyantMode && input.dive))
  const wantAscend = input.canMove && Boolean(input.ascend)
  const wantSurface = input.canMove && Boolean(input.surface)
  const wantBoost = input.canMove && Boolean(input.boost) && (push > 0.08 || wantDescend || wantAscend)

  m.stateTime += dt
  m.waterTime += dt
  m.phase += dt
  m.glide = dampVal(m.glide, wantBoost ? 1 : 0, 6.5, dt)

  switch (m.state) {
    case 'EnteringWater': {
      const t = clamp(m.stateTime / max(m.transDuration, 0.05), 0, 1)
      const s = smoothstep(t)
      m.x = mix(m.transFromX, m.transToX, s)
      m.z = mix(m.transFromZ, m.transToZ, s)
      const dip = sin(t * PI) * 0.12
      m.y = mix(m.transFromY, m.transToY, s) - dip
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) {
        applyWaterSample(m, w)
        m.y = max(m.y, w.floorY + UNDERWATER_FLOOR_CLEARANCE)
      }
      if (push > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(dirX, dirZ)) * (1 - exp(-SWIM_TURN_SURFACE * dt))
      }
      m.swimPitch = dampVal(m.swimPitch, 0.28 * (1 - s), 8, dt)
      m.swimStride += dt * 4.5
      if (t >= 1) {
        m.y = m.transToY
        m.vy = 0
        enterState(m, 'SurfaceSwimming')
      }
      break
    }

    case 'SurfaceSwimming': {
      const baseSpeed = mix(SWIM_SURFACE_SPEED, SWIM_SURFACE_BOOST_SPEED, m.glide)
      const maxSpeed = baseSpeed * pace
      const wantVx = dirX * push * maxSpeed
      const wantVz = dirZ * push * maxSpeed
      m.vx = dampVal(m.vx, wantVx, SWIM_SURFACE_DAMP, dt)
      m.vz = dampVal(m.vz, wantVz, SWIM_SURFACE_DAMP, dt)
      const horizSpeed = hypot(m.vx, m.vz)

      if (horizSpeed > 0.015) {
        const dx = m.vx * dt
        const dz = m.vz * dt

        let exited = false
        if (push > 0.15 && m.waterTime >= EXIT_GRACE_SECONDS) {
          const probeDist = max(hypot(dx, dz) + 0.45, 0.55)
          const [ex, ez] = collide(m.x + dirX * probeDist, m.z + dirZ * probeDist)
          const land = probes.landAt(ex, ez)
          const aheadWater = probes.waterAt(ex, ez)
          const isDryEnough = !aheadWater.inVolume || aheadWater.depth < MIN_SWIM_DEPTH || land.y >= m.surfaceY - 0.06
          if (isDryEnough && isValidShoreExit(m.surfaceY, land)) {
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
            applyWaterSample(m, moved.w)
          } else {
            m.vx *= exp(-10 * dt)
            m.vz *= exp(-10 * dt)
          }
        }
      }

      if (m.state === 'SurfaceSwimming') {
        const w = probes.waterAt(m.x, m.z)
        if (w.inVolume) applyWaterSample(m, w)
        const targetY = floatHeightFor(
          w.inVolume
            ? w
            : { inVolume: true, volumeId: m.volumeId, surfaceY: m.surfaceY, floorY: m.floorY, depth: max(0.5, m.surfaceY - m.floorY) },
        )
        const bob = sin(m.phase * 2.8) * 0.045
        m.y = dampVal(m.y, targetY + bob, 9, dt)
        m.y = max(m.y, m.floorY + UNDERWATER_FLOOR_CLEARANCE)
        m.vy = 0
        m.swimPitch = dampVal(m.swimPitch, 0.06 * min(horizSpeed / SWIM_SURFACE_SPEED, 1), 7, dt)

        if (push > 0.05 && horizSpeed > 0.05) {
          m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_SURFACE * dt))
        }
        m.swimStride += (0.55 + horizSpeed * 1.35) * dt * 2.4

        m.wakeTimer += dt
        if (horizSpeed > 0.35 && m.wakeTimer >= (m.glide > 0.5 ? 0.24 : 0.34)) {
          m.wakeTimer = 0
          events.push({
            kind: 'wake-ripple',
            x: m.x - sin(m.heading) * 0.32,
            y: m.surfaceY + 0.015,
            z: m.z - cos(m.heading) * 0.32,
            power: clamp(horizSpeed / SWIM_SURFACE_SPEED, 0.4, 1.15),
          })
        }

        const depth = m.surfaceY - m.floorY
        if (input.canMove && (wantDescend || input.dive) && depth >= MIN_DIVE_DEPTH) {
          m.vy = -1.75
          m.bubbleTimer = 0
          enterState(m, 'Diving')
          events.push({ kind: 'bubble', x: m.x, y: m.y + 0.3, z: m.z, power: 0.9 })
        }
      }
      break
    }

    case 'Diving': {
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) applyWaterSample(m, w)
      const depth = m.surfaceY - m.floorY
      if (depth < MIN_UNDERWATER_DEPTH || (!isBuoyantMode && !input.dive) || (isBuoyantMode && (wantSurface || wantAscend))) {
        enterState(m, 'Surfacing')
        break
      }

      const maxSpeed = mix(SWIM_UNDERWATER_SPEED, SWIM_UNDERWATER_BOOST_SPEED, m.glide) * pace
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
          applyWaterSample(m, moved.w)
        }
      }
      if (push > 0.05 && horizSpeed > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_UNDERWATER * dt))
      }

      const floorClamp = m.floorY + UNDERWATER_FLOOR_CLEARANCE
      const cruiseTarget = max(floorClamp, m.surfaceY - min(1.25, max(0.65, (m.surfaceY - m.floorY) * 0.55)))
      const vertSpeed = mix(SWIM_VERTICAL_SPEED, SWIM_VERTICAL_BOOST_SPEED, m.glide)
      m.vy = dampVal(m.vy, -vertSpeed, 6, dt)
      m.y = max(floorClamp, m.y + m.vy * dt)
      m.swimPitch = dampVal(m.swimPitch, 0.52, 7, dt)
      m.swimStride += (0.8 + horizSpeed * 1.2) * dt * 2.5

      m.bubbleTimer += dt
      if (m.bubbleTimer >= 0.16) {
        m.bubbleTimer = 0
        events.push({ kind: 'bubble', x: m.x, y: m.y + 0.35, z: m.z, power: 0.85 })
      }

      if (m.y <= cruiseTarget + 0.06 || m.stateTime >= 0.45) {
        enterState(m, 'UnderwaterSwimming')
      }
      break
    }

    case 'UnderwaterSwimming': {
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) applyWaterSample(m, w)
      const depth = m.surfaceY - m.floorY

      if (depth < MIN_UNDERWATER_DEPTH * 0.8) {
        enterState(m, 'Surfacing')
        break
      }
      if (!isBuoyantMode && !input.dive) {
        enterState(m, 'Surfacing')
        break
      }
      if (isBuoyantMode && wantSurface && !hasOverheadCeiling(m)) {
        enterState(m, 'Surfacing')
        break
      }

      const maxSpeed = mix(SWIM_UNDERWATER_SPEED, SWIM_UNDERWATER_BOOST_SPEED, m.glide) * pace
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
          applyWaterSample(m, moved.w)
        } else {
          m.vx *= exp(-8 * dt)
          m.vz *= exp(-8 * dt)
        }
      }

      if (push > 0.05 && horizSpeed > 0.05) {
        m.heading += shortestTurn(m.heading, atan2(m.vx, m.vz)) * (1 - exp(-SWIM_TURN_UNDERWATER * dt))
      }

      // Comfortable 3D buoyant vertical motion:
      // - Explicit descend/ascend keys or touch buttons drive smooth vertical speed.
      // - Releasing both enters neutral buoyancy hover with a gentle breathing drift.
      // - While swimming forward without explicit vertical input, camera pitch gently
      //   glides depth so exploring reefs and canyons feels natural, never spacecraft-like.
      const floorClamp = m.floorY + UNDERWATER_FLOOR_CLEARANCE
      const ceilingClamp = ceilingClampFor(m)
      const vertSpeed = mix(SWIM_VERTICAL_SPEED, SWIM_VERTICAL_BOOST_SPEED, m.glide) * pace

      let wantVy = 0
      if (isBuoyantMode && (wantAscend || wantDescend)) {
        const dirV = (wantAscend ? 1 : 0) - (wantDescend ? 1 : 0)
        wantVy = dirV * vertSpeed
      } else {
        const pitch = input.cameraPitch ?? 0.2
        // Orbit camera pitch > 0.22 looks down from above; pitch < 0.05 looks upward.
        const pitchSteer = push > 0.08 ? clamp((0.2 - pitch) * 1.45, -1.25, 1.25) * push : 0
        const idleDrift = (1 - push) * sin(m.phase * 1.35) * 0.12
        wantVy = pitchSteer + idleDrift
      }

      m.vy = dampVal(m.vy, wantVy, SWIM_VERTICAL_DAMP, dt)
      const nextY = m.y + m.vy * dt

      // If player is ascending smoothly into open water at the top margin, transition to Surfacing!
      if (isBuoyantMode && wantAscend && !hasOverheadCeiling(m) && nextY >= ceilingClamp - 0.05) {
        m.y = min(nextY, m.surfaceY - SURFACE_FLOAT_OFFSET)
        enterState(m, 'Surfacing')
        break
      }

      m.y = clamp(nextY, floorClamp, ceilingClamp)
      if (m.y <= floorClamp + 1e-4 && m.vy < 0) m.vy = 0
      if (m.y >= ceilingClamp - 1e-4 && m.vy > 0) m.vy = 0

      // Smoothly orient nose along 3D swim path without pitching wildly while hovering.
      const targetPitch = clamp(atan2(-m.vy, max(horizSpeed, 1.45)), -0.58, 0.65)
      m.swimPitch = dampVal(m.swimPitch, targetPitch, 6.5, dt)

      const totalSpeed = hypot(horizSpeed, m.vy)
      m.swimStride += (0.5 + totalSpeed * 1.2) * dt * 2.2

      m.bubbleTimer += dt
      const bubbleInterval = m.glide > 0.45 ? 0.15 : totalSpeed > 0.45 ? 0.24 : 0.52
      if (m.bubbleTimer >= bubbleInterval) {
        m.bubbleTimer = 0
        events.push({
          kind: 'bubble',
          x: m.x - sin(m.heading) * 0.18,
          y: m.y + 0.36,
          z: m.z - cos(m.heading) * 0.18,
          power: mix(0.7, 1.0, m.glide),
        })
      }
      break
    }

    case 'Surfacing': {
      const w = probes.waterAt(m.x, m.z)
      if (w.inVolume) applyWaterSample(m, w)

      // Never clip upward through a cavern ceiling — return to neutral underwater flight if under rock.
      if (hasOverheadCeiling(m)) {
        m.y = min(m.y, ceilingClampFor(m))
        m.vy = min(m.vy, 0)
        enterState(m, 'UnderwaterSwimming')
        break
      }

      const maxSpeed = mix(SWIM_UNDERWATER_SPEED, SWIM_UNDERWATER_BOOST_SPEED, m.glide) * pace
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
          applyWaterSample(m, moved.w)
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
      const riseSpeed = clamp(distToSurface * 3.6, 1.5, mix(2.8, 3.6, m.glide))
      m.vy = dampVal(m.vy, riseSpeed, 7, dt)
      m.y = min(targetY, max(m.floorY + UNDERWATER_FLOOR_CLEARANCE, m.y + m.vy * dt))
      m.swimPitch = dampVal(m.swimPitch, -0.35, 7, dt)
      m.swimStride += (0.7 + horizSpeed * 1.2) * dt * 2.4

      m.bubbleTimer += dt
      if (m.bubbleTimer >= 0.18) {
        m.bubbleTimer = 0
        events.push({ kind: 'bubble', x: m.x, y: m.y + 0.32, z: m.z, power: 0.75 })
      }

      if (input.canMove && (wantDescend || (!isBuoyantMode && input.dive)) && m.surfaceY - m.floorY >= MIN_DIVE_DEPTH && distToSurface > 0.25) {
        enterState(m, 'Diving')
        break
      }

      if (m.y >= targetY - 0.05) {
        m.y = targetY
        m.vy = 0
        m.swimPitch = 0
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
      m.swimPitch = dampVal(m.swimPitch, -0.15 * (1 - s), 8, dt)
      m.swimStride += dt * 4
      if (t >= 1) {
        m.x = m.transToX
        m.y = m.transToY
        m.z = m.transToZ
        m.vx = 0
        m.vy = 0
        m.vz = 0
        m.swimPitch = 0
        m.glide = 0
        m.volumeId = null
        m.ceilingY = null
        m.waterTime = 0
        enterState(m, 'Grounded')
      }
      break
    }
  }

  return { events, prevState, state: m.state }
}
