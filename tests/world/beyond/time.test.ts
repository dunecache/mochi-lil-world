import { describe, expect, it } from 'vitest'
import { phaseAt, phaseLabel, bioluminescence, weatherEffects } from '../../../src/world/beyond/time'

describe('beyond time', () => {
  it('assigns phases through the day', () => {
    expect(phaseAt(0.1)).toBe('morning')
    expect(phaseAt(0.4)).toBe('afternoon')
    expect(phaseAt(0.6)).toBe('evening')
    expect(phaseAt(0.9)).toBe('night')
  })

  it('wraps around midnight', () => {
    expect(phaseAt(-0.1)).toBe('night')
    expect(phaseAt(1.05)).toBe('morning')
  })

  it('labels phases', () => {
    expect(phaseLabel(0.1)).toBe('morning')
    expect(phaseLabel(0.9)).toBe('night')
  })

  it('bioluminescence peaks at night and bottoms at noon', () => {
    expect(bioluminescence(0)).toBeCloseTo(1) // midnight
    expect(bioluminescence(0.5)).toBeCloseTo(0) // noon
  })

  it('rain boosts puddles, currents and creatures', () => {
    const clear = weatherEffects('clear')
    const rain = weatherEffects('rain')
    expect(rain.puddleScale).toBeGreaterThan(clear.puddleScale)
    expect(rain.currentBoost).toBeGreaterThan(1)
    expect(rain.creatureBoost).toBeGreaterThan(1)
  })
})
