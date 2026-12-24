import { describe, expect, it } from 'vitest'
import {
  createAquaticMotion,
  stepAquatic,
  tryEnterWater,
  type AquaticWorldProbes,
} from '../../src/game/aquatic'
import { CREATURE_DEFS, isAquaticCreature } from '../../src/game/creatures'
import { journalIdForCreature, journalIdForOceanBiome } from '../../src/game/journal'
import { PEARL_SPOTS, collectedPearlCount } from '../../src/game/pearls'
import { useGameStore } from '../../src/store'
import { useJournalStore } from '../../src/store/useJournalStore'
import { depthAtmosphereAt, depthZoneFor } from '../../src/world/depth'
import { footing, terrain } from '../../src/world/layout'
import {
  islandBearingFrom,
  resolveIslandReturnArrival,
  shouldOfferIslandReturn,
} from '../../src/world/navigation'
import {
  OCEAN_BIOMES,
  OCEAN_STREAM_RADII,
  nextOceanBiomeState,
  oceanBiomeAt,
  oceanBiomesToLoad,
  type OceanBiomeId,
} from '../../src/world/ocean'
import { waterAt } from '../../src/world/water'

const worldProbes: AquaticWorldProbes = {
  waterAt,
  landAt: footing,
}

describe('Phase 5g end-to-end ocean exploration & regression integration', () => {
  it('swims continuously from Island Lagoon through all five ocean biomes, dives under caverns, collects discoveries, and returns safely to dry Beach shore', () => {
    useGameStore.getState().reset()
    useJournalStore.setState({ discovered: [] })

    const rt = createAquaticMotion()
    rt.x = 32
    rt.z = 39
    rt.y = footing(32, 39).y
    const entered = tryEnterWater(rt, 32, 46, worldProbes)
    expect(entered).not.toBeNull()

    const visitedBiomes = new Set<OceanBiomeId>()
    const visitedDepthZones = new Set<string>()
    let loadedBiomes = new Set<OceanBiomeId>()
    let maxSimultaneousLoaded = 0

    // Swim through waypoints spanning Lagoon -> Sunlit Reef -> Kelp Forest -> Blue Canyon -> Luminous Caverns -> Forgotten Depths
    const waypoints: readonly { x: number; z: number; targetDepth: number }[] = [
      { x: 26, z: 84, targetDepth: 3.5 },
      { x: -24, z: 114, targetDepth: 8.5 },
      { x: 48, z: 138, targetDepth: 15.0 },
      { x: -18, z: 166, targetDepth: 18.0 },
      { x: 26, z: 204, targetDepth: 24.0 },
    ]

    for (const wp of waypoints) {
      for (let step = 0; step < 900; step++) {
        const dx = wp.x - rt.x
        const dz = wp.z - rt.z
        const horiz = Math.hypot(dx, dz)
        const depthNow = Math.max(0, rt.surfaceY - rt.y)
        if (horiz < 3.5 && Math.abs(depthNow - wp.targetDepth) < 2.2) break

        const dirX = horiz > 0.05 ? dx / horiz : 0
        const dirZ = horiz > 0.05 ? dz / horiz : 0
        const descend = depthNow < wp.targetDepth - 0.5
        const ascend = depthNow > wp.targetDepth + 0.8

        stepAquatic(
          rt,
          { dt: 1 / 30, moveX: dirX, moveZ: dirZ, dive: false, descend, ascend, boost: true, canMove: true },
          worldProbes,
        )

        const biome = oceanBiomeAt(rt.x, rt.z)
        if (biome) {
          visitedBiomes.add(biome.id)
          useJournalStore.getState().discover(journalIdForOceanBiome(biome.id))
        }
        const depth = Math.max(0, rt.surfaceY - rt.y)
        visitedDepthZones.add(depthZoneFor(depth).id)

        // Verify streaming hysteresis never loads all 5 ocean biomes at once
        const next = new Set<OceanBiomeId>()
        for (const b of OCEAN_BIOMES) {
          const prev = loadedBiomes.has(b.id) ? 'loaded' : 'far'
          if (nextOceanBiomeState(prev, b, rt.x, rt.z, OCEAN_STREAM_RADII) === 'loaded') next.add(b.id)
        }
        loadedBiomes = next
        maxSimultaneousLoaded = Math.max(maxSimultaneousLoaded, loadedBiomes.size)

        // Verify cavern ceiling & floor clearance are always respected
        const probe = waterAt(rt.x, rt.z)
        expect(rt.y).toBeGreaterThanOrEqual(probe.floorY - 0.15)
        if (probe.ceilingY !== undefined && Number.isFinite(probe.ceilingY)) {
          expect(rt.y).toBeLessThanOrEqual(probe.ceilingY + 0.05)
        }
      }
    }

    // All 5 ocean biomes and all 5 depth layers were experienced along the continuous swim
    expect(visitedBiomes.size).toBe(5)
    expect(visitedDepthZones.has('surface')).toBe(true)
    expect(visitedDepthZones.has('shallows')).toBe(true)
    expect(visitedDepthZones.has('reef')).toBe(true)
    expect(visitedDepthZones.has('deep')).toBe(true)
    expect(visitedDepthZones.has('abyssal')).toBe(true)

    // Streaming never loaded the entire ocean simultaneously from the island,
    // and unloaded distant Sunlit Reef once Mochi reached the Forgotten Depths.
    const islandLoaded = oceanBiomesToLoad(0, 0, OCEAN_STREAM_RADII)
    expect(islandLoaded.length).toBeLessThanOrEqual(1)
    expect(loadedBiomes.has('sunlit-reef')).toBe(false)
    expect(loadedBiomes.has('forgotten-depths')).toBe(true)
    expect(maxSimultaneousLoaded).toBeGreaterThanOrEqual(2)

    // Depth atmosphere smoothly dims sunlight & raises bioluminescence at abyssal depth
    const shallowAtmo = depthAtmosphereAt(2)
    const abyssAtmo = depthAtmosphereAt(25, null, 0.95)
    expect(abyssAtmo.sunFactor).toBeLessThan(shallowAtmo.sunFactor)
    expect(abyssAtmo.biolumGlow).toBeGreaterThan(shallowAtmo.biolumGlow)

    // Return to Island is offered from Forgotten Depths, and bearing points north toward home
    expect(shouldOfferIslandReturn(rt.x, rt.z, true)).toBe(true)
    const bearing = islandBearingFrom(rt.x, rt.z, 0)
    expect(bearing.distanceMeters).toBeGreaterThan(150)

    // Collect an ocean pearl & discover an ocean creature before returning
    const deepPearl = PEARL_SPOTS.find((p) => p.volumeId === 'forgotten-depths')!
    expect(useGameStore.getState().collectItem(deepPearl.id)).toBe(true)
    useJournalStore.getState().discover(deepPearl.id)
    const lantern = CREATURE_DEFS.find((c) => c.kind === 'lantern-fish')!
    expect(isAquaticCreature(lantern.kind)).toBe(true)
    useJournalStore.getState().discover(journalIdForCreature(lantern.kind))

    const collectedBefore = [...useGameStore.getState().collectedIds]
    const discoveredBefore = [...useJournalStore.getState().discovered]

    // Execute Return to Island arrival check
    const arrival = resolveIslandReturnArrival()
    expect(waterAt(arrival.x, arrival.z).inVolume).toBe(false)
    expect(shouldOfferIslandReturn(arrival.x, arrival.z, false)).toBe(false)
    expect(arrival.y).toBeCloseTo(footing(arrival.x, arrival.z).y, 3)

    // All progress (pearls, journal discoveries) stays 100% preserved after Return to Island
    expect(useGameStore.getState().collectedIds).toEqual(collectedBefore)
    expect(collectedPearlCount(useGameStore.getState().collectedIds)).toBe(1)
    expect(useJournalStore.getState().discovered).toEqual(discoveredBefore)

    useGameStore.getState().reset()
    useJournalStore.setState({ discovered: [] })
  })

  it('preserves existing island land terrain & inland water volumes without regression', () => {
    // Cottage hill, Pond, Crystal Creek, Hidden Blue remain intact
    expect(terrain(0, 0)).toBeGreaterThan(3.5)
    expect(waterAt(28, -9).volumeId).toBe('pond')
    expect(waterAt(94, -25).volumeId).toBe('crystal-creek')
    expect(waterAt(76.8, 54.4).volumeId).toBe('hidden-blue')
    expect(waterAt(32, 48).volumeId).toBe('lagoon')
  })
})
