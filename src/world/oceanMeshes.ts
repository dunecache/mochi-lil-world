import * as THREE from 'three'
import { srgb } from '../lib/clay'
import { Kit, ball, box, leaf, peg, ring } from './kit'
import { oceanBiomeById, oceanCeilingAt, oceanFloorAt, type OceanBiomeId } from './ocean'
import { seeded } from './random'

const rock = (r: number, seed: number) => ball(r, r > 0.7 ? 1 : 0, 0.16, seed)
const shard = (r: number, h: number, seg = 5) => new THREE.ConeGeometry(r, h, seg)

export interface KelpInstanceSpec {
  x: number
  y: number
  z: number
  height: number
  yaw: number
  leanX: number
  leanZ: number
}

export interface OceanBiomeChunk {
  biomeId: OceanBiomeId
  /** Sculpted vertex-coloured seabed patch (+ cavern dome for luminous-caverns). */
  seabed: THREE.BufferGeometry
  /** Biome-unique clay landmarks, arches, pillars, ruins, and corals. */
  landmarks: THREE.BufferGeometry
  /** Swaying biome vegetation (hidden on Low quality to keep fill-rate light). */
  flora: THREE.BufferGeometry | null
  /** Bioluminescent crystals, sanctuary orbs, and glowing flora tips. */
  glow: THREE.BufferGeometry | null
  /** Instanced tall kelp specs (used by Whispering Kelp Forest). */
  kelp: readonly KelpInstanceSpec[]
}

/**
 * Builds a low-poly polar terrain patch centered on a biome, sampling
 * `oceanFloorAt(x, z)` so adjacent biome chunks meet without gaps.
 */
