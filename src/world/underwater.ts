import * as THREE from 'three'
import { Kit, ball, box, leaf, peg } from './kit'
import { BIOMES, CREEK_LINE, POND_LEVEL } from './layout'
import { seeded } from './random'
import { LAGOON_BASIN, waterFloorAt, type WaterVolumeId } from './water'

const rock = (r: number, seed: number) => ball(r, r > 0.45 ? 1 : 0, 0.16, seed)
const shard = (r: number, h: number, seg = 5) => new THREE.ConeGeometry(r, h, seg)

export type UnderwaterLandmarkId =
  | 'sunken-rowboat'
  | 'pearl-bed'
  | 'frog-hole-nook'
  | 'crystal-shallows'
  | 'hidden-passage'

export interface UnderwaterLandmark {
  id: UnderwaterLandmarkId
  volumeId: WaterVolumeId
  name: string
  at: readonly [number, number]
  /** Discovery radius in world units (horizontal). */
  radius: number
}

const hiddenCenter = BIOMES.find((b) => b.id === 'hidden-blue')!.center

export const SLIPSTREAM_RING_RADIUS = 1.75

export interface SlipstreamRingSpec {
  at: readonly [number, number, number]
  yaw: number
}

/**
 * Seven golden-aqua Slipstream Bubble Rings guiding Mochi smoothly from the
 * Sunlit Reef mouth through every deep ocean biome, verified clear of seabed,
 * water surface, and Luminous Caverns ceiling.
 */
export const SLIPSTREAM_RINGS: readonly SlipstreamRingSpec[] = [
  { at: [33.0, -2.05, 62.0], yaw: 0.25 },
  { at: [28.0, -3.2, 74.0], yaw: 0.1 },
  { at: [4.0, -4.8, 96.0], yaw: -0.55 },
  { at: [-20.0, -6.5, 114.0], yaw: -0.2 },
  { at: [38.0, -8.5, 126.0], yaw: 0.35 },
  { at: [-8.0, -15.5, 154.0], yaw: -0.3 },
  { at: [18.0, -17.0, 190.0], yaw: 0.15 },
]

/**
 * Authoritative coordinates for the five distinct underwater landmarks across
 * the island's water volumes. Shared by both 3D geometry and journal probes.
 */
export const UNDERWATER_LANDMARKS: readonly UnderwaterLandmark[] = [
  {
    id: 'sunken-rowboat',
    volumeId: 'lagoon',
    name: 'Sunken Rowboat',
    at: [LAGOON_BASIN[0], LAGOON_BASIN[1]],
    radius: 5.5,
  },
  {
    id: 'pearl-bed',
    volumeId: 'lagoon',
    name: 'Pearl Bed',
    at: [27.8, 44.2],
    radius: 4.5,
  },
  {
    id: 'frog-hole-nook',
    volumeId: 'pond',
    name: 'Frog-Hole Nook',
    at: [32.4, -11.4],
    radius: 4.0,
  },
  {
    id: 'crystal-shallows',
    volumeId: 'crystal-creek',
    name: 'Crystal Shallows',
    at: [94.0, -25.5],
    radius: 4.5,
  },
  {
    id: 'hidden-passage',
    volumeId: 'hidden-blue',
    name: 'Hidden Blue Passage',
    at: [hiddenCenter[0] - 5.2, hiddenCenter[1] - 3.6],
    radius: 4.8,
  },
] as const

export const UNDERWATER_LANDMARK_BY_ID: Record<UnderwaterLandmarkId, UnderwaterLandmark> =
  Object.fromEntries(UNDERWATER_LANDMARKS.map((l) => [l.id, l])) as Record<
    UnderwaterLandmarkId,
    UnderwaterLandmark
  >

export interface UnderwaterGeometrySet {
  /** Primary underwater landmarks, stones, shells, and submerged arches (always visible). */
  landmarks: THREE.BufferGeometry
  /** Soft swaying kelp, seagrass, and lily stems (foliage sway enabled). */
  flora: THREE.BufferGeometry
  /** Luminous submerged crystals and shell inlays. */
  glow: THREE.BufferGeometry
}

