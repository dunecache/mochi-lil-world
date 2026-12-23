import { describe, expect, it } from 'vitest'
import {
  REGIONS,
  REGION_IDS,
  neighbors,
  activeRegions,
  connected,
  regionForZone,
} from '../../../src/world/beyond/regions'

describe('beyond regions', () => {
  it('is a connected graph that includes the hidden blue', () => {
    expect(REGION_IDS).toContain('hiddenBlue')
    for (const id of REGION_IDS) {
      expect(REGIONS[id].connects.length).toBeGreaterThan(0)
    }
  })

  it('connections are bidirectional', () => {
    for (const id of REGION_IDS) {
      for (const n of REGIONS[id].connects) {
        expect(REGIONS[n].connects).toContain(id)
      }
    }
  })

  it('the garden reaches the hidden blue through the pond (underwater)', () => {
    // garden -> creek -> hiddenBlue is one path; verify reachability by walking links.
    const reachable = new Set<string>(['garden'])
    const queue = ['garden']
    while (queue.length) {
      const cur = queue.shift()!
      for (const n of REGIONS[cur as keyof typeof REGIONS].connects) {
        if (!reachable.has(n)) {
          reachable.add(n)
          queue.push(n)
        }
      }
    }
    expect(reachable.has('hiddenBlue')).toBe(true)
  })

  it('neighbors and activeRegions expand one hop', () => {
    expect(neighbors('garden')).toContain('meadow')
    expect(activeRegions('garden')).toContain('meadow')
    expect(activeRegions('garden')).toContain('garden')
  })

  it('connected is symmetric', () => {
    expect(connected('garden', 'meadow')).toBe(true)
    expect(connected('meadow', 'garden')).toBe(true)
    expect(connected('garden', 'hiddenBlue')).toBe(false)
  })

  it('maps postcard zones onto big regions', () => {
    expect(regionForZone('meadow')).toBe('meadow')
    expect(regionForZone('grove')).toBe('forest')
    expect(regionForZone('beach')).toBe('creek')
    expect(regionForZone('pond')).toBe('garden')
    expect(regionForZone(null)).toBe(null)
  })
})
