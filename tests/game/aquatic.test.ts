import { describe, expect, it } from 'vitest'
import {
  MIN_DIVE_DEPTH,
  SWIM_SURFACE_SPEED,
  SWIM_UNDERWATER_BOOST_SPEED,
  SWIM_UNDERWATER_SPEED,
  UNDERWATER_CEILING_CLEARANCE,
  UNDERWATER_FLOOR_CLEARANCE,
  createAquaticMotion,
  isInWater,
  isSubmerged,
  isValidShoreExit,
  isValidWaterEntry,
  resetToGrounded,
  stepAquatic,
  tryEnterWater,
  type AquaticState,
  type AquaticWorldProbes,
} from '../../src/game/aquatic'

/** Synthetic pool: x in [2, 20], z in [-10, 10], surfaceY = 2.5, floorY = 0.5 (depth 2.0). */
function makePoolProbes(options?: {
  floorY?: number
  surfaceY?: number
  cliffOnRight?: boolean
  bridgeOverX?: [number, number]
}): AquaticWorldProbes {
  const surfaceY = options?.surfaceY ?? 2.5
  const floorY = options?.floorY ?? 0.5
  return {
    waterAt: (x, z) => {
      if (x >= 2 && x <= 20 && Math.abs(z) <= 10) {
        return { inVolume: true, volumeId: 'test-pool', surfaceY, floorY, depth: Math.max(0, surfaceY - floorY) }
      }
      return { inVolume: false, volumeId: null, surfaceY: 0, floorY: 0, depth: 0 }
    },
    landAt: (x, z) => {
      if (options?.bridgeOverX && x >= options.bridgeOverX[0] && x <= options.bridgeOverX[1] && Math.abs(z) < 2) {
        return { ok: true, y: surfaceY + 1.2 }
      }
      if (x < 2 && Math.abs(z) <= 12) return { ok: true, y: surfaceY + 0.15 }
      if (x > 20 && Math.abs(z) <= 12) {
        return { ok: true, y: options?.cliffOnRight ? surfaceY + 2.4 : surfaceY + 0.25 }
      }
      return { ok: false, y: floorY }
    },
  }
}

