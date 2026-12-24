import { describe, expect, it } from 'vitest'
import {
  MIN_DIVE_DEPTH,
  UNDERWATER_FLOOR_CLEARANCE,
  createAquaticMotion,
  stepAquatic,
  tryEnterWater,
  type AquaticWorldProbes,
} from '../../src/game/aquatic'
import { BIOMES, BRIDGE, DOCK, LAGOON_JETTY, footing } from '../../src/world/layout'
import {
  COASTAL_BED_BOUNDS,
  LAGOON_BASIN,
  WATER_VOLUMES,
  waterAt,
  waterFloorAt,
  waterVolumeById,
} from '../../src/world/water'

const worldProbes: AquaticWorldProbes = {
  waterAt,
  landAt: footing,
}

describe('water volumes', () => {
  it('defines all five distinct water volumes with complete metadata', () => {
    expect(WATER_VOLUMES.map((v) => v.id).sort()).toEqual([
      'crystal-creek',
      'hidden-blue',
      'lagoon',
      'pond',
      'sea-edge',
    ])
    for (const v of WATER_VOLUMES) {
      expect(v.entryPoints.length).toBeGreaterThan(0)
      expect(v.exitPoints.length).toBeGreaterThan(0)
      expect(Number.isFinite(v.surfaceY)).toBe(true)
      expect(v.environment.fogFar).toBeGreaterThan(v.environment.fogNear)
    }
  })

  it('places every representative entry and exit anchor on dry walkable footing', () => {
    for (const vol of WATER_VOLUMES) {
      for (const [x, z] of vol.entryPoints) {
        expect(footing(x, z).ok, `${vol.id} entry (${x}, ${z})`).toBe(true)
      }
      for (const [x, z] of vol.exitPoints) {
        expect(footing(x, z).ok, `${vol.id} exit (${x}, ${z})`).toBe(true)
      }
    }
  })

  it('has finite, deterministic, divable water in all five volumes', () => {
    const samples: Record<string, readonly [number, number]> = {
      pond: [28.4, -9],
      'crystal-creek': [94, -25.5],
      'hidden-blue': [76, 53],
      'sea-edge': [48, 25],
      lagoon: LAGOON_BASIN,
    }
    for (const [id, [x, z]] of Object.entries(samples)) {
      const w = waterAt(x, z)
      expect(w.inVolume, `${id} at (${x}, ${z})`).toBe(true)
      expect(w.volumeId, `${id} id`).toBe(id)
      expect(Number.isFinite(w.floorY)).toBe(true)
      expect(w.depth, `${id} depth`).toBeGreaterThan(MIN_DIVE_DEPTH)
      expect(waterFloorAt(x, z)).toBe(w.floorY)
    }
  })

  it('keeps the Lagoon basin deepest for the Sunken Rowboat', () => {
    const lag = waterAt(...LAGOON_BASIN)
    expect(lag.volumeId).toBe('lagoon')
    expect(lag.depth).toBeGreaterThan(2.5)
  })

  it('keeps walking on the Pond bridge and Beach dock dry while allowing swimming underneath', () => {
    const onBridge = footing(BRIDGE.x, BRIDGE.z)
    expect(onBridge.ok).toBe(true)
    const mBridge = createAquaticMotion(BRIDGE.x, onBridge.y, BRIDGE.z, 0)
    expect(tryEnterWater(mBridge, BRIDGE.x, BRIDGE.z + 0.3, worldProbes)).toBeNull()
    expect(mBridge.state).toBe('Grounded')

    // Under the bridge is valid pond water.
    const underBridge = waterAt(BRIDGE.x, BRIDGE.z)
    expect(underBridge.inVolume).toBe(true)
    expect(underBridge.volumeId).toBe('pond')

    // Walking along the dock stays dry.
    const dockMidX = (DOCK.from[0] + DOCK.to[0]) * 0.5
    const dockMidZ = (DOCK.from[1] + DOCK.to[1]) * 0.5
    const onDock = footing(dockMidX, dockMidZ)
    expect(onDock.ok).toBe(true)
    const mDock = createAquaticMotion(dockMidX, onDock.y, dockMidZ, 0)
    expect(tryEnterWater(mDock, dockMidX + 0.1, dockMidZ + 0.2, worldProbes)).toBeNull()
  })

  it('lets Mochi swim across Hidden Blue moat from the boardwalk lip to the quiet islet and exit', () => {
    const hb = BIOMES.find((b) => b.id === 'hidden-blue')!
    const start = LAGOON_JETTY.at
    const startLand = footing(start[0], start[1])
    expect(startLand.ok).toBe(true)

    const dx = hb.center[0] - start[0]
    const dz = hb.center[1] - start[1]
    const len = Math.hypot(dx, dz)
    const ux = dx / len
    const uz = dz / len

    const m = createAquaticMotion(start[0], startLand.y, start[1], Math.atan2(ux, uz))

    // Walk toward the moat until entering water.
    let entered = false
    for (let step = 0; step < 30 && !entered; step++) {
      const nx = m.x + ux * 0.2
      const nz = m.z + uz * 0.2
      const ev = tryEnterWater(m, nx, nz, worldProbes)
      if (ev) {
        entered = true
      } else {
        const f = footing(nx, nz)
        if (f.ok) {
          m.x = nx
          m.z = nz
          m.y = f.y
        }
      }
    }
    expect(entered).toBe(true)
    expect(m.volumeId).toBe('hidden-blue')

    // Swim across the moat, diving midway and surfacing before reaching the quiet islet.
    let dove = false
    for (let i = 0; i < 600 && m.state !== 'Grounded'; i++) {
      const toCenterX = hb.center[0] - m.x
      const toCenterZ = hb.center[1] - m.z
      const d = Math.hypot(toCenterX, toCenterZ) || 1
      const wantDive = d > 5.8 && d < 9.5
      const res = stepAquatic(
        m,
        { dt: 1 / 60, moveX: toCenterX / d, moveZ: toCenterZ / d, dive: wantDive, canMove: true },
        worldProbes,
      )
      if (res.state === 'UnderwaterSwimming') dove = true
      if (m.state !== 'Grounded' && m.state !== 'ExitingWater') {
        expect(m.y).toBeGreaterThanOrEqual(waterFloorAt(m.x, m.z) + UNDERWATER_FLOOR_CLEARANCE - 0.05)
      }
    }

    expect(dove).toBe(true)
    expect(m.state).toBe('Grounded')
    // Landed on the quiet islet near the center cairn!
    expect(Math.hypot(m.x - hb.center[0], m.z - hb.center[1])).toBeLessThan(4.2)
    expect(footing(m.x, m.z).ok).toBe(true)
  })

  it('lets Mochi swim seamlessly from Sea Edge into Lagoon without a barrier', () => {
    const start = waterVolumeById['sea-edge'].entryPoints[2]
    const m = createAquaticMotion(start[0] + 4, -0.22, start[1] + 4, 0)
    // Start in sea-edge water and swim south-west toward the lagoon basin.
    const w0 = waterAt(m.x, m.z)
    expect(w0.volumeId).toBe('sea-edge')
    m.state = 'SurfaceSwimming'
    m.volumeId = w0.volumeId
    m.surfaceY = w0.surfaceY
    m.floorY = w0.floorY
    m.waterTime = 1

    const visited = new Set<string>()
    for (let i = 0; i < 420; i++) {
      const dx = LAGOON_BASIN[0] - m.x
      const dz = LAGOON_BASIN[1] - m.z
      const d = Math.hypot(dx, dz) || 1
      stepAquatic(m, { dt: 1 / 60, moveX: dx / d, moveZ: dz / d, dive: false, canMove: true }, worldProbes)
      if (m.volumeId) visited.add(m.volumeId)
    }
    expect(visited.has('sea-edge')).toBe(true)
    expect(visited.has('lagoon')).toBe(true)
  })

  it('supports entry, dive, surface, and shore exit loops in Pond, Crystal Creek, Sea Edge, and Lagoon', () => {
    const cases: Array<{
      id: string
      entry: readonly [number, number]
      swimInto: readonly [number, number]
    }> = [
      { id: 'pond', entry: [21.0, -9.0], swimInto: [28.4, -9.0] },
      { id: 'crystal-creek', entry: [94.0, -29.8], swimInto: [94.0, -25.5] },
      { id: 'sea-edge', entry: [42.2, 22.0], swimInto: [48.5, 25.0] },
      { id: 'lagoon', entry: [20.0, 38.0], swimInto: LAGOON_BASIN },
    ]

    for (const c of cases) {
      const f0 = footing(c.entry[0], c.entry[1])
      expect(f0.ok, `${c.id} dry start`).toBe(true)
      const dx = c.swimInto[0] - c.entry[0]
      const dz = c.swimInto[1] - c.entry[1]
      const d = Math.hypot(dx, dz) || 1
      const ux = dx / d
      const uz = dz / d

      const m = createAquaticMotion(c.entry[0], f0.y, c.entry[1], Math.atan2(ux, uz))

      // Walk into water
      let entered = false
      for (let step = 0; step < 36 && !entered; step++) {
        const nx = m.x + ux * 0.22
        const nz = m.z + uz * 0.22
        if (tryEnterWater(m, nx, nz, worldProbes)) {
          entered = true
        } else {
          const f = footing(nx, nz)
          if (f.ok) {
            m.x = nx
            m.z = nz
            m.y = f.y
          }
        }
      }
      expect(entered, `${c.id} entry`).toBe(true)
      expect(m.volumeId, `${c.id} volumeId`).toBe(c.id)

      // Swim toward deep target, then dive, then surface
      let reachedDeep = false
      for (let i = 0; i < 360; i++) {
        const tx = c.swimInto[0] - m.x
        const tz = c.swimInto[1] - m.z
        const dist = Math.hypot(tx, tz)
        if (dist < 1.2) {
          reachedDeep = true
          break
        }
        stepAquatic(m, { dt: 1 / 60, moveX: tx / dist, moveZ: tz / dist, dive: false, canMove: true }, worldProbes)
      }
      expect(reachedDeep, `${c.id} reached deep spot`).toBe(true)

      // Dive & verify floor clamp
      let submerged = false
      for (let i = 0; i < 120; i++) {
        const r = stepAquatic(m, { dt: 1 / 60, moveX: 0, moveZ: 0, dive: true, canMove: true }, worldProbes)
        if (r.state === 'UnderwaterSwimming') submerged = true
        expect(m.y, `${c.id} underwater floor clamp`).toBeGreaterThanOrEqual(
          waterFloorAt(m.x, m.z) + UNDERWATER_FLOOR_CLEARANCE - 0.05,
        )
      }
      expect(submerged, `${c.id} submerged`).toBe(true)

      // Surface
      for (let i = 0; i < 150 && m.state !== 'SurfaceSwimming'; i++) {
        stepAquatic(m, { dt: 1 / 60, moveX: 0, moveZ: 0, dive: false, canMove: true }, worldProbes)
      }
      expect(m.state, `${c.id} surfaced`).toBe('SurfaceSwimming')

      // Swim back to shore and auto-exit cleanly
      for (let i = 0; i < 420 && m.state !== 'Grounded'; i++) {
        const ex = c.entry[0] - m.x
        const ez = c.entry[1] - m.z
        const ed = Math.hypot(ex, ez) || 1
        stepAquatic(m, { dt: 1 / 60, moveX: ex / ed, moveZ: ez / ed, dive: false, canMove: true }, worldProbes)
      }
      expect(m.state, `${c.id} exited to Grounded`).toBe('Grounded')
      expect(footing(m.x, m.z).ok, `${c.id} landed on dry footing`).toBe(true)
    }
  })

  it('provides finite seabed samples across the coastal shelf bounds', () => {
    for (let i = 0; i <= 10; i++) {
      const theta =
        COASTAL_BED_BOUNDS.thetaMin +
        (COASTAL_BED_BOUNDS.thetaMax - COASTAL_BED_BOUNDS.thetaMin) * (i / 10)
      for (let j = 0; j <= 6; j++) {
        const p = COASTAL_BED_BOUNDS.sampleFloor(theta, j / 6)
        expect(Number.isFinite(p.y)).toBe(true)
        expect(p.y).toBeLessThan(2)
        expect(p.y).toBeGreaterThan(-6)
      }
    }
  })
})
