import { describe, expect, it } from 'vitest'
import { HER_REST, isHerResting } from '../../src/world/herRest'

const door = { x: HER_REST[0], z: HER_REST[2] }

describe('isHerResting', () => {
  it('rests when Mochi is at the cottage door and she is at her spot', () => {
    expect(isHerResting({ px: door.x, pz: door.z, hx: door.x, hz: door.z, carry: false })).toBe(true)
  })

  it('walks to her spot when Mochi is at the door even if follow left her outside the radius', () => {
    expect(isHerResting({ px: 0, pz: -1.55, hx: 2, hz: -3, carry: false })).toBe(true)
  })

  it('keeps following away from the cottage or behind it', () => {
    expect(isHerResting({ px: 0, pz: 3, hx: 0, hz: 3, carry: false })).toBe(false)
    expect(isHerResting({ px: 0, pz: 0.5, hx: 0, hz: 0.5, carry: false })).toBe(false)
    expect(isHerResting({ px: 2.5, pz: -7.5, hx: 2.5, hz: -8.5, carry: false })).toBe(false)
  })

  it('never rests while carried', () => {
    expect(isHerResting({ px: door.x, pz: door.z, hx: door.x, hz: door.z, carry: true })).toBe(false)
  })
})
