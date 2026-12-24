import { describe, expect, it } from 'vitest'
import {
  OCEAN_BIOMES,
  OCEAN_LANDMARKS,
  inOcean,
  nextOceanBiomeState,
  oceanBiomeAt,
  oceanBiomeById,
  oceanBiomesToLoad,
  oceanCeilingAt,
  oceanFloorAt,
} from '../../src/world/ocean'
import { buildKelpFrondGeometry, buildOceanBiomeChunk, disposeOceanBiomeChunk } from '../../src/world/oceanMeshes'
import { LAGOON_BASIN, waterAt } from '../../src/world/water'

const triCount = (geo: { index: { count: number } | null; attributes: { position: { count: number } } } | null) =>
  geo ? (geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3) : 0

describe('ocean geography & five streamed biomes', () => {
  it('defines five distinct ocean biomes with progressive vertical depth ranges', () => {
    expect(OCEAN_BIOMES.map((b) => b.id)).toEqual([
      'sunlit-reef',
      'kelp-forest',
      'blue-canyon',
      'luminous-caverns',
      'forgotten-depths',
    ])
    expect(OCEAN_LANDMARKS.length).toBe(10)

    const centerFloors = OCEAN_BIOMES.map((b) => oceanFloorAt(b.center[0], b.center[1]))
    // Sunlit Reef is shallowest, Forgotten Depths is deepest.
    expect(centerFloors[0]).toBeGreaterThan(-10.5)
    expect(centerFloors[0]).toBeLessThan(-3.5)
    expect(centerFloors[4]).toBeLessThan(-28)

    // Blue Canyon has dramatic vertical relief between rim and rift trench.
    const canyon = oceanBiomeById['blue-canyon'].center
    const riftFloor = oceanFloorAt(canyon[0], canyon[1])
    const rimFloor = oceanFloorAt(canyon[0] + 19, canyon[1])
    expect(rimFloor - riftFloor).toBeGreaterThan(8)
  })

  it('connects Lagoon seamlessly into Sunlit Reef and across all five ocean biomes without gaps', () => {
    const waypoints: readonly [number, number][] = [
      LAGOON_BASIN,
      oceanBiomeById['sunlit-reef'].center,
      oceanBiomeById['kelp-forest'].center,
      oceanBiomeById['luminous-caverns'].center,
      oceanBiomeById['forgotten-depths'].center,
      oceanBiomeById['blue-canyon'].center,
      oceanBiomeById['sunlit-reef'].center,
    ]
    for (let seg = 0; seg < waypoints.length - 1; seg++) {
      const [ax, az] = waypoints[seg]
      const [bx, bz] = waypoints[seg + 1]
      for (let i = 0; i <= 24; i++) {
        const t = i / 24
        const x = ax + (bx - ax) * t
        const z = az + (bz - az) * t
        const w = waterAt(x, z)
        expect(w.inVolume, `segment ${seg} step ${i} at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(true)
        expect(w.depth).toBeGreaterThan(1.2)
      }
    }
    // Swimming straight out from Beach / Sea Edge reaches Sunlit Reef with zero invisible walls.
    const beachWaypoints: readonly [number, number][] = [
      [48, 25],
      [49, 36],
      [44, 52],
      oceanBiomeById['sunlit-reef'].center,
    ]
    for (let seg = 0; seg < beachWaypoints.length - 1; seg++) {
      const [ax, az] = beachWaypoints[seg]
      const [bx, bz] = beachWaypoints[seg + 1]
      for (let i = 0; i <= 16; i++) {
        const t = i / 16
        const x = ax + (bx - ax) * t
        const z = az + (bz - az) * t
        const w = waterAt(x, z)
        expect(w.inVolume, `beach-to-reef seg ${seg} step ${i} at (${x.toFixed(1)}, ${z.toFixed(1)})`).toBe(true)
        expect(w.depth).toBeGreaterThan(1.2)
      }
    }
    // Keeps Hidden Blue biome disc dry/separate from open ocean.
    expect(inOcean(82, 58)).toBe(false)
  })

  it('provides a vaulted cavern ceiling with open portals and generous headroom in Luminous Caverns', () => {
    const [cx, cz] = oceanBiomeById['luminous-caverns'].center
    const centerCeil = oceanCeilingAt(cx, cz)
    expect(centerCeil).toBeDefined()
    expect(centerCeil!).toBeLessThan(-7)
    expect(centerCeil! - oceanFloorAt(cx, cz)).toBeGreaterThanOrEqual(8)

    // Open northern & eastern portals allow unobstructed swim-in from Kelp Forest and Blue Canyon.
    expect(oceanCeilingAt(cx, cz - 12)).toBeUndefined()
    expect(oceanCeilingAt(cx + 12, cz - 3)).toBeUndefined()

    // Open ocean outside Luminous Caverns has no ceiling.
    expect(oceanCeilingAt(...oceanBiomeById['sunlit-reef'].center)).toBeUndefined()
    expect(oceanCeilingAt(...oceanBiomeById['forgotten-depths'].center)).toBeUndefined()
    expect(oceanBiomeAt(cx, cz)?.id).toBe('luminous-caverns')
  })

  it('streams nearby ocean biomes selectively with hysteresis and never loads all five from the island', () => {
    const fromIsland = oceanBiomesToLoad(0, 0).map((b) => b.id)
    expect(fromIsland.length).toBeLessThanOrEqual(1)
    expect(fromIsland).not.toContain('forgotten-depths')
    expect(fromIsland).not.toContain('luminous-caverns')

    const fromDepths = oceanBiomesToLoad(...oceanBiomeById['forgotten-depths'].center).map((b) => b.id)
    expect(fromDepths).toContain('forgotten-depths')
    expect(fromDepths).not.toContain('sunlit-reef')

    // Hysteresis holds steady in the middle band (between load=58 and unload=88 from biome edge).
    const reef = oceanBiomeById['sunlit-reef']
    const midX = reef.center[0]
    const midZ = reef.center[1] + reef.radius + 70
    expect(nextOceanBiomeState('loaded', reef, midX, midZ)).toBe('loaded')
    expect(nextOceanBiomeState('far', reef, midX, midZ)).toBe('far')
  })

  it('builds lean, mobile-friendly chunk geometry for every ocean biome', () => {
    const kelpFrond = buildKelpFrondGeometry()
    expect(triCount(kelpFrond)).toBeGreaterThan(20)
    expect(triCount(kelpFrond)).toBeLessThan(300)
    kelpFrond.dispose()

    for (const biome of OCEAN_BIOMES) {
      const chunk = buildOceanBiomeChunk(biome.id)
      const totalTris =
        triCount(chunk.seabed) +
        triCount(chunk.landmarks) +
        triCount(chunk.flora) +
        triCount(chunk.glow)
      expect(totalTris, `${biome.id} triangles`).toBeGreaterThan(800)
      expect(totalTris, `${biome.id} triangles under mobile budget`).toBeLessThan(9000)
      expect(chunk.seabed.boundingSphere?.radius).toBeGreaterThan(biome.radius)
      if (biome.id === 'kelp-forest') {
        expect(chunk.kelp.length).toBeGreaterThan(40)
      }
      disposeOceanBiomeChunk(chunk)
    }
  })
})
