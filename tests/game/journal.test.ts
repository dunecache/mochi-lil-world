import { describe, expect, it } from 'vitest'
import { COLLECTIBLE_ENTRIES, CREATURE_ENTRIES, POI_DEFS, countDiscovered, journalIdForCreature } from '../../src/game/journal'
import { CREATURE_DEFS } from '../../src/game/creatures'
import { biomeAt } from '../../src/world/layout'

describe('journal definitions', () => {
  it('every creature kind in the world has a journal entry', () => {
    const entryIds = CREATURE_ENTRIES.map((e) => e.id)
    for (const def of CREATURE_DEFS) expect(entryIds).toContain(journalIdForCreature(def.kind))
  })

  it('entry and POI ids are unique and POIs sit on the island', () => {
    const ids = [...CREATURE_ENTRIES.map((e) => e.id), ...POI_DEFS.map((e) => e.id), ...COLLECTIBLE_ENTRIES.map((e) => e.id)]
    expect(new Set(ids).size).toBe(ids.length)
    for (const poi of POI_DEFS) {
      // on the home island, or on a Phase-4 biome disc
      expect(Math.hypot(poi.at[0], poi.at[1]) < 75 || biomeAt(poi.at[0], poi.at[1]) !== null).toBe(true)
      expect(poi.radius).toBeGreaterThan(0)
    }
  })

  it('countDiscovered counts only listed ids', () => {
    expect(countDiscovered(['a', 'x', 'b'], ['a', 'b', 'c'])).toBe(2)
    expect(countDiscovered([], ['a'])).toBe(0)
  })
})
