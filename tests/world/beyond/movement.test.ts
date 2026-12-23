import { describe, expect, it } from 'vitest'
import {
  stepLand,
  stepUnderwater,
  clampUnderwater,
  depthBelow,
  createUnderwaterState,
  type LandState,
} from '../../../src/world/beyond/movement'
import { ENVIRONMENTS } from '../../../src/world/beyond/environments'

const garden = ENVIRONMENTS.garden.movement
const underwater = ENVIRONMENTS.underwater.movement

describe('beyond land movement', () => {
  it('accelerates toward input and eases to a stop', () => {
    const s: LandState = { x: 0, z: 0, vx: 0, vz: 0, heading: 0, grounded: true }
    for (let i = 0; i < 60; i++) stepLand(s, { ix: 0, iz: 1, dt: 1 / 60, baseSpeed: 3 }, garden)
    expect(s.z).toBeGreaterThan(0.5)
    expect(Math.hypot(s.vx, s.vz)).toBeGreaterThan(1)
  })

  it('stays put with no input', () => {
    const s: LandState = { x: 1, z: 2, vx: 0, vz: 0, heading: 0, grounded: true }
    for (let i = 0; i < 30; i++) stepLand(s, { ix: 0, iz: 0, dt: 1 / 60, baseSpeed: 3 }, garden)
    expect(s.x).toBeCloseTo(1)
    expect(s.z).toBeCloseTo(2)
  })

  it('meadow feels faster than the garden for the same input', () => {
    const a: LandState = { x: 0, z: 0, vx: 0, vz: 0, heading: 0, grounded: true }
    const b: LandState = { x: 0, z: 0, vx: 0, vz: 0, heading: 0, grounded: true }
    for (let i = 0; i < 60; i++) {
      stepLand(a, { ix: 0, iz: 1, dt: 1 / 60, baseSpeed: 3 }, garden)
      stepLand(b, { ix: 0, iz: 1, dt: 1 / 60, baseSpeed: 3 }, ENVIRONMENTS.meadow.movement)
    }
    expect(b.z).toBeGreaterThan(a.z)
  })
})

describe('beyond underwater movement', () => {
  it('swims in full 3D with momentum', () => {
    const s = createUnderwaterState(0, -10, 0)
    for (let i = 0; i < 60; i++) stepUnderwater(s, { ix: 0, iz: 1, iy: 1, dt: 1 / 60 }, underwater)
    expect(s.z).toBeGreaterThan(0.2)
    expect(s.y).toBeGreaterThan(-10) // the ascend input lifts him
  })

  it('resists and settles toward a calm depth', () => {
    const s = createUnderwaterState(0, -20, 0)
    for (let i = 0; i < 1800; i++) stepUnderwater(s, { ix: 0, iz: 0, iy: 0, dt: 1 / 60 }, underwater)
    expect(s.y).toBeCloseTo(-8, 0) // NEUTRAL_DEPTH
    expect(Math.abs(s.vy)).toBeLessThan(0.1)
  })

  it('can be clamped inside the pond volume', () => {
    const s = createUnderwaterState(0, -5, 0)
    s.x = 999
    s.y = -999
    clampUnderwater(s, 0, 0, 16, -38)
    expect(Math.hypot(s.x, s.z)).toBeLessThanOrEqual(16)
    expect(s.y).toBeGreaterThanOrEqual(-38)
  })

  it('reports depth below the surface', () => {
    const s = createUnderwaterState(0, -8, 0)
    expect(depthBelow(s, 2.5)).toBeCloseTo(10.5)
  })
})
