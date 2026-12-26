import { describe, expect, it } from 'vitest'
import { faceToward, holdForKiss } from '../../src/game/kissMotion'

describe('holdForKiss', () => {
  it('stops horizontal velocity immediately while a kiss cue is active', () => {
    const v = { vx: 3.2, vz: -1.4 }
    holdForKiss(true, v)
    expect(v).toEqual({ vx: 0, vz: 0 })
  })

  it('leaves velocity alone outside a cue', () => {
    const v = { vx: 3.2, vz: -1.4 }
    holdForKiss(false, v)
    expect(v).toEqual({ vx: 3.2, vz: -1.4 })
  })
})

describe('faceToward', () => {
  it('returns the heading toward a target', () => {
    expect(faceToward(0, 0, 0, 2, 1)).toBeCloseTo(0)
    expect(faceToward(0, 0, 2, 0, 1)).toBeCloseTo(Math.PI / 2)
  })

  it('falls back when the target sits on the same spot', () => {
    expect(faceToward(1, 1, 1, 1, 0.7)).toBe(0.7)
  })
})