function addSunkenRowboat(kit: Kit, x: number, y: number, z: number) {
  const hullTone: [string, string] = ['#7B5C47', '#A57F63']
  const ribTone: [string, string] = ['#634938', '#896851']
  const yaw = 0.62
  const tilt = 0.24
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const place = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + lx * cos + lz * sin,
    y + ly,
    z - lx * sin + lz * cos,
  ]

  // Bottom hull plank + raised bow/stern
  kit.add(box(1.55, 0.22, 3.25, 0.08), hullTone, {
    at: place(0, 0.18, 0),
    rot: [0.08, yaw, tilt],
  })
  // Port & starboard gunwales
  kit.add(box(0.18, 0.56, 3.1, 0.08), hullTone, {
    at: place(-0.72, 0.42, 0),
    rot: [0.08, yaw, tilt + 0.18],
  })
  kit.add(box(0.18, 0.56, 3.1, 0.08), hullTone, {
    at: place(0.72, 0.34, 0),
    rot: [0.08, yaw, tilt - 0.18],
  })
  // Bow & stern transoms
  kit.add(box(1.15, 0.52, 0.22, 0.08), ribTone, {
    at: place(0, 0.46, 1.52),
    rot: [-0.22, yaw, tilt],
  })
  kit.add(box(1.32, 0.48, 0.2, 0.08), ribTone, {
    at: place(0, 0.34, -1.52),
    rot: [0.18, yaw, tilt],
  })
  // Two weathered benches
  kit.add(box(1.24, 0.11, 0.34, 0.04), ribTone, {
    at: place(0, 0.48, -0.35),
    rot: [0.08, yaw, tilt],
  })
  kit.add(box(1.12, 0.11, 0.32, 0.04), ribTone, {
    at: place(0, 0.5, 0.55),
    rot: [0.08, yaw, tilt],
  })
  // Resting wooden oar beside the hull
  kit.add(peg(0.055, 2.35, 6), '#9E7B5D', {
    at: place(1.25, 0.14, -0.95),
    rot: [Math.PI / 2 - 0.08, yaw + 0.35, 0],
  })
  kit.add(box(0.24, 0.05, 0.62, 0.03), '#B8926E', {
    at: place(1.62, 0.08, 1.38),
    rot: [0.06, yaw + 0.35, 0.15],
  })
  // Settled sand-barnacle pebbles hugging the keel
  kit.add(rock(0.45, 71), ['#7A8A80', '#A3B5A7'], { at: place(-0.92, 0.15, -0.95) })
  kit.add(rock(0.36, 72), ['#8A9684', '#B5C2AE'], { at: place(0.95, 0.12, -1.1) })
  kit.add(rock(0.32, 73), ['#7A8A80', '#A3B5A7'], { at: place(-0.78, 0.18, 1.2) })
}

function addPearlBed(kit: Kit, glow: Kit, x: number, _y: number, z: number) {
  const clamSpots: readonly [number, number, number, number][] = [
    [0, 0, 0.4, 1.05],
    [-1.25, 0.72, 1.3, 0.85],
    [1.15, -0.58, -0.8, 0.9],
    [0.52, 1.15, 2.1, 0.78],
  ]
  for (const [dx, dz, yaw, sc] of clamSpots) {
    const cx = x + dx
    const cz = z + dz
    const cy = waterFloorAt(cx, cz)
    // Lower scalloped shell
    kit.add(ball(0.42 * sc, 0, 0.04), ['#E7D6DE', '#FFF4F6'], {
      at: [cx, cy + 0.12 * sc, cz],
      scale: [1.25, 0.38, 1.05],
      rot: [0, yaw, 0],
    })
    // Open upper shell tilted back
    kit.add(ball(0.4 * sc, 0, 0.04), ['#DCC4D4', '#F9E8F1'], {
      at: [cx - Math.sin(yaw) * 0.16 * sc, cy + 0.34 * sc, cz - Math.cos(yaw) * 0.16 * sc],
      scale: [1.2, 0.32, 1.0],
      rot: [-0.88, yaw, 0],
    })
    // Soft glowing pearl cushion inside
    glow.add(ball(0.11 * sc, 0), '#FFF7EA', {
      at: [cx, cy + 0.22 * sc, cz],
    })
  }
  // Pastel coral fans framing the pearl bed
  const coralSpots: readonly [number, number, string][] = [
    [-1.85, -0.65, '#F29CA8'],
    [1.75, 0.82, '#F7B78A'],
    [-0.45, -1.6, '#E49CC9'],
    [1.35, -1.45, '#F2A89B'],
  ]
  for (let i = 0; i < coralSpots.length; i++) {
    const [dx, dz, col] = coralSpots[i]
    const cx = x + dx
    const cz = z + dz
    const cy = waterFloorAt(cx, cz)
    for (let b = -1; b <= 1; b++) {
      kit.add(shard(0.11, 0.56 + (b === 0 ? 0.16 : 0), 6), col, {
        at: [cx + b * 0.14, cy + 0.25, cz + (i % 2 ? b * 0.06 : 0)],
        rot: [0.12 * b, i * 0.8, -0.28 * b],
      })
    }
  }
}