function buildSeabedPatch(biomeId: OceanBiomeId): THREE.BufferGeometry {
  const b = oceanBiomeById[biomeId]
  const [cx, cz] = b.center
  const outerR = b.radius + 14
  const rings = 18
  const segs = 28

  const vertCount = 1 + rings * segs
  const pos = new Float32Array(vertCount * 3)
  const col = new Float32Array(vertCount * 3)
  const sway = new Float32Array(vertCount)
  const idx: number[] = []

  const lo = srgb(b.bedTone[0])
  const hi = srgb(b.bedTone[1])
  const c = new THREE.Color()
  const [minDepth, maxDepth] = b.depthRange
  const span = Math.max(maxDepth - minDepth, 1)

  const writeVert = (vi: number, x: number, z: number, edgeFade: number) => {
    const y = oceanFloorAt(x, z) - edgeFade * 0.35
    pos[vi * 3] = x
    pos[vi * 3 + 1] = y
    pos[vi * 3 + 2] = z
    const t = Math.max(0, Math.min(1, 1 - (-y - minDepth) / span))
    c.copy(lo).lerp(hi, t)
    c.toArray(col, vi * 3)
    sway[vi] = 0
  }

  writeVert(0, cx, cz, 0)
  for (let ri = 1; ri <= rings; ri++) {
    const f = ri / rings
    const r = outerR * f
    const edgeFade = ri === rings ? 1 : 0
    for (let si = 0; si < segs; si++) {
      const a = (si / segs) * Math.PI * 2
      const vi = 1 + (ri - 1) * segs + si
      writeVert(vi, cx + Math.cos(a) * r, cz + Math.sin(a) * r, edgeFade)
    }
  }

  // Center fan
  for (let si = 0; si < segs; si++) {
    const next = (si + 1) % segs
    idx.push(0, 1 + next, 1 + si)
  }
  // Concentric rings
  for (let ri = 1; ri < rings; ri++) {
    const r0 = 1 + (ri - 1) * segs
    const r1 = 1 + ri * segs
    for (let si = 0; si < segs; si++) {
      const next = (si + 1) % segs
      const a = r0 + si
      const b0 = r0 + next
      const c0 = r1 + si
      const d = r1 + next
      idx.push(a, b0, d, a, d, c0)
    }
  }

  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.setAttribute('aSway', new THREE.BufferAttribute(sway, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  g.computeBoundingSphere()
  return g
}

/**
 * Builds the vaulted cavern ceiling shell for Luminous Caverns directly from
 * `oceanCeilingAt(x, z)`, leaving clean arched portals on the north and east.
 */
function buildCavernVault(kit: Kit) {
  const cav = oceanBiomeById['luminous-caverns']
  const [cx, cz] = cav.center
  const domeCols: [string, string] = ['#26355C', '#4A5F8F']

  // Ring of vaulted rock arch segments over the cavern heart, skipping the north & east portals.
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2
    const r = 16.5
    const x = cx + Math.cos(a) * r
    const z = cz + Math.sin(a) * r
    const dx = x - cx
    const dz = z - cz
    // Leave wide arched doorways toward Kelp Forest (north) and Blue Canyon (east).
    if ((dz < -6 && Math.abs(dx) < 9.5) || (dx > 7 && Math.abs(dz + 3) < 9.5)) continue
    const fy = oceanFloorAt(x, z)
    const cy = oceanCeilingAt(x, z) ?? -11.5
    const h = Math.max(4, cy - fy + 2.5)
    kit.add(rock(3.8, 400 + i), domeCols, {
      at: [x, fy + h * 0.45, z],
      scale: [1.15, h / 5.2, 1.15],
    })
  }

  // Sculpted overhead vault slabs matching `oceanCeilingAt`
  const vaultPts: readonly [number, number, number][] = [
    [0, 0, 7.6],
    [-8.5, 4.5, 6.2],
    [6.5, 7.5, 6.0],
    [-9.5, -5.5, 5.6],
    [1.5, 9.5, 5.8],
    [-2.5, -9.5, 5.2],
  ]
  for (let i = 0; i < vaultPts.length; i++) {
    const [ox, oz, rad] = vaultPts[i]
    const x = cx + ox
    const z = cz + oz
    const cy = oceanCeilingAt(x, z) ?? -9.5
    kit.add(rock(rad, 430 + i), domeCols, {
      at: [x, cy + 2.2, z],
      scale: [1.35, 0.46, 1.35],
    })
  }

  // Hanging amethyst-slate stalactites around the cathedral rim
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3
    const r = 6.5 + (i % 3) * 3.4
    const x = cx + Math.cos(a) * r
    const z = cz + Math.sin(a) * r
    const cy = oceanCeilingAt(x, z)
    if (cy === undefined) continue
    const len = 1.6 + (i % 3) * 0.65
    kit.add(shard(0.55, len, 5), ['#384D7A', '#5F77A8'], {
      at: [x, cy - len * 0.35, z],
      rot: [Math.PI, a, 0],
    })
  }
}

