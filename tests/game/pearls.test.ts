import { describe, expect, it } from 'vitest'
import { COLLECTIBLE_ENTRIES, OCEAN_BIOME_ENTRIES, POI_DEFS } from '../../src/game/journal'
import { PEARL_IDS, PEARL_SPOTS, collectedPearlCount, isPearlId } from '../../src/game/pearls'
import { migrateSave } from '../../src/game/save'
import { useGameStore } from '../../src/store'
import { OCEAN_BIOMES, OCEAN_LANDMARKS } from '../../src/world/ocean'
import { waterAt } from '../../src/world/water'

describe('underwater pearls and discoveries (Phase 5d & 5f)', () => {
  it('places every island and ocean pearl inside its divable water volume and registers matching journal entries', () => {
    expect(PEARL_SPOTS.length).toBe(10)
    const collectibleIds = new Set(COLLECTIBLE_ENTRIES.map((e) => e.id))
    expect(collectibleIds.has('collect-first-pearl')).toBe(true)
    expect(collectibleIds.has('collect-all-pearls')).toBe(true)

    for (const p of PEARL_SPOTS) {
      expect(isPearlId(p.id)).toBe(true)
      expect(collectibleIds.has(p.id), `journal entry for ${p.id}`).toBe(true)
      const w = waterAt(p.at[0], p.at[1])
      expect(w.inVolume, `${p.id} in water`).toBe(true)
      expect(w.volumeId, `${p.id} volumeId`).toBe(p.volumeId)
      expect(w.depth, `${p.id} depth`).toBeGreaterThan(0.5)
    }

    const poiIds = new Set(POI_DEFS.map((p) => p.id))
    for (const id of [
      'poi-sunken-rowboat',
      'poi-pearl-bed',
      'poi-frog-hole-nook',
      'poi-crystal-shallows',
      'poi-hidden-passage',
      ...OCEAN_LANDMARKS.map((l) => l.id),
    ]) {
      expect(poiIds.has(id), `underwater POI ${id}`).toBe(true)
    }

    expect(OCEAN_BIOME_ENTRIES.length).toBe(OCEAN_BIOMES.length)
    for (const biome of OCEAN_BIOMES) {
      expect(PEARL_SPOTS.some((p) => p.volumeId === biome.id), `pearl in ${biome.id}`).toBe(true)
    }
  })

  it('persists collected pearls in SaveData.collectedIds without duplicates and migrates cleanly', () => {
    useGameStore.getState().reset()
    expect(collectedPearlCount(useGameStore.getState().collectedIds)).toBe(0)

    expect(useGameStore.getState().collectItem(PEARL_IDS[0])).toBe(true)
    expect(useGameStore.getState().collectItem(PEARL_IDS[0])).toBe(false)
    expect(collectedPearlCount(useGameStore.getState().collectedIds)).toBe(1)

    const migrated = migrateSave({ collectedIds: [...PEARL_IDS] }, 3)
    expect(collectedPearlCount(migrated.collectedIds)).toBe(PEARL_IDS.length)

    useGameStore.getState().reset()
  })
})
