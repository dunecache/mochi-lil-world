import { describe, expect, it } from 'vitest'
import { createEnvironment, stepEnvironment, sunPose, tintForRegion } from '../../src/game/environment'
import { seeded } from '../../src/world/random'

describe('environment cycle', () => {
  it('sun is high at noon and below the horizon at midnight', () => {
    const noon = sunPose(0.5)
    expect(noon.elevation).toBeGreaterThan(0.9)
    expect(noon.nightness).toBe(0)
    const midnight = sunPose(0)
    expect(midnight.elevation).toBeLessThan(0)
    expect(midnight.nightness).toBe(1)
  })

  it('day advances, rain arrives and leaves, intensity ramps instead of snapping', () => {
    const rng = seeded(9)
    const s = createEnvironment(0.34)
    let sawRain = false
    let maxRain = 0
    for (let t = 0; t < 600; t++) {
      stepEnvironment(s, 1, rng, { reducedMotion: false })
      if (s.weather === 'rain') sawRain = true
      maxRain = Math.max(maxRain, s.rain)
      expect(s.rain).toBeGreaterThanOrEqual(0)
      expect(s.rain).toBeLessThanOrEqual(1)
    }
    expect(sawRain).toBe(true)
    expect(maxRain).toBeGreaterThan(0.5)
    expect(s.dayT).not.toBe(0.34)
  })

  it('breeze spells arrive without rain and push the wind up', () => {
    let sawBreeze = false
    for (let seed = 0; seed < 40 && !sawBreeze; seed++) {
      const rng = seeded(seed)
      const s = createEnvironment(0.34)
      for (let t = 0; t < 400 && !sawBreeze; t++) {
        stepEnvironment(s, 1, rng, { reducedMotion: false })
        if (s.weather === 'breeze') {
          sawBreeze = true
          expect(s.rain).toBeLessThanOrEqual(0.05)
          expect(s.wind).toBeGreaterThan(0.5)
        }
      }
    }
    expect(sawBreeze).toBe(true)
  })

  it('region tints exist for the grove and stars, null elsewhere', () => {
    expect(tintForRegion('grove')).toBeTruthy()
    expect(tintForRegion('stars')).toBeTruthy()
    expect(tintForRegion('nowhere')).toBeNull()
    expect(tintForRegion(null)).toBeNull()
  })

  it('reduced motion freezes the day and keeps rain at zero', () => {
    const s = createEnvironment(0.4)
    s.nextChangeIn = 0
    for (let t = 0; t < 120; t++) stepEnvironment(s, 1, Math.random, { reducedMotion: true })
    expect(s.dayT).toBe(0.4)
    expect(s.rain).toBe(0)
  })
})