function buildSunlitReef(landmarks: Kit, flora: Kit, glow: Kit, rng: ReturnType<typeof seeded>) {
  const [cx, cz] = oceanBiomeById['sunlit-reef'].center

  // Grand Coral Archway framing the center of Sunlit Reef
  const ay = oceanFloorAt(cx, cz)
  landmarks.add(rock(2.1, 101), ['#B89A74', '#E2CFA6'], {
    at: [cx - 4.4, ay + 1.8, cz],
    scale: [0.95, 1.65, 1.1],
  })
  landmarks.add(rock(2.1, 102), ['#B89A74', '#E2CFA6'], {
    at: [cx + 4.4, ay + 1.8, cz],
    scale: [0.95, 1.65, 1.1],
  })
  landmarks.add(ring(4.8, 1.05, Math.PI), ['#C8A882', '#EFE0BA'], {
    at: [cx, ay + 2.9, cz],
    rot: [0, 0.2, 0],
  })

  // Giant Pearl Shells at [14, 77]
  const shellSpots: readonly [number, number, number, number][] = [
    [14, 77, 0.5, 1.75],
    [11.4, 79.2, 1.8, 1.35],
    [16.8, 75.5, -0.7, 1.4],
    [14.6, 80.4, 2.5, 1.15],
  ]
  for (const [sx, sz, yaw, sc] of shellSpots) {
    const sy = oceanFloorAt(sx, sz)
    landmarks.add(ball(0.65 * sc, 0, 0.05), ['#E9CEDB', '#FFF3F7'], {
      at: [sx, sy + 0.2 * sc, sz],
      scale: [1.3, 0.36, 1.05],
      rot: [0, yaw, 0],
    })
    landmarks.add(ball(0.62 * sc, 0, 0.05), ['#DCBAD0', '#FDE9F3'], {
      at: [sx - Math.sin(yaw) * 0.26 * sc, sy + 0.55 * sc, sz - Math.cos(yaw) * 0.26 * sc],
      scale: [1.25, 0.32, 1.0],
      rot: [-0.92, yaw, 0],
    })
    glow.add(ball(0.2 * sc, 0), '#FFF7E8', {
      at: [sx, sy + 0.38 * sc, sz],
    })
  }

  // Pastel Table, Staghorn & Brain Corals scattered across the reef terraces
  const coralColors = ['#F28FA0', '#F6B882', '#DC99CE', '#F0CF74', '#86D6C7']
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * Math.PI * 2 + rng() * 0.35
    const dist = 5.5 + (i % 4) * 6.2 + rng() * 2.5
    const x = cx + Math.cos(a) * dist
    const z = cz + Math.sin(a) * dist
    const y = oceanFloorAt(x, z)
    const col = coralColors[i % coralColors.length]

    if (i % 3 === 0) {
      // Sculpted table coral disc on a short stem
      landmarks.add(peg(0.26, 0.85, 6), ['#B59676', '#D4B894'], { at: [x, y, z] })
      landmarks.add(ball(0.95 + rng() * 0.45, 0, 0.12, 120 + i), col, {
        at: [x, y + 0.82, z],
        scale: [1.35, 0.32, 1.2],
      })
      if (i % 6 === 0) {
        glow.add(ball(0.18, 0), '#FFF2D6', { at: [x, y + 1.08, z] })
      }
    } else if (i % 3 === 1) {
      // Staghorn coral cluster (3 angled spires)
      for (let b = -1; b <= 1; b++) {
        const h = 0.9 + (b === 0 ? 0.55 : rng() * 0.3)
        landmarks.add(shard(0.18, h, 5), col, {
          at: [x + b * 0.25, y + h * 0.42, z + (b % 2) * 0.16],
          rot: [0.15 * b, a, -0.32 * b],
        })
      }
    } else {
      // Round brain coral + swaying sea fans
      landmarks.add(ball(0.65 + rng() * 0.35, 0, 0.14, 150 + i), col, {
        at: [x, y + 0.36, z],
        scale: [1.15, 0.78, 1.05],
      })
      flora.add(leaf(1.4 + rng() * 0.7, 0.42, 0.45, 4), ['#47A592', '#8CDAC3'], {
        at: [x + 0.6, y, z - 0.3],
        rot: [0.1, rng() * Math.PI * 2, 0.1],
      })
    }
  }
}