function addFrogHoleNook(kit: Kit, x: number, y: number, z: number) {
  // Cozy mossy stone arch & recessed nook on the Pond's floor/bank
  kit.add(rock(0.68, 21), ['#6C836B', '#92AE87'], { at: [x - 0.82, y + 0.32, z - 0.35] })
  kit.add(rock(0.62, 22), ['#6C836B', '#92AE87'], { at: [x + 0.78, y + 0.28, z - 0.25] })
  kit.add(rock(0.75, 23), ['#778E74', '#9EB893'], {
    at: [x, y + 0.74, z - 0.32],
    scale: [1.45, 0.58, 0.9],
  })
  // Dark cozy nook interior recess
  kit.add(ball(0.46, 1), '#35483F', {
    at: [x, y + 0.28, z - 0.48],
    scale: [1.1, 0.75, 0.75],
  })
  // Submerged mossy driftwood branch + river cobbles
  kit.add(peg(0.09, 1.85, 6), ['#7C5D44', '#9B7B5E'], {
    at: [x - 1.25, y + 0.12, z + 0.45],
    rot: [Math.PI / 2 - 0.06, 0.75, 0.1],
  })
  const pebbles: readonly [number, number, number][] = [
    [-1.4, 0.5, 0.24],
    [1.15, 0.75, 0.22],
    [0.25, 1.25, 0.19],
    [-0.35, 0.85, 0.16],
  ]
  for (let i = 0; i < pebbles.length; i++) {
    const [dx, dz, r] = pebbles[i]
    const px = x + dx
    const pz = z + dz
    kit.add(rock(r, 30 + i), ['#8E9E8B', '#B9C6B2'], {
      at: [px, waterFloorAt(px, pz) + r * 0.4, pz],
    })
  }
}

function addCrystalCreekBed(kit: Kit, glow: Kit, rng: ReturnType<typeof seeded>) {
  // Smooth creek cobbles & glowing submerged crystal shards along CREEK_LINE
  for (let i = 0; i < CREEK_LINE.length - 1; i++) {
    const [ax, az] = CREEK_LINE[i]
    const [bx, bz] = CREEK_LINE[i + 1]
    for (let s = 0; s < 3; s++) {
      const t = (s + 0.35) / 3
      const cx = ax + (bx - ax) * t + (rng() - 0.5) * 2.1
      const cz = az + (bz - az) * t + (rng() - 0.5) * 2.1
      const cy = waterFloorAt(cx, cz)
      if (cy > 2.2) continue
      if (s === 1) {
        // Submerged glowing crystal cluster
        for (let k = -1; k <= 1; k++) {
          const h = 0.36 + (k === 0 ? 0.24 : rng() * 0.14)
          glow.add(shard(0.11, h, 5), k === 0 ? '#A8F1FF' : '#7DDDF2', {
            at: [cx + k * 0.14, cy + h * 0.44, cz + (rng() - 0.5) * 0.14],
            rot: [(rng() - 0.5) * 0.3, rng() * Math.PI, k * 0.28],
          })
        }
      } else {
        const r = 0.18 + rng() * 0.14
        kit.add(rock(r, 50 + i * 3 + s), ['#8EAAB5', '#B9D3DC'], {
          at: [cx, cy + r * 0.35, cz],
        })
      }
    }
  }
}

