import { describe, expect, it } from 'vitest'
import { REGIONS, nextStreamState, regionAt, regionsToLoad, shouldUnload } from '../../src/world/regions'
import { ZONES } from '../../src/world/layout'

describe('regions', () => {
  it('every built zone is a region and every region id is unique', () => {
    const ids = REGIONS.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length)
    for (const z of ZONES) expect(ids).toContain(z.id)
  })

  it('regionAt finds the garden at its spawn area and null far out at sea', () => {
    expect(regionAt(0.7, 32.4)?.id).toBe('garden')
    expect(regionAt(200, 200)).toBeNull()
  })

  it('loads nearby built regions plus neighbours, never planned ones', () => {
    const loaded = regionsToLoad(0.7, 32.4).map((r) => r.id)
    expect(loaded).toContain('garden')
    expect(loaded).toContain('cottage') // neighbour of garden
    for (const id of loaded) expect(REGIONS.find((r) => r.id === id)?.built).toBe(true)
  })

  it('stream state has hysteresis: no thrash inside the band', () => {
    // Loaded stays loaded until well past the load radius...
    expect(nextStreamState('loaded', 100)).toBe('loaded')
    expect(nextStreamState('loaded', 130)).toBe('far')
    // ...and far stays far until well inside it.
    expect(nextStreamState('far', 100)).toBe('far')
    expect(nextStreamState('far', 80)).toBe('loaded')
  })

  it('unloads only beyond the unload radius', () => {
    expect(shouldUnload('garden', 0.7, 32.4)).toBe(false)
    expect(shouldUnload('garden', 200, 200)).toBe(true)
  })
})