function buildKelpForest(landmarks: Kit, flora: Kit, glow: Kit, rng: ReturnType<typeof seeded>): KelpInstanceSpec[] {
  const [cx, cz] = oceanBiomeById['kelp-forest'].center

  // Sunken Kelp Boat at [-24, 114] — larger weathered coastal hull with exposed ribs
  const by = oceanFloorAt(cx, cz)
  const hullTone: [string, string] = ['#5E493B', '#876B56']
  const ribTone: [string, string] = ['#4B392E', '#705847']
  landmarks.add(box(2.5, 0.32, 6.2, 0.1), hullTone, { at: [cx, by + 0.28, cz], rot: [0.06, 0.45, 0.18] })
  landmarks.add(box(0.24, 0.95, 5.8, 0.08), hullTone, { at: [cx - 1.05, by + 0.65, cz + 0.35], rot: [0.06, 0.45, 0.3] })
  landmarks.add(box(0.24, 0.95, 5.8, 0.08), hullTone, { at: [cx + 1.05, by + 0.48, cz - 0.35], rot: [0.06, 0.45, -0.05] })
  // Broken timber mast leaning out of the wreck
  landmarks.add(peg(0.16, 4.8, 6), ribTone, { at: [cx - 0.2, by + 0.4, cz + 0.5], rot: [0.22, 0.45, -0.35] })
  // Warm shipwreck lantern orb clinging to the mast
  glow.add(ball(0.28, 0), '#FFE8A6', { at: [cx + 0.85, by + 3.6, cz + 1.1] })

  // Kelp Cathedral Stone Ring at [-34, 102]
  const rx = -34
  const rz = 102
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2
    const sx = rx + Math.cos(a) * 5.2
    const sz = rz + Math.sin(a) * 5.2
    const sy = oceanFloorAt(sx, sz)
    landmarks.add(rock(1.1 + (i % 2) * 0.4, 210 + i), ['#4C6D60', '#7BA18E'], {
      at: [sx, sy + 0.55, sz],
      scale: [1.1, 1.35, 1.0],
    })
  }

  // Mossy sea boulders & low fern fronds across the kelp hills
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2 + rng() * 0.4
    const dist = 7 + (i % 4) * 6.8 + rng() * 2.5
    const x = cx + Math.cos(a) * dist
    const z = cz + Math.sin(a) * dist
    const y = oceanFloorAt(x, z)
    landmarks.add(rock(1.0 + rng() * 0.9, 230 + i), ['#486B5E', '#749C8A'], {
      at: [x, y + 0.5, z],
      scale: [1.2, 0.85, 1.1],
    })
    flora.add(leaf(1.9 + rng() * 0.9, 0.48, 0.5, 4), ['#3A836D', '#75BA99'], {
      at: [x + 0.9, y, z + 0.4],
      rot: [0.1, rng() * Math.PI * 2, 0],
    })
  }

  // Tall instanced kelp forest canopy (68 stalks, 6..12 m tall, leaving clearings around landmarks)
  const kelp: KelpInstanceSpec[] = []
  for (let i = 0; i < 68; i++) {
    const a = (i / 68) * Math.PI * 2 * 5 + rng() * 0.6
    const dist = 4.5 + Math.sqrt(i / 68) * 29.5
    const x = cx + Math.cos(a) * dist
    const z = cz + Math.sin(a) * dist
    if (Math.hypot(x - cx, z - cz) < 4.5) continue // keep sunken boat open
    if (Math.hypot(x - rx, z - rz) < 4.2) continue // keep cathedral clearing open
    const y = oceanFloorAt(x, z)
    const headroom = Math.max(2.5, -y - 1.4)
    const height = Math.min(headroom, 6.2 + rng() * 6.4)
    if (height < 3.0) continue
    kelp.push({
      x,
      y,
      z,
      height,
      yaw: rng() * Math.PI * 2,
      leanX: (rng() - 0.5) * 0.14,
      leanZ: (rng() - 0.5) * 0.14,
    })
    if (i % 7 === 0) {
      glow.add(ball(0.22, 0), '#B6F5C8', { at: [x, y + height * 0.78, z] })
    }
  }
  return kelp
}