function addHiddenBluePassage(kit: Kit, glow: Kit, x: number, y: number, z: number) {
  // Submerged mossy stone archway framing the passage toward the quiet islet
  const yaw = Math.atan2(hiddenCenter[0] - x, hiddenCenter[1] - z)
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const place = (lx: number, ly: number, lz: number): [number, number, number] => [
    x + lx * cos + lz * sin,
    y + ly,
    z - lx * sin + lz * cos,
  ]

  // Twin mossy stone pillars + lintel arch wide enough for Mochi & camera
  kit.add(rock(0.62, 81), ['#5D798A', '#88A6B5'], {
    at: place(-1.55, 0.45, 0),
    scale: [0.85, 1.5, 0.9],
  })
  kit.add(rock(0.62, 82), ['#5D798A', '#88A6B5'], {
    at: place(1.55, 0.45, 0),
    scale: [0.85, 1.5, 0.9],
  })
  kit.add(box(3.55, 0.42, 0.72, 0.1), ['#6D8C9C', '#9AB7C6'], {
    at: place(0, 1.18, 0),
    rot: [0, yaw, 0],
  })
  // Luminous sapphire guide crystals tucked along the arch base
  glow.add(shard(0.14, 0.46, 5), '#8CE0FF', {
    at: place(-1.12, 0.24, 0.45),
    rot: [0.2, yaw, -0.25],
  })
  glow.add(shard(0.13, 0.42, 5), '#A9ECFF', {
    at: place(1.12, 0.22, -0.35),
    rot: [-0.15, yaw, 0.25],
  })
  // Stepping pebbles leading from the arch toward the islet shore
  for (let i = 1; i <= 3; i++) {
    const px = x + Math.sin(yaw) * (i * 1.15)
    const pz = z + Math.cos(yaw) * (i * 1.15)
    const py = waterFloorAt(px, pz)
    kit.add(rock(0.24, 85 + i), ['#6B899B', '#98B5C4'], {
      at: [px, py + 0.08, pz],
      scale: [1.3, 0.45, 1.15],
    })
  }
}

function addSeaEdgeDetails(kit: Kit, rng: ReturnType<typeof seeded>) {
  // Coastal shelf shells, pastel starfish, and tide-rounded boulders along Sea Edge
  for (let i = 0; i < 14; i++) {
    const theta = 0.34 + (i / 13) * 0.4
    const r = 49.5 + (i % 3) * 3.1 + (rng() - 0.5) * 1.6
    const x = Math.cos(theta) * r
    const z = Math.sin(theta) * r
    const y = waterFloorAt(x, z)
    if (y > -0.2) continue
    if (i % 3 === 0) {
      // Lightweight 5-arm clay starfish
      const col = i % 6 === 0 ? '#F29A8C' : '#F6C27A'
      const rot0 = rng() * Math.PI
      for (let arm = 0; arm < 5; arm++) {
        const a = rot0 + (arm / 5) * Math.PI * 2
        kit.add(shard(0.065, 0.25, 4), col, {
          at: [x + Math.cos(a) * 0.1, y + 0.05, z + Math.sin(a) * 0.1],
          rot: [Math.PI / 2, -a + Math.PI / 2, 0],
        })
      }
    } else if (i % 3 === 1) {
      // Pale scallop shell
      kit.add(ball(0.18, 1), ['#F2DFC6', '#FFF8EC'], {
        at: [x, y + 0.06, z],
        scale: [1.25, 0.38, 1.0],
        rot: [0, rng() * Math.PI, 0],
      })
    } else {
      // Tide-smoothed sand boulder
      const rad = 0.3 + rng() * 0.28
      kit.add(rock(rad, 110 + i), ['#97A69B', '#C3CEC4'], {
        at: [x, y + rad * 0.38, z],
      })
    }
  }
}

