import { beforeEach, describe, expect, it } from 'vitest'
import { useBeyondStore } from '../../../src/world/beyond/store'

const s = () => useBeyondStore.getState()

describe('beyond store', () => {
  beforeEach(() => {
    s().reset()
  })

  it('starts in the garden on the surface', () => {
    expect(s().environment).toBe('garden')
    expect(s().region).toBe('garden')
    expect(s().discoveredRegions).toContain('garden')
  })

  it('diving turns the world into the Hidden Blue and logs a discovery', () => {
    s().dive()
    expect(s().environment).toBe('underwater')
    expect(s().region).toBe('hiddenBlue')
    expect(s().discoveredRegions).toContain('hiddenBlue')
    expect(Object.keys(s().journal.entries)).toContain('hiddenBlue')
  })

  it('surfacing returns to the garden', () => {
    s().dive()
    s().surface()
    expect(s().environment).toBe('garden')
    expect(s().region).toBe('garden')
  })

  it('setRegion switches environment and marks the region discovered', () => {
    s().setRegion('meadow')
    expect(s().region).toBe('meadow')
    expect(s().environment).toBe('meadow')
    expect(s().discoveredRegions).toContain('meadow')
  })

  it('records discoveries without duplicating', () => {
    s().discover({ kind: 'curio', id: 'cup', name: 'Cup', note: 'x', at: [0, 0, 0] })
    s().discover({ kind: 'curio', id: 'cup', name: 'Cup2', note: 'y', at: [0, 0, 0] })
    expect(Object.keys(s().journal.entries)).toHaveLength(1)
  })

  it('advances time on a day cycle and toggles weather', () => {
    const before = s().time01
    s().advanceTime(0.1)
    expect(s().time01).toBeCloseTo((before + 0.1) % 1, 5)
    s().setWeather('rain')
    expect(s().weather).toBe('rain')
  })
})