function buildBlueCanyon(landmarks: Kit, flora: Kit, glow: Kit, rng: ReturnType<typeof seeded>) {
  const [cx, cz] = oceanBiomeById['blue-canyon'].center

  // Blue Canyon Natural Arch Bridge spanning the deep rift at [48, 134]
  const bx = 48
  const bz = 134
  const leftY = oceanFloorAt(bx - 11, bz)
  const rightY = oceanFloorAt(bx + 11, bz)
  const bridgeBaseY = Math.max(leftY, rightY)
  landmarks.add(rock(2.6, 301), ['#2F5273', '#5A84A8'], { at: [bx - 10.5, bridgeBaseY + 0.5, bz], scale: [1.3, 1.8, 1.3] })
  landmarks.add(rock(2.6, 302), ['#2F5273', '#5A84A8'], { at: [bx + 10.5, bridgeBaseY + 0.5, bz], scale: [1.3, 1.8, 1.3] })
  landmarks.add(ring(10.6, 1.65, Math.PI), ['#3A6287', '#6E99BD'], {
    at: [bx, bridgeBaseY - 1.2, bz],
    rot: [0, 0.08, 0],
    scale: [1.0, 0.58, 1.15],
  })

  // Stepped Basalt Canyon Columns lining both sides of the rift
  for (let i = 0; i < 16; i++) {
    const side = i % 2 === 0 ? -1 : 1
    const zOff = (Math.floor(i / 2) - 3.5) * 6.8
    const z = cz + zOff
    const riftAxisX = cx + Math.sin(zOff * 0.09) * 5.2
    const x = riftAxisX + side * (10.5 + (i % 3) * 3.8)
    const y = oceanFloorAt(x, z)
    const h = 6.5 + (i % 4) * 2.4
    landmarks.add(peg(1.35 + (i % 2) * 0.45, h, 6), ['#2A4B6B', '#547DA1'], {
      at: [x, y - 0.5, z],
      rot: [0, i * 0.5, side * 0.05],
    })
    if (i % 3 === 0) {
      flora.add(leaf(2.4 + rng() * 0.9, 0.45, 0.4, 4), ['#2E7699', '#6BBAD6'], {
        at: [x - side * 1.4, y + 0.4, z],
        rot: [0.1, i * 0.9, 0],
      })
    }
  }

  // Deep Canyon Rift Hydrothermal Vents at [49, 146]
  const vents: readonly [number, number, number][] = [
    [49, 146, 3.2],
    [46.5, 149.2, 2.4],
    [51.8, 143.5, 2.7],
    [48.2, 141.5, 2.1],
  ]
  for (let i = 0; i < vents.length; i++) {
    const [vx, vz, h] = vents[i]
    const vy = oceanFloorAt(vx, vz)
    landmarks.add(shard(1.05, h, 6), ['#243E5C', '#476A8F'], {
      at: [vx, vy + h * 0.42, vz],
    })
    glow.add(ball(0.42, 0), '#7AE8FF', {
      at: [vx, vy + h * 0.88, vz],
    })
    glow.add(shard(0.24, 1.1, 5), '#9BF2FF', {
      at: [vx + 0.65, vy + 0.55, vz - 0.4],
      rot: [0.2, i, -0.3],
    })
  }
}

function buildLuminousCaverns(landmarks: Kit, flora: Kit, glow: Kit, rng: ReturnType<typeof seeded>) {
  const [cx, cz] = oceanBiomeById['luminous-caverns'].center

  // Vaulted rock ceiling, rim pillars, and hanging stalactites
  buildCavernVault(landmarks)

  // Singing Cavern Tunnel archway framing the eastern portal at [-4, 158]
  const px = -4
  const pz = 158
  const py = oceanFloorAt(px, pz)
  landmarks.add(ring(5.8, 1.25, Math.PI), ['#344975', '#5C74A6'], {
    at: [px, py + 1.4, pz],
    rot: [0, Math.PI / 2 - 0.2, 0],
  })
  glow.add(shard(0.32, 1.6, 5), '#8CEAFF', { at: [px, py + 1.1, pz - 5.2], rot: [0.15, 0.3, -0.2] })
  glow.add(shard(0.32, 1.5, 5), '#B3A4FF', { at: [px, py + 1.0, pz + 5.2], rot: [-0.15, -0.3, 0.2] })

  // Central Luminous Crystal Grotto spire at [-18, 166]
  const gy = oceanFloorAt(cx, cz)
  const spireColors = ['#7CEFFF', '#A9A2FF', '#76F5D4', '#C6A8FF']
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2
    const r = i === 0 ? 0 : 1.8 + (i % 2) * 0.9
    const h = i === 0 ? 5.2 : 2.6 + (i % 3) * 0.9
    glow.add(shard(i === 0 ? 0.72 : 0.42, h, 5), spireColors[i % spireColors.length], {
      at: [cx + Math.cos(a) * r, gy + h * 0.44, cz + Math.sin(a) * r],
      rot: [Math.sin(a) * 0.24, a, -Math.cos(a) * 0.24],
    })
  }

  // Giant Luminous Cave Mushrooms & glowing spore lanterns across the grotto floor
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + 0.2
    const dist = 5.5 + (i % 3) * 4.8 + rng() * 1.8
    const x = cx + Math.cos(a) * dist
    const z = cz + Math.sin(a) * dist
    const y = oceanFloorAt(x, z)
    const stemH = 1.6 + (i % 3) * 0.75
    landmarks.add(peg(0.24, stemH, 6), ['#6D79A6', '#A7B5DF'], { at: [x, y, z] })
    const capCol = i % 2 === 0 ? '#78F0DF' : '#B8A6FF'
    glow.add(ball(0.85 + (i % 3) * 0.28, 0, 0.08, 470 + i), capCol, {
      at: [x, y + stemH, z],
      scale: [1.35, 0.48, 1.35],
    })
    if (i % 2 === 0) {
      flora.add(leaf(2.1, 0.36, 0.35, 4), ['#4B85B8', '#8AE8F5'], {
        at: [x + 0.8, y, z - 0.5],
        rot: [0.1, a, 0.1],
      })
    }
  }
}