describe('aquatic movement state machine', () => {
  it('transitions Grounded -> EnteringWater -> SurfaceSwimming cleanly', () => {
    const probes = makePoolProbes()
    const m = createAquaticMotion(1.8, 2.65, 0, Math.PI / 2)
    expect(m.state).toBe('Grounded')
    expect(isInWater(m.state)).toBe(false)

    const splash = tryEnterWater(m, 2.2, 0, probes)
    expect(splash?.kind).toBe('enter-splash')
    expect(m.state).toBe('EnteringWater')
    expect(isInWater(m.state)).toBe(true)

    for (let i = 0; i < 40; i++) {
      stepAquatic(m, { dt: 1 / 60, moveX: 1, moveZ: 0, dive: false, canMove: true }, probes)
    }
    expect(m.state).toBe('SurfaceSwimming')
    expect(m.y).toBeGreaterThan(0.5 + UNDERWATER_FLOOR_CLEARANCE)
    expect(m.y).toBeLessThan(2.5)
  })

  it('does not enter water when walking on an elevated bridge above the surface', () => {
    const probes = makePoolProbes({ bridgeOverX: [5, 15] })
    const m = createAquaticMotion(7, 3.7, 0, Math.PI / 2)
    const ev = tryEnterWater(m, 7.3, 0, probes)
    expect(ev).toBeNull()
    expect(m.state).toBe('Grounded')
  })

  it('validates entry drop limits and shore exit climb limits explicitly', () => {
    const water = { inVolume: true, volumeId: 'p', surfaceY: 2.5, floorY: 1.0, depth: 1.5 }
    expect(isValidWaterEntry(2.7, water, { ok: false, y: 1.0 })).toBe(true)
    expect(isValidWaterEntry(5.0, water, { ok: false, y: 1.0 })).toBe(false) // high cliff
    expect(isValidShoreExit(2.5, { ok: true, y: 2.75 })).toBe(true) // gentle shore
    expect(isValidShoreExit(2.5, { ok: true, y: 4.5 })).toBe(false) // steep cliff
    expect(isValidShoreExit(2.5, { ok: false, y: 2.6 })).toBe(false) // invalid footing
  })

  it('respects surface swimming speed, inertia, and wake ripples', () => {
    const probes = makePoolProbes()
    const m = createAquaticMotion(1.8, 2.65, 0, Math.PI / 2)
    tryEnterWater(m, 2.5, 0, probes)
    const wakes: number[] = []
    for (let i = 0; i < 120; i++) {
      const res = stepAquatic(m, { dt: 1 / 60, moveX: 1, moveZ: 0, dive: false, canMove: true }, probes)
      if (res.events.some((e) => e.kind === 'wake-ripple')) wakes.push(i)
    }
    expect(m.state).toBe('SurfaceSwimming')
    const speed = Math.hypot(m.vx, m.vz)
    expect(speed).toBeGreaterThan(SWIM_SURFACE_SPEED * 0.85)
    expect(speed).toBeLessThanOrEqual(SWIM_SURFACE_SPEED + 0.05)
    expect(wakes.length).toBeGreaterThanOrEqual(2)

    // Releasing input decelerates smoothly (inertia, not instant zero).
    stepAquatic(m, { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, canMove: true }, probes)
    expect(Math.hypot(m.vx, m.vz)).toBeGreaterThan(1.0)
  })

  it('dives, swims underwater without falling through the floor, and surfaces smoothly', () => {
    const probes = makePoolProbes({ surfaceY: 2.5, floorY: 0.5 })
    const m = createAquaticMotion(10, 2.28, 0, 0)
    m.state = 'SurfaceSwimming'
    m.volumeId = 'test-pool'
    m.surfaceY = 2.5
    m.floorY = 0.5

    const statesSeen = new Set<AquaticState>([m.state])
    let bubbles = 0
    // Hold dive for 2 seconds while pitching downward toward the floor.
    for (let i = 0; i < 120; i++) {
      const res = stepAquatic(
        m,
        { dt: 1 / 60, moveX: 0.6, moveZ: 0, cameraPitch: 0.85, dive: true, canMove: true },
        probes,
      )
      statesSeen.add(res.state)
      bubbles += res.events.filter((e) => e.kind === 'bubble').length
      expect(m.y).toBeGreaterThanOrEqual(0.5 + UNDERWATER_FLOOR_CLEARANCE - 1e-4)
    }
    expect(statesSeen.has('Diving')).toBe(true)
    expect(statesSeen.has('UnderwaterSwimming')).toBe(true)
    expect(isSubmerged(m.state)).toBe(true)
    expect(bubbles).toBeGreaterThan(2)
    expect(Math.hypot(m.vx, m.vz)).toBeLessThanOrEqual(SWIM_UNDERWATER_SPEED + 0.05)

    // Release dive to surface.
    let surfaceSplashes = 0
    for (let i = 0; i < 120; i++) {
      const res = stepAquatic(m, { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, canMove: true }, probes)
      statesSeen.add(res.state)
      surfaceSplashes += res.events.filter((e) => e.kind === 'surface-splash').length
    }
    expect(statesSeen.has('Surfacing')).toBe(true)
    expect(m.state).toBe('SurfaceSwimming')
    expect(surfaceSplashes).toBe(1)
  })

  it('refuses to dive when water is shallower than MIN_DIVE_DEPTH', () => {
    const probes = makePoolProbes({ surfaceY: 2.5, floorY: 2.5 - (MIN_DIVE_DEPTH - 0.1) })
    const m = createAquaticMotion(10, 2.28, 0, 0)
    m.state = 'SurfaceSwimming'
    m.surfaceY = 2.5
    m.floorY = 2.5 - (MIN_DIVE_DEPTH - 0.1)
    stepAquatic(m, { dt: 1 / 60, moveX: 0, moveZ: 0, dive: true, canMove: true }, probes)
    expect(m.state).toBe('SurfaceSwimming')
  })

  it('exits smoothly at a valid shore and refuses teleporting up an invalid cliff', () => {
    const probes = makePoolProbes({ cliffOnRight: true })
    const m = createAquaticMotion(19.6, 2.28, 0, Math.PI / 2)
    m.state = 'SurfaceSwimming'
    m.volumeId = 'test-pool'
    m.surfaceY = 2.5
    m.floorY = 0.5
    m.waterTime = 2

    // Push into the invalid cliff on the right: must stay SurfaceSwimming and never teleport up.
    for (let i = 0; i < 40; i++) {
      stepAquatic(m, { dt: 1 / 60, moveX: 1, moveZ: 0, dive: false, canMove: true }, probes)
    }
    expect(m.state).toBe('SurfaceSwimming')
    expect(m.x).toBeLessThanOrEqual(20.01)
    expect(m.y).toBeLessThan(2.6)

    // Swim away from the cliff freely.
    for (let i = 0; i < 60; i++) {
      stepAquatic(m, { dt: 1 / 60, moveX: -1, moveZ: 0, dive: false, canMove: true }, probes)
    }
    expect(m.x).toBeLessThan(18.5)

    // Now approach the valid shore at x < 2: should transition through ExitingWater -> Grounded.
    m.x = 2.35
    const states = new Set<AquaticState>()
    for (let i = 0; i < 60; i++) {
      const res = stepAquatic(m, { dt: 1 / 60, moveX: -1, moveZ: 0, dive: false, canMove: true }, probes)
      states.add(res.state)
      if (res.state === 'Grounded') break
    }
    expect(states.has('ExitingWater')).toBe(true)
    expect(m.state).toBe('Grounded')
    expect(m.x).toBeLessThan(2)
  })

  it('produces frame-rate-independent movement between 30 fps and 120 fps', () => {
    const probes = makePoolProbes()
    const run = (fps: number) => {
      const m = createAquaticMotion(6, 2.28, 0, Math.PI / 2)
      m.state = 'SurfaceSwimming'
      m.volumeId = 'test-pool'
      m.surfaceY = 2.5
      m.floorY = 0.5
      const steps = fps * 2 // 2 full seconds
      for (let i = 0; i < steps; i++) {
        stepAquatic(m, { dt: 1 / fps, moveX: 1, moveZ: 0.3, dive: false, canMove: true }, probes)
      }
      return m
    }
    const a = run(30)
    const b = run(120)
    expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(0.15)
    expect(Math.abs(a.y - b.y)).toBeLessThan(0.05)
  })

  it('resets cleanly to Grounded via resetToGrounded', () => {
    const m = createAquaticMotion(5, 1.2, 5, 1)
    m.state = 'UnderwaterSwimming'
    m.volumeId = 'test-pool'
    resetToGrounded(m, 0, 3.1, 29, Math.PI)
    expect(m.state).toBe('Grounded')
    expect(m.volumeId).toBeNull()
    expect(m.y).toBe(3.1)
    expect(m.heading).toBe(Math.PI)
  })

  it('supports 3D buoyant diving with neutral buoyancy hover, vertical control, glide boost, and surfacing', () => {
    // Deep ocean column: surface 0, seabed -20 m.
    const deepProbes = makePoolProbes({ surfaceY: 0, floorY: -20 })
    const m = createAquaticMotion(10, -0.22, 0, 0)
    m.state = 'SurfaceSwimming'
    m.volumeId = 'test-pool'
    m.surfaceY = 0
    m.floorY = -20

    // Brief descend input enters Diving -> UnderwaterSwimming and descends deeper.
    for (let i = 0; i < 90; i++) {
      stepAquatic(
        m,
        { dt: 1 / 60, moveX: 0.4, moveZ: 0, dive: false, descend: true, ascend: false, boost: false, canMove: true },
        deepProbes,
      )
    }
    expect(m.state).toBe('UnderwaterSwimming')
    expect(m.y).toBeLessThan(-2.5)
    expect(m.swimPitch).toBeGreaterThan(0.1) // nose tilted downward while descending

    // Release both descend and ascend -> inertia settles gently into neutral buoyancy hover.
    for (let i = 0; i < 30; i++) {
      stepAquatic(
        m,
        { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, descend: false, ascend: false, boost: false, canMove: true },
        deepProbes,
      )
    }
    const hoverStartY = m.y
    for (let i = 0; i < 120; i++) {
      stepAquatic(
        m,
        { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, descend: false, ascend: false, boost: false, canMove: true },
        deepProbes,
      )
    }
    expect(m.state).toBe('UnderwaterSwimming')
    expect(Math.abs(m.y - hoverStartY)).toBeLessThan(0.18)

    // Glide boost accelerates smoothly beyond base underwater speed.
    for (let i = 0; i < 90; i++) {
      stepAquatic(
        m,
        { dt: 1 / 60, moveX: 1, moveZ: 0, dive: false, descend: false, ascend: false, boost: true, canMove: true },
        deepProbes,
      )
    }
    const boostedSpeed = Math.hypot(m.vx, m.vz)
    expect(boostedSpeed).toBeGreaterThan(SWIM_UNDERWATER_SPEED + 0.5)
    expect(boostedSpeed).toBeLessThanOrEqual(SWIM_UNDERWATER_BOOST_SPEED + 0.05)
    expect(m.glide).toBeGreaterThan(0.8)

    // Hold ascend -> nose pitches upward and cleanly surfaces back into SurfaceSwimming.
    let surfaced = false
    for (let i = 0; i < 240; i++) {
      const res = stepAquatic(
        m,
        { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, descend: false, ascend: true, boost: false, canMove: true },
        deepProbes,
      )
      if (i === 15) expect(m.swimPitch).toBeLessThan(-0.1) // nose tilted upward while ascending
      if (res.state === 'SurfaceSwimming') {
        surfaced = true
        break
      }
    }
    expect(surfaced).toBe(true)
    expect(m.state).toBe('SurfaceSwimming')
  })

  it('clamps vertical ascent below cavern ceilingY and prevents clipping through cave roofs', () => {
    const cavernProbes: AquaticWorldProbes = {
      waterAt: () => ({ inVolume: true, volumeId: 'luminous-caverns', surfaceY: 0, floorY: -22, depth: 22, ceilingY: -10 }),
      landAt: () => ({ ok: false, y: -22 }),
    }
    const m = createAquaticMotion(0, -14, 0, 0)
    m.state = 'UnderwaterSwimming'
    m.volumeId = 'luminous-caverns'
    m.surfaceY = 0
    m.floorY = -22
    m.ceilingY = -10

    for (let i = 0; i < 180; i++) {
      stepAquatic(
        m,
        { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, descend: false, ascend: true, boost: true, canMove: true },
        cavernProbes,
      )
    }
    expect(m.state).toBe('UnderwaterSwimming')
    expect(m.y).toBeLessThanOrEqual(-10 - UNDERWATER_CEILING_CLEARANCE + 1e-3)
  })
})
