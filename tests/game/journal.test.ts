import { describe, expect, it } from 'vitest'
import { COLLECTIBLE_ENTRIES, CREATURE_ENTRIES, OCEAN_BIOME_ENTRIES, POI_DEFS, countDiscovered, journalIdForCreature } from '../../src/game/journal'
import { CREATURE_DEFS } from '../../src/game/creatures'
import { biomeAt } from '../../src/world/layout'
import { inOcean } from '../../src/world/ocean'
import { WATER_VOLUMES } from '../../src/world/water'

describe('journal definitions', () => {
  it('every creature kind in the world has a journal entry', () => {
    const entryIds = CREATURE_ENTRIES.map((e) => e.id)
    for (const def of CREATURE_DEFS) expect(entryIds).toContain(journalIdForCreature(def.kind))
  })

  it('entry and POI ids are unique and POIs sit on the island or ocean biomes', () => {
    const ids = [
      ...CREATURE_ENTRIES.map((e) => e.id),
      ...OCEAN_BIOME_ENTRIES.map((e) => e.id),
      ...POI_DEFS.map((e) => e.id),
      ...COLLECTIBLE_ENTRIES.map((e) => e.id),
    ]
    expect(new Set(ids).size).toBe(ids.length)
    for (const poi of POI_DEFS) {
      // on the home island, a Phase-4 biome disc, or a Phase-5 deep ocean biome
      expect(Math.hypot(poi.at[0], poi.at[1]) < 75 || biomeAt(poi.at[0], poi.at[1]) !== null || inOcean(poi.at[0], poi.at[1])).toBe(true)
      expect(poi.radius).toBeGreaterThan(0)
    }
  })

  it('countDiscovered counts only listed ids', () => {
    expect(countDiscovered(['a', 'x', 'b'], ['a', 'b', 'c'])).toBe(2)
    expect(countDiscovered([], ['a'])).toBe(0)
  })

  it('every discovery declared on WATER_VOLUMES matches a real journal entry', () => {
    const valid = new Set([
      ...CREATURE_ENTRIES.map((e) => e.id),
      ...OCEAN_BIOME_ENTRIES.map((e) => e.id),
      ...POI_DEFS.map((e) => e.id),
      ...COLLECTIBLE_ENTRIES.map((e) => e.id),
    ])
    for (const vol of WATER_VOLUMES) {
      for (const id of vol.discoveries) {
        expect(valid.has(id), `${vol.id} discovery '${id}' exists in journal`).toBe(true)
      }
    }
  })
})