function buildForgottenDepths(landmarks: Kit, flora: Kit, glow: Kit, rng: ReturnType<typeof seeded>) {
  const [cx, cz] = oceanBiomeById['forgotten-depths'].center
  const cy = oceanFloorAt(cx, cz)
  const stoneTone: [string, string] = ['#324B6B', '#6483A6']
  const paleStone: [string, string] = ['#4B688A', '#8BAAC9']

  // Sunken Observatory Ring resting in the tranquil -31 m sanctuary basin
  landmarks.add(ring(6.8, 0.65, Math.PI * 2), paleStone, {
    at: [cx, cy + 0.55, cz],
    rot: [Math.PI / 2, 0, 0],
  })
  landmarks.add(ring(3.6, 0.42, Math.PI * 2), stoneTone, {
    at: [cx, cy + 0.65, cz],
    rot: [Math.PI / 2, 0, 0],
  })
  // Central floating warm-gold celestial astrolabe orb
  glow.add(ball(0.85, 1), '#FFE5A3', { at: [cx, cy + 3.2, cz] })
  glow.add(ring(2.1, 0.1, Math.PI * 2), '#8EF2E8', {
    at: [cx, cy + 3.2, cz],
    rot: [0.55, 0.4, 0.25],
  })

  // Concentric Ancient Sanctuary Columns (mix of tall columns and weathered broken drums)
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2
    const r = 10.5
    const x = cx + Math.cos(a) * r
    const z = cz + Math.sin(a) * r
    const y = oceanFloorAt(x, z)
    const intact = i % 3 !== 1
    const h = intact ? 7.2 + (i % 2) * 1.4 : 2.8 + (i % 2) * 0.9
    landmarks.add(peg(0.68, h, 8), stoneTone, {
      at: [x, y - 0.2, z],
      rot: intact ? [0, a, 0] : [0.14, a, -0.18],
    })
    landmarks.add(box(1.85, 0.42, 1.85, 0.08), paleStone, {
      at: [x, y + 0.2, z],
      rot: [0, a, 0],
    })
    if (intact) {
      landmarks.add(box(1.65, 0.38, 1.65, 0.08), paleStone, {
        at: [x, y + h - 0.1, z],
        rot: [0, a, 0],
      })
      if (i % 2 === 0) {
        glow.add(ball(0.32, 0), '#99F4E8', { at: [x, y + h + 0.55, z] })
      }
    }
  }

  // Grand Northern Sanctuary Entry Arch welcoming divers from Blue Canyon / Caverns
  const ax = cx
  const az = cz - 17.5
  const ay = oceanFloorAt(ax, az)
  landmarks.add(ring(6.2, 1.05, Math.PI), paleStone, {
    at: [ax, ay + 2.4, az],
  })
  landmarks.add(peg(0.95, 3.5, 7), stoneTone, { at: [ax - 6.2, ay, az] })
  landmarks.add(peg(0.95, 3.5, 7), stoneTone, { at: [ax + 6.2, ay, az] })
  glow.add(ball(0.42, 0), '#FFE8A8', { at: [ax, ay + 8.9, az] })

  // Secret Abyssal Garden at [11, 198]: glowing sea-anemone blossoms & luminous lilies
  const gx = 11
  const gz = 198
  const blossomCols = ['#85F5E4', '#F7B5E8', '#A8C6FF', '#FFE6A8']
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2 + rng() * 0.3
    const r = 1.4 + (i % 3) * 2.2
    const x = gx + Math.cos(a) * r
    const z = gz + Math.sin(a) * r
    const y = oceanFloorAt(x, z)
    const h = 1.4 + rng() * 1.1
    landmarks.add(peg(0.12, h, 5), ['#3B6D7D', '#6CA9B8'], { at: [x, y, z] })
    glow.add(ball(0.38 + (i % 2) * 0.16, 0), blossomCols[i % blossomCols.length], {
      at: [x, y + h, z],
      scale: [1.3, 0.55, 1.3],
    })
    flora.add(leaf(2.0 + rng() * 0.8, 0.36, 0.42, 4), ['#2E6A82', '#70C7D6'], {
      at: [x + 0.5, y, z - 0.35],
      rot: [0.1, a, 0],
    })
  }
}

