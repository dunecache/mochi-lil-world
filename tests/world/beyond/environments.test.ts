import { describe, expect, it } from 'vitest'
import {
  ENVIRONMENTS,
  environmentForZone,
  cameraFor,
  lightingFor,
  profileFor,
  speedMultiplierForZone,
} from '../../../src/world/beyond/environments'

describe('beyond environments', () => {
  it('has every environment id profiled', () => {
    for (const id of Object.keys(ENVIRONMENTS) as (keyof typeof ENVIRONMENTS)[]) {
      expect(ENVIRONMENTS[id].movement).toBeDefined()
      expect(ENVIRONMENTS[id].camera).toBeDefined()
      expect(ENVIRONMENTS[id].lighting).toBeDefined()
    }
  })

  it('underwater is the only location flagged threeD', () => {
    expect(ENVIRONMENTS.underwater.movement.threeD).toBe(true)
    expect(ENVIRONMENTS.garden.movement.threeD).toBe(false)
    expect(ENVIRONMENTS.forest.movement.threeD).toBe(false)
  })

  it('maps postcard zones to environments', () => {
    expect(environmentForZone('meadow')).toBe('meadow')
    expect(environmentForZone('grove')).toBe('forest')
    expect(environmentForZone('pond')).toBe('creek')
    expect(environmentForZone('strawberry')).toBe('garden')
    expect(environmentForZone('cottage')).toBe('garden')
    expect(environmentForZone('beach')).toBe('garden')
  })

  it('speed multipliers follow the brief', () => {
    expect(speedMultiplierForZone('garden')).toBeCloseTo(1)
    expect(speedMultiplierForZone('meadow')).toBeCloseTo(1.15)
    expect(speedMultiplierForZone('grove')).toBeCloseTo(0.85)
    expect(speedMultiplierForZone('pond')).toBeCloseTo(1)
  })

  it('surfaces profile/camera/lighting helpers', () => {
    expect(profileFor('forest').speed).toBe(0.85)
    expect(cameraFor('underwater').fov).toBe(55)
    expect(cameraFor('meadow').distance).toBeGreaterThan(cameraFor('garden').distance)
    expect(lightingFor('underwater').ambient).toBeLessThan(lightingFor('garden').ambient)
  })
})
