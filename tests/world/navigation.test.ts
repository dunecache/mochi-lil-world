import { describe, expect, it } from 'vitest'
import { createAquaticMotion, stepAquatic, type AquaticWorldProbes } from '../../src/game/aquatic'
import { useGameStore } from '../../src/store'
import { useJournalStore } from '../../src/store/useJournalStore'
import { footing } from '../../src/world/layout'
import {
  ISLAND_BEACON,
  islandBearingFrom,
  resolveIslandReturnArrival,
  shouldOfferIslandReturn,
} from '../../src/world/navigation'
import { OCEAN_BIOMES } from '../../src/world/ocean'
import { useIslandStore } from '../../src/world/useIslandStore'
import { waterAt } from '../../src/world/water'

const probes: AquaticWorldProbes = { waterAt, landAt: footing }

describe('Return to Island & ocean navigation', () => {
  it('resolves a safe, dry, non-submerged Beach arrival point', () => {
    const arrival = resolveIslandReturnArrival()
    const land = footing(arrival.x, arrival.z)
    const water = waterAt(arrival.x, arrival.z)
    expect(land.ok).toBe(true)
    expect(arrival.y).toBeCloseTo(land.y, 4)
    expect(water.inVolume).toBe(false)
  })

  it('offers Return to Island contextually in open ocean and all five biomes, but never on land or inland pond', () => {
    expect(shouldOfferIslandReturn(30.5, 34.5, 'Grounded')).toBe(false)
    expect(shouldOfferIslandReturn(28.4, -9, 'SurfaceSwimming')).toBe(false)
    expect(shouldOfferIslandReturn(28.4, -9, 'UnderwaterSwimming')).toBe(false)

    for (const biome of OCEAN_BIOMES) {
      expect(shouldOfferIslandReturn(biome.center[0], biome.center[1], 'SurfaceSwimming')).toBe(true)
      expect(shouldOfferIslandReturn(biome.center[0], biome.center[1], 'UnderwaterSwimming')).toBe(true)
    }
  })

  it('computes accurate distance and relative bearing back toward Mochi’s Island', () => {
    // Directly south of the island beacon: world bearing is due north (PI rad).
    const south = islandBearingFrom(ISLAND_BEACON[0], ISLAND_BEACON[1] + 100, 0)
    expect(south.distanceMeters).toBe(100)
    // With cameraYaw = 0, camera forward is PI (due north), so island is straight ahead (~0 deg).
    expect(Math.abs(south.screenDegrees)).toBeLessThan(1)

    // Turning camera 90 degrees right puts the island to the left (~90 deg).
    const turned = islandBearingFrom(ISLAND_BEACON[0], ISLAND_BEACON[1] + 100, Math.PI / 2)
    expect(Math.abs(Math.abs(turned.screenDegrees) - 90)).toBeLessThan(1)
  })

  it('supports natural swim-back from Sunlit Reef through Lagoon onto valid dry Beach shore', () => {
    const m = createAquaticMotion(28, -0.22, 68, Math.PI)
    const w0 = waterAt(m.x, m.z)
    expect(w0.volumeId).toBe('sunlit-reef')
    m.state = 'SurfaceSwimming'
    m.volumeId = w0.volumeId
    m.surfaceY = w0.surfaceY
    m.floorY = w0.floorY
    m.waterTime = 2

    const target = resolveIslandReturnArrival()
    for (let i = 0; i < 1200 && m.state !== 'Grounded'; i++) {
      const dx = target.x - m.x
      const dz = target.z - m.z
      const d = Math.hypot(dx, dz) || 1
      stepAquatic(
        m,
        { dt: 1 / 60, moveX: dx / d, moveZ: dz / d, dive: false, descend: false, ascend: false, boost: true, canMove: true },
        probes,
      )
    }
    expect(m.state).toBe('Grounded')
    expect(footing(m.x, m.z).ok).toBe(true)
  })

  it('preserves collected items, berries, stars, and journal discoveries across Return to Island', () => {
    useGameStore.getState().collectItem('pearl-lagoon')
    useGameStore.getState().collectBerry()
    useJournalStore.getState().discover('pearl-lagoon')

    const beforeCollected = [...useGameStore.getState().collectedIds]
    const beforeInventory = useGameStore.getState().inventory
    const beforeDiscovered = [...useJournalStore.getState().discovered]

    const island = useIslandStore.getState()
    island.setAquatic('UnderwaterSwimming')
    island.setDepth(24, 'abyssal')
    island.setOceanNav('forgotten-depths', true)
    island.requestReturnToIsland()
    expect(useIslandStore.getState().returningToIsland).toBe(true)

    island.completeReturnToIsland()
    const afterIsland = useIslandStore.getState()
    expect(afterIsland.returningToIsland).toBe(false)
    expect(afterIsland.aquatic).toBe('Grounded')
    expect(afterIsland.depthMeters).toBe(0)
    expect(afterIsland.oceanBiome).toBeNull()
    expect(afterIsland.canReturnToIsland).toBe(false)

    expect(useGameStore.getState().collectedIds).toEqual(beforeCollected)
    expect(useGameStore.getState().inventory).toBe(beforeInventory)
    expect(useJournalStore.getState().discovered).toEqual(beforeDiscovered)
  })
})