/** Shared single kelp frond geometry used by the instanced Kelp Forest renderer. */
export function buildKelpFrondGeometry(): THREE.BufferGeometry {
  const kit = new Kit()
  const stemTone: [string, string] = ['#2C6E5B', '#67B591']
  const bladeTone: [string, string] = ['#38856D', '#80CEA3']
  kit.add(peg(0.06, 1.0, 5), stemTone, {}, (y) => y * y * 0.22)
  for (let i = 0; i < 5; i++) {
    const h = 0.18 + i * 0.17
    const side = i % 2 === 0 ? 1 : -1
    kit.add(
      leaf(0.32, 0.16, 0.55, 3),
      bladeTone,
      {
        at: [0, h, 0],
        rot: [0.35, side * 1.1 + i * 0.9, side * 0.25],
      },
      (y) => y * y * 0.26,
    )
  }
  return kit.build()
}

/**
 * Build one self-contained, mobile-friendly ocean biome chunk on demand.
 * Disposed cleanly by `OceanWorld` when the player swims far away.
 */
export function buildOceanBiomeChunk(biomeId: OceanBiomeId): OceanBiomeChunk {
  const rng = seeded(600 + biomeId.length * 37)
  const landmarks = new Kit()
  const flora = new Kit()
  const glow = new Kit()
  let kelp: KelpInstanceSpec[] = []

  switch (biomeId) {
    case 'sunlit-reef':
      buildSunlitReef(landmarks, flora, glow, rng)
      break
    case 'kelp-forest':
      kelp = buildKelpForest(landmarks, flora, glow, rng)
      break
    case 'blue-canyon':
      buildBlueCanyon(landmarks, flora, glow, rng)
      break
    case 'luminous-caverns':
      buildLuminousCaverns(landmarks, flora, glow, rng)
      break
    case 'forgotten-depths':
      buildForgottenDepths(landmarks, flora, glow, rng)
      break
  }

  return {
    biomeId,
    seabed: buildSeabedPatch(biomeId),
    landmarks: landmarks.build(),
    flora: flora.empty ? null : flora.build(),
    glow: glow.empty ? null : glow.build(),
    kelp,
  }
}

export function disposeOceanBiomeChunk(chunk: OceanBiomeChunk) {
  chunk.seabed.dispose()
  chunk.landmarks.dispose()
  chunk.flora?.dispose()
  chunk.glow?.dispose()
}
