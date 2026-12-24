import { describe, expect, it } from 'vitest'
import { MIN_DIVE_DEPTH } from '../../src/game/aquatic'
import {
  SLIPSTREAM_RINGS,
  SLIPSTREAM_RING_RADIUS,
  UNDERWATER_LANDMARKS,
  buildUnderwaterGeometries,
} from '../../src/world/underwater'
import { waterAt } from '../../src/world/water'

describe('underwater environments (Phase 5b)', () => {
  it('places all five underwater landmarks inside their assigned divable water volumes', () => {
    expect(UNDERWATER_LANDMARKS.map((l) => l.id)).toEqual([
      'sunken-rowboat',
      'pearl-bed',
      'frog-hole-nook',
      'crystal-shallows',
      'hidden-passage',
    ])

    for (const lm of UNDERWATER_LANDMARKS) {
      const sample = waterAt(lm.at[0], lm.at[1])
      expect(sample.inVolume, `${lm.id} in water`).toBe(true)
      expect(sample.volumeId, `${lm.id} volumeId`).toBe(lm.volumeId)
      expect(Number.isFinite(sample.floorY), `${lm.id} finite floor`).toBe(true)
      expect(sample.depth, `${lm.id} divable depth`).toBeGreaterThanOrEqual(MIN_DIVE_DEPTH)
    }
  })

  it('builds merged underwater geometries cleanly within mobile triangle budget', () => {
    const set = buildUnderwaterGeometries()
    const totalTris =
      (set.landmarks.index?.count ?? set.landmarks.attributes.position.count) / 3 +
      (set.flora.index?.count ?? set.flora.attributes.position.count) / 3 +
      (set.glow.index?.count ?? set.glow.attributes.position.count) / 3

    expect(set.landmarks.attributes.position.count).toBeGreaterThan(100)
    expect(set.flora.attributes.position.count).toBeGreaterThan(50)
    expect(set.glow.attributes.position.count).toBeGreaterThan(30)
    expect(totalTris).toBeLessThan(9000)

    for (const g of [set.landmarks, set.flora, set.glow]) {
      g.computeBoundingSphere()
      expect(g.boundingSphere).not.toBeNull()
      expect(Number.isFinite(g.boundingSphere!.radius)).toBe(true)
      g.dispose()
    }
  })

  it('places every Slipstream Bubble Ring inside navigable water clear of seabed, surface, and cavern roof', () => {
    expect(SLIPSTREAM_RINGS.length).toBeGreaterThanOrEqual(5)
    for (const ring of SLIPSTREAM_RINGS) {
      const [x, y, z] = ring.at
      const w = waterAt(x, z)
      expect(w.inVolume, `ring at (${x}, ${y}, ${z}) in water`).toBe(true)
      expect(y - SLIPSTREAM_RING_RADIUS, `ring (${x}, ${y}, ${z}) clears floor`).toBeGreaterThanOrEqual(w.floorY + 0.15)
      const topLimit = w.ceilingY ?? w.surfaceY
      expect(y + SLIPSTREAM_RING_RADIUS, `ring (${x}, ${y}, ${z}) clears ceiling/surface`).toBeLessThanOrEqual(topLimit - 0.15)
    }
  })
})