function addUnderwaterFlora(flora: Kit, rng: ReturnType<typeof seeded>) {
  // Swaying Lagoon kelp clusters around the basin & shelf
  const kelpClusters: readonly [number, number, number][] = [
    [30.5, 49.5, 1.35],
    [38.2, 46.5, 1.25],
    [35.8, 53.2, 1.4],
    [25.2, 46.8, 1.05],
    [32.5, 42.8, 1.0],
    [39.8, 41.2, 0.95],
    [22.4, 43.2, 0.85],
    [43.5, 33.8, 0.85],
  ]
  for (const [cx, cz, heightScale] of kelpClusters) {
    for (let f = 0; f < 4; f++) {
      const a = (f / 4) * Math.PI * 2 + rng() * 0.8
      const dist = 0.35 + rng() * 0.75
      const kx = cx + Math.cos(a) * dist
      const kz = cz + Math.sin(a) * dist
      const ky = waterFloorAt(kx, kz)
      const h = Math.min(Math.max(-ky - 0.32, 0.45), 1.65 * heightScale)
      if (h < 0.4) continue
      const col: [string, string] = f % 2 === 0 ? ['#3E8B78', '#79BE9C'] : ['#4E9B84', '#8AD1AA']
      flora.add(leaf(h, 0.24, 0.42, 4), col, {
        at: [kx, ky, kz],
        rot: [(rng() - 0.5) * 0.18, rng() * Math.PI * 2, (rng() - 0.5) * 0.18],
      })
    }
  }

  // Pond lily-pad underwater stalks & cozy pondweed
  const pondWeeds: readonly [number, number][] = [
    [25.2, -11.4],
    [31.6, -7.4],
    [30.4, -12.0],
    [24.4, -6.8],
    [33.8, -8.8],
    [26.5, -13.2],
  ]
  for (const [px, pz] of pondWeeds) {
    const py = waterFloorAt(px, pz)
    const depth = POND_LEVEL - py
    if (depth < 0.45) continue
    flora.add(peg(0.036, depth * 0.92, 5), ['#4F8F5C', '#7BB87D'], {
      at: [px, py, pz],
      rot: [(rng() - 0.5) * 0.14, 0, (rng() - 0.5) * 0.14],
    })
  }

  // Hidden Blue submerged moat reeds
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.25
    const r = 6.5 + (i % 2) * 2.2
    const hx = hiddenCenter[0] + Math.cos(a) * r
    const hz = hiddenCenter[1] + Math.sin(a) * r
    const hy = waterFloorAt(hx, hz)
    const h = Math.min(Math.max(2.3 - hy, 0.35), 0.95)
    if (h < 0.35) continue
    flora.add(leaf(h, 0.18, 0.32, 3), ['#3F7E8D', '#76B8C4'], {
      at: [hx, hy, hz],
      rot: [0.1, a, -0.1],
    })
  }
}

/**
 * Builds the three lightweight merged geometries for all five underwater
 * environments (landmarks, swaying kelp/flora, and glowing crystals).
 */
export function buildUnderwaterGeometries(): UnderwaterGeometrySet {
  const rng = seeded(505)
  const landmarks = new Kit()
  const flora = new Kit()
  const glow = new Kit()

  const boat = UNDERWATER_LANDMARK_BY_ID['sunken-rowboat'].at
  addSunkenRowboat(landmarks, boat[0], waterFloorAt(boat[0], boat[1]), boat[1])

  const pearls = UNDERWATER_LANDMARK_BY_ID['pearl-bed'].at
  addPearlBed(landmarks, glow, pearls[0], waterFloorAt(pearls[0], pearls[1]), pearls[1])

  const nook = UNDERWATER_LANDMARK_BY_ID['frog-hole-nook'].at
  addFrogHoleNook(landmarks, nook[0], waterFloorAt(nook[0], nook[1]), nook[1])

  addCrystalCreekBed(landmarks, glow, rng)

  const passage = UNDERWATER_LANDMARK_BY_ID['hidden-passage'].at
  addHiddenBluePassage(landmarks, glow, passage[0], waterFloorAt(passage[0], passage[1]), passage[1])

  addSeaEdgeDetails(landmarks, rng)
  addUnderwaterFlora(flora, rng)

  return {
    landmarks: landmarks.build(),
    flora: flora.build(),
    glow: glow.build(),
  }
}
