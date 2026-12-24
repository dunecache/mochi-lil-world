import * as THREE from 'three'
import { Kit, ball, box, heartShape, peg, puffy, ring, starShape, tube, turned, type Place, type Tone, type V3 } from './kit'
import { BIOME_WATER_Y, BIOMES, CREEK_LINE, BRIDGE, DOCK, CREEK_CROSSING, FOREST_GROVE, HOLLOW_PATH, FOREST_PATH, MEADOW_PATH, STARS, biomeGround, bridgeDeck, gatewayY, starsGround, starsRim, terrain, type BiomeDisc, type Gateway, type XZ } from './layout'
import { srgb } from '../lib/clay'
import { seeded } from './random'

const TAU = Math.PI * 2
const WOOD: Tone = ['#C08A5C', '#DDAA79']
const PALE: Tone = ['#D9AE80', '#F0CD9F']
const DARK = '#9C6A47'
const CREAM: Tone = ['#F6E2C3', '#FFF5E0']
const STONE: Tone = ['#CBB9A3', '#EADCC8']

export interface Built {
  solid: THREE.BufferGeometry
  /** Self-lit parts, if any. */
  glow?: THREE.BufferGeometry
}

// ---------------------------------------------------------------------------
// Cottage. Origin on the ground in the middle of the floor, door towards +Z.
// ---------------------------------------------------------------------------
export function cottage(): Built {
  const k = new Kit()
  const g = new Kit()
  const [HW, D, EAVE, APEX] = [3, 5.4, 3.05, 5.9] // half width, depth, eave height, ridge height

  const span = HW + 1.05
  const roofY = (x: number) => APEX + 0.35 - (APEX - EAVE + 0.95) * (1 - (1 - Math.min(Math.abs(x) / span, 1)) ** 1.32)

  // walls: one plump outline, pushed back, following the underside of the roof
  const wall = new THREE.Shape()
  wall.moveTo(-HW, 0)
  for (let i = 0; i <= 12; i++) {
    const x = (i / 6 - 1) * (HW + 0.1)
    wall.lineTo(x, roofY(x) - 0.46)
  }
  wall.lineTo(HW, 0)
  wall.closePath()
  k.add(puffy(wall, D, 0.18), ['#FBE9CB', '#FFF6E4'], { at: [0, -0.1, 0] })
  k.add(box(2 * HW + 0.75, 0.62, D + 0.45, 0.24), STONE, { at: [0, 0.05, 0] })

  // roof: flared, thick, hand-shingled
  const roof = new THREE.Shape()
  const N = 16
  for (let i = 0; i <= N; i++) {
    const x = -span + (2 * span * i) / N
    roof[i ? 'lineTo' : 'moveTo'](x, roofY(x))
  }
  for (let i = N; i >= 0; i--) {
    const x = (-span + (2 * span * i) / N) * 0.985
    roof.lineTo(x, roofY(x) - 0.3 - 0.1 * (1 - Math.abs(x) / span))
  }
  const RD = D + 1.3
  k.add(puffy(roof, RD, 0.12, 4), ['#E27C78', '#EE938B'])
  const shingles = ['#F0908A', '#F6A299', '#EB847F', '#F4988F']
  const steps = 8
  for (const side of [-1, 1])
    for (let row = 0; row < steps; row++) {
      const q = (x: number) => new THREE.Vector2(x * span, roofY(x * span))
      const t = 1 - row / steps
      const a = q(t)
      const b = q(t - 0.02)
      const slope = Math.atan2(b.y - a.y, a.x - b.x)
      const n = 8
      for (let i = 0; i < n; i++) {
        const z = ((i + (row % 2) * 0.5 - (n - 0.5) / 2) / n) * RD
        if (Math.abs(z) > RD / 2 - 0.48) continue
        k.add(ball(0.5, 1), shingles[(row * 3 + i * 5) % 4], { at: [side * (a.x - 0.2 * Math.cos(slope)), a.y + 0.1 + 0.2 * Math.sin(slope), z], rot: [0, 0, side * -slope], scale: [0.88, 0.2, 0.9] })
      }
    }
  for (let i = 0; i < 9; i++) k.add(ball(0.3, 1), '#E8807C', { at: [0, APEX + 0.44, ((i - 4) / 9) * RD], scale: [1, 0.62, 1.35] })
  // bargeboard along the front gable
  k.add(tube([[-span + 0.05, roofY(span) - 0.05, 0], [-span * 0.5, roofY(span * 0.5) - 0.12, 0], [0, APEX + 0.2, 0], [span * 0.5, roofY(span * 0.5) - 0.12, 0], [span - 0.05, roofY(span) - 0.05, 0]], () => 0.17, 22, 7), ['#FFEAD2', '#FFF6E6'], { at: [0, 0.03, RD / 2 + 0.05] })

  const front = D / 2
  // door: rounded planks, frame, heart window, knob
  const arch = (w: number, h: number) => {
    const s = new THREE.Shape()
    s.moveTo(-w, 0)
    s.lineTo(-w, h - w)
    s.absarc(0, h - w, w, Math.PI, 0, true)
    s.lineTo(w, 0)
    s.closePath()
    return s
  }
  k.add(puffy(arch(0.78, 2.2), 0.3, 0.09), '#A87248', { at: [0, 0.24, front + 0.05] })
  k.add(puffy(arch(0.62, 2.02), 0.3, 0.06), ['#C98A58', '#DFA673'], { at: [0, 0.26, front + 0.13] })
  for (const x of [-0.31, 0, 0.31]) k.add(box(0.035, 1.55, 0.03, 0.01), '#AF7549', { at: [x, 1.08, front + 0.285] })
  k.add(puffy(heartShape(0.19), 0.1, 0.03), '#F28C92', { at: [0, 1.72, front + 0.29] })
  k.add(ball(0.075, 1), '#FFD56E', { at: [0.42, 1.12, front + 0.33] })
  // two broad stone steps
  k.add(box(2.1, 0.26, 0.9, 0.12), STONE, { at: [0, 0.1, front + 0.55] }).add(box(2.7, 0.2, 0.9, 0.1), STONE, { at: [0, 0, front + 1.15] })
  k.add(box(1.1, 0.05, 0.42, 0.02), '#F4A9A6', { at: [0, 0.25, front + 0.6] })

  // windows
  const pane = (x: number, y: number, w: number, h: number, place: (v: V3) => Place, boxed = true) => {
    k.add(box(w + 0.34, h + 0.34, 0.2, 0.09), PALE, place([x, y, 0]))
    g.add(box(w, h, 0.2, 0.09), '#FFFFFF', place([x, y, 0.04]))
    k.add(box(0.075, h, 0.08, 0.03), PALE, place([x, y, 0.13])).add(box(w, 0.075, 0.08, 0.03), PALE, place([x, y, 0.13]))
    if (!boxed) return
    k.add(box(w + 0.5, 0.34, 0.44, 0.1), WOOD, place([x, y - h / 2 - 0.3, 0.26]))
    for (let i = 0; i < 7; i++) {
      const fx = x + ((i - 3) / 7) * (w + 0.3)
      k.add(ball(0.17, 1), ['#7CBF77', '#A5D788'], place([fx, y - h / 2 - 0.12, 0.27 + (i % 2) * 0.08]))
      k.add(ball(0.1, 1), ['#F7A3AE', '#FFF1DC', '#FFD977'][i % 3], place([fx + 0.03, y - h / 2 + 0.03 + (i % 2) * 0.05, 0.36 - (i % 2) * 0.09]))
    }
  }
  for (const x of [-1.87, 1.87]) pane(x, 1.95, 0.92, 1.02, (v) => ({ at: [v[0], v[1], front + v[2]] }))
  for (const s of [-1, 1]) pane(0.2, 1.95, 1.1, 1, ([a, b, c]) => ({ at: [s * (HW + 0.09 + c), b, -a * s], rot: [0, (s * Math.PI) / 2, 0] }))
  // round attic window
  k.add(ring(0.42, 0.1), PALE, { at: [0, 4.12, front + 0.05] })
  g.add(turned([[0, 0.09], [0.36, 0.08], [0.41, 0], [0, -0.02]], 18, 2), '#FFFFFF', { at: [0, 4.12, front + 0.02], rot: [Math.PI / 2, 0, 0] })
  k.add(box(0.07, 0.78, 0.06, 0.02), PALE, { at: [0, 4.12, front + 0.11] }).add(box(0.78, 0.07, 0.06, 0.02), PALE, { at: [0, 4.12, front + 0.11] })

  // chimney
  k.add(box(0.95, 2.3, 0.95, 0.2), ['#D9BFA3', '#EBD6BC'], { at: [1.7, 5.25, -1.1] }).add(box(1.2, 0.34, 1.2, 0.14), ['#E58E85', '#F2A79D'], { at: [1.7, 6.42, -1.1] })
  for (const [x, y, z, w] of [[1.7, 5.7, -0.6, 0.4], [1.4, 5.95, -0.62, 0.3], [1.95, 5.35, -0.6, 0.32]]) k.add(box(w, 0.2, 0.1, 0.05), '#CDAE8F', { at: [x, y, z] })

  // climbing roses on one corner
  for (let i = 0; i < 16; i++) {
    const y = 0.4 + i * 0.17
    k.add(ball(0.24 + 0.08 * Math.sin(i * 2.1), 1), ['#78BC74', '#A8D98A'], { at: [HW + 0.02 + 0.13 * Math.sin(i * 1.3), y, front - 0.05 + 0.13 * Math.cos(i * 1.9)] })
    if (i % 2) k.add(ball(0.12, 1), i % 4 === 1 ? '#F7A3AE' : '#FFE0DE', { at: [HW + 0.16 + 0.1 * Math.sin(i * 1.3), y + 0.06, front + 0.2] })
  }
  return { solid: k.build(), glow: g.build() }
}

// ---------------------------------------------------------------------------
// Lighthouse
// ---------------------------------------------------------------------------
export function lighthouse(): Built {
  const k = new Kit()
  const g = new Kit()
  const H = 8.6
  const r = (y: number) => 1.62 - 0.62 * (y / H) ** 0.8
  const bands = 6
  for (let i = 0; i < bands; i++) {
    const [a, b] = [(i / bands) * H, ((i + 1) / bands) * H]
    const m = (a + b) / 2
    k.add(turned([[r(a), a], [r(m) + 0.045, m], [r(b), b]], 24, 3), i % 2 ? ['#FFF0D8', '#FFF7E8'] : ['#EE857E', '#F49A90'])
  }
  k.add(turned([[0, 0.1], [2.1, 0.05], [2.15, 0.4], [1.75, 0.55]], 24, 3), STONE)
  // gallery and railing
  k.add(turned([[0.9, H - 0.15], [1.5, H + 0.05], [1.55, H + 0.24], [0.9, H + 0.3]], 24, 3), CREAM)
  for (let i = 0; i < 12; i++) k.add(peg(0.045, 0.55, 6), '#FFF3DE', { at: [Math.cos((i / 12) * TAU) * 1.4, H + 0.2, Math.sin((i / 12) * TAU) * 1.4] })
  k.add(new THREE.TorusGeometry(1.4, 0.055, 6, 28), '#F2948B', { at: [0, H + 0.74, 0], rot: [Math.PI / 2, 0, 0] })
  // lamp room
  g.add(turned([[0.72, H + 0.25], [0.78, H + 0.8], [0.72, H + 1.4]], 18, 2), '#FFFFFF')
  for (let i = 0; i < 6; i++) k.add(peg(0.055, 1.2, 6), '#FFF3DE', { at: [Math.cos((i / 6) * TAU) * 0.8, H + 0.24, Math.sin((i / 6) * TAU) * 0.8] })
  k.add(turned([[1.08, H + 1.36], [1.12, H + 1.48], [0.86, H + 1.92], [0.32, H + 2.3], [0, H + 2.36]], 22, 3), ['#E87B76', '#F6A097'])
  k.add(turned([[0, H + 1.34], [1.08, H + 1.36]], 22, 1), '#E0928A').add(ball(0.17, 2), '#FFD977', { at: [0, H + 2.52, 0] })
  // door and little windows, facing the beach (local +Z)
  const door = new THREE.Shape()
  door.moveTo(-0.5, 0)
  door.lineTo(-0.5, 1.05)
  door.absarc(0, 1.05, 0.5, Math.PI, 0, true)
  door.lineTo(0.5, 0)
  k.add(puffy(door, 0.5, 0.1), CREAM, { at: [0, 0.4, 1.5], scale: 1.18 }).add(puffy(door, 0.5, 0.07), ['#C98A58', '#DFA673'], { at: [0, 0.44, 1.6] })
  k.add(ball(0.06, 1), '#FFD56E', { at: [0.3, 1.15, 1.88] })
  for (const [a, y] of [[0.15, 3.7], [-0.9, 5.4], [0.5, 7]]) {
    const d = r(y)
    const at = (e: number): V3 => [Math.sin(a) * (d + e), y, Math.cos(a) * (d + e)]
    k.add(ball(0.33, 2), CREAM, { at: at(0), rot: [0, a, 0], scale: [1, 1.25, 0.35] })
    g.add(ball(0.23, 1), '#FFFFFF', { at: at(0.06), rot: [0, a, 0], scale: [1, 1.3, 0.35] })
  }
  return { solid: k.build(), glow: g.build() }
}

// ---------------------------------------------------------------------------
// Bridge and dock, in world space so they meet the ground exactly
// ---------------------------------------------------------------------------
export function bridge() {
  const k = new Kit()
  const { x, z, half, width } = BRIDGE
  const n = 24
  for (let i = 0; i <= n; i++) {
    const zz = z - half + (2 * half * i) / n
    const tilt = Math.atan2(bridgeDeck(zz + 0.1) - bridgeDeck(zz - 0.1), 0.2)
    k.add(box(2 * width + 0.5 + (i % 3) * 0.05, 0.16, 0.5, 0.06), i % 2 ? ['#D6A371', '#E8BC8B'] : ['#CC9664', '#DFAE7C'], { at: [x, bridgeDeck(zz) - 0.08, zz], rot: [-tilt, 0, 0] })
  }
  for (const s of [-1, 1]) {
    const rail = (lift: number, r: number, tone: Tone) =>
      k.add(tube([-1, -0.5, 0, 0.5, 1].map((t): V3 => [x + s * (width + 0.12), bridgeDeck(z + t * half * 0.98) + lift, z + t * half * 0.98]), () => r, 24, 7), tone)
    rail(0.98, 0.085, PALE)
    rail(0.52, 0.055, WOOD)
    rail(-0.2, 0.12, WOOD)
    for (let i = 0; i <= 6; i++) {
      const zz = z + (i / 3 - 1) * half * 0.98
      const end = i === 0 || i === 6
      k.add(peg(end ? 0.15 : 0.085, end ? 1.75 : 1.35), WOOD, { at: [x + s * (width + 0.12), bridgeDeck(zz) - 0.4, zz] })
      if (end) k.add(ball(0.19, 1), '#F3B0A5', { at: [x + s * (width + 0.12), bridgeDeck(zz) + 1.36, zz] })
    }
  }
  return k.build()
}

export function dock(): Built {
  const k = new Kit()
  const g = new Kit()
  const [ax, az] = DOCK.from
  const [bx, bz] = DOCK.to
  const len = Math.hypot(bx - ax, bz - az)
  const yaw = Math.atan2(bx - ax, bz - az)
  const at = (t: number, side: number, y: number): V3 => [ax + (bx - ax) * t + Math.cos(yaw) * side, y, az + (bz - az) * t - Math.sin(yaw) * side]
  const n = Math.round(len / 0.55)
  for (let i = 0; i <= n; i++) k.add(box(2 * DOCK.width + (i % 3) * 0.08, 0.15, 0.48, 0.06), i % 2 ? ['#D9AA7A', '#ECC495'] : ['#CE9B6A', '#E1B283'], { at: at(i / n, 0, DOCK.y - 0.08), rot: [0, yaw, 0] })
  for (let i = 0; i < 5; i++)
    for (const s of [-1, 1]) {
      const t = 0.3 + i * 0.172
      k.add(peg(0.15, 3.1), WOOD, { at: at(t, s * (DOCK.width + 0.05), -1.6) }).add(ball(0.17, 1), CREAM, { at: at(t, s * (DOCK.width + 0.05), 1.5), scale: [1, 0.6, 1] })
      if (i < 4) k.add(tube([at(t, s * (DOCK.width + 0.05), 1.3), at(t + 0.086, s * (DOCK.width + 0.05), 1.02), at(t + 0.172, s * (DOCK.width + 0.05), 1.3)], () => 0.04, 8, 5), '#F3DDB6')
    }
  const lamp = lantern()
  const end = at(0.965, -DOCK.width + 0.3, DOCK.y - 0.05)
  k.put(lamp.solid, { at: end, rot: [0, yaw + 0.8, 0] })
  g.put(lamp.glow!, { at: end, rot: [0, yaw + 0.8, 0] })
  k.put(crate(), { at: at(0.86, 0.75, DOCK.y), rot: [0, yaw + 0.3, 0], scale: 0.9 })
  return { solid: k.build(), glow: g.build() }
}

export function boat() {
  const s = new THREE.Shape()
  s.moveTo(0, 1.7)
  s.bezierCurveTo(0.95, 0.9, 0.95, -0.7, 0.55, -1.4)
  s.lineTo(-0.55, -1.4)
  s.bezierCurveTo(-0.95, -0.7, -0.95, 0.9, 0, 1.7)
  const hole = new THREE.Path()
  hole.moveTo(0, 1.3)
  hole.bezierCurveTo(0.65, 0.7, 0.7, -0.6, 0.42, -1.15)
  hole.lineTo(-0.42, -1.15)
  hole.bezierCurveTo(-0.7, -0.6, -0.65, 0.7, 0, 1.3)
  const rimmed = s.clone()
  rimmed.holes.push(hole)
  return new Kit()
    .add(puffy(s, 0.36, 0.1).rotateX(Math.PI / 2), ['#EE857E', '#F49A90'], { at: [0, 0.05, 0] })
    .add(puffy(rimmed, 0.5, 0.08).rotateX(Math.PI / 2), CREAM, { at: [0, 0.36, 0] })
    .add(box(1.25, 0.1, 0.36, 0.04), WOOD, { at: [0, 0.4, -0.15] })
    .add(peg(0.05, 2.3), WOOD, { at: [0, 0.1, 0.45] })
    .add(puffy(new THREE.Shape([[0, 0], [0, 1.75], [-1.05, 0.1]].map(([x, y]) => new THREE.Vector2(x, y))), 0.08, 0.035), ['#FFE3D3', '#FFF8EA'], { at: [-0.02, 0.62, 0.45], rot: [0, 1.4, 0] })
    .build()
}

// ---------------------------------------------------------------------------
// Garden furniture
// ---------------------------------------------------------------------------
export function lantern(): Built {
  const k = new Kit()
    .add(tube([[0, -0.1, 0], [0, 1.7, 0], [0.12, 2.12, 0], [0.5, 2.18, 0]], (t) => 0.075 - 0.02 * t, 12, 7), WOOD)
    .add(ball(0.16, 1), WOOD, { at: [0, 0.05, 0], scale: [1, 0.6, 1] })
    .add(turned([[0, 2.06], [0.2, 1.96], [0.25, 1.86], [0, 1.88]], 10, 2), '#F0908A', { at: [0.5, 0, 0] })
    .add(turned([[0, 1.4], [0.18, 1.4], [0.2, 1.47], [0, 1.48]], 10, 2), DARK, { at: [0.5, 0, 0] })
  for (let i = 0; i < 4; i++) k.add(peg(0.018, 0.42, 4), DARK, { at: [0.5 + Math.cos(i * 1.57) * 0.17, 1.46, Math.sin(i * 1.57) * 0.17] })
  return { solid: k.build(), glow: new Kit().add(ball(0.145, 2), '#FFFFFF', { at: [0.5, 1.66, 0], scale: [1, 1.2, 1] }).build() }
}

export function bench() {
  const k = new Kit()
  for (const z of [-0.2, 0.1]) k.add(box(1.9, 0.11, 0.26, 0.05), PALE, { at: [0, 0.52, z] })
  for (const y of [0.88, 1.16]) k.add(box(1.9, 0.2, 0.09, 0.045), PALE, { at: [0, y, -0.4 - (y - 0.88) * 0.18], rot: [-0.16, 0, 0] })
  for (const x of [-0.76, 0.76]) k.add(peg(0.075, 1.3), WOOD, { at: [x, -0.05, -0.4], rot: [-0.1, 0, 0] }).add(peg(0.075, 0.55), WOOD, { at: [x, -0.05, 0.16] })
  return k.add(puffy(heartShape(0.11), 0.06, 0.02), '#F28C92', { at: [0, 1.17, -0.38], rot: [-0.16, 0, 0] }).build()
}

export function birdhouse() {
  const s = new THREE.Shape()
  s.moveTo(-0.26, 0)
  s.lineTo(-0.3, 0.42)
  s.lineTo(0, 0.74)
  s.lineTo(0.3, 0.42)
  s.lineTo(0.26, 0)
  return new Kit()
    .add(peg(0.07, 2.3), WOOD)
    .add(puffy(s, 0.5, 0.05), ['#FBE3C4', '#FFF4E0'], { at: [0, 2.22, 0] })
    .add(box(0.58, 0.1, 0.72, 0.045), ['#9FCBE6', '#BFE0F0'], { at: [-0.19, 2.86, 0], rot: [0, 0, 0.8] })
    .add(box(0.58, 0.1, 0.72, 0.045), ['#9FCBE6', '#BFE0F0'], { at: [0.19, 2.86, 0], rot: [0, 0, -0.8] })
    .add(ball(0.115, 1), '#8D5E40', { at: [0, 2.55, 0.25], scale: [1, 1, 0.3] })
    .add(peg(0.025, 0.2, 5), DARK, { at: [0, 2.38, 0.2], rot: [Math.PI / 2, 0, 0] })
    .build()
}

export function crate() {
  const k = new Kit().add(box(0.78, 0.7, 0.78, 0.06), ['#C28E5F', '#D9A878'], { at: [0, 0.36, 0] })
  for (const y of [0.13, 0.36, 0.59]) for (const a of [0, 1.5708, 3.1416, 4.7124]) k.add(box(0.86, 0.19, 0.07, 0.03), PALE, { at: [Math.sin(a) * 0.4, y, Math.cos(a) * 0.4], rot: [0, a, 0] })
  return k.build()
}

export const pot = (tone: Tone = ['#E8907C', '#F6AE96'], bloom = '#F7A3AE') => {
  const k = new Kit().add(turned([[0, 0], [0.26, 0.01], [0.36, 0.42], [0.42, 0.45], [0.42, 0.56], [0.34, 0.56], [0, 0.5]], 14, 2), tone)
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05
    k.add(ball(0.19, 1), ['#74BB74', '#A6D888'], { at: [Math.cos(a) * 0.17, 0.68 + (i % 2) * 0.1, Math.sin(a) * 0.17] }, 0.01)
    k.add(ball(0.1, 1), i % 3 ? bloom : '#FFF3DC', { at: [Math.cos(a + 0.4) * 0.24, 0.85 + (i % 2) * 0.09, Math.sin(a + 0.4) * 0.24] }, 0.015)
  }
  return k.build()
}

export function wateringCan() {
  return new Kit()
    .add(turned([[0, 0], [0.33, 0.01], [0.36, 0.1], [0.33, 0.55], [0.24, 0.64], [0, 0.62]], 16, 2), ['#8CC4DE', '#B3DDEC'])
    .add(tube([[0.28, 0.2, 0], [0.6, 0.45, 0], [0.82, 0.76, 0]], (t) => 0.085 - 0.03 * t, 6, 7), '#9FD0E4')
    .add(turned([[0, 0.08], [0.15, 0.06], [0.05, -0.06]], 10, 2), '#8CC4DE', { at: [0.85, 0.8, 0], rot: [0, 0, -0.75] })
    .add(ring(0.25, 0.042), '#7DB6D2', { at: [-0.32, 0.42, 0] })
    .add(new THREE.TorusGeometry(0.22, 0.042, 6, 14, Math.PI), '#7DB6D2', { at: [0, 0.6, 0] })
    .build()
}

export function wheelbarrow() {
  const tub = new THREE.Shape([[-0.72, 0.62], [0.78, 0.62], [0.5, 0], [-0.46, 0]].map(([x, y]) => new THREE.Vector2(x, y)))
  const k = new Kit()
    .add(puffy(tub, 0.95, 0.09), ['#7FBFA0', '#A8DBB9'], { at: [0, 0.5, 0] })
    .add(new THREE.TorusGeometry(0.27, 0.085, 7, 16), DARK, { at: [0.86, 0.33, 0] })
    .add(ball(0.11, 1), '#FFD977', { at: [0.86, 0.33, 0] })
  for (const s of [-1, 1])
    k.add(tube([[0.88, 0.33, s * 0.14], [0.1, 0.5, s * 0.4], [-1.45, 0.86, s * 0.46]], () => 0.055, 8, 6), WOOD)
      .add(peg(0.055, 0.6), WOOD, { at: [-0.5, -0.02, s * 0.38] })
      .add(peg(0.075, 0.32), '#F0908A', { at: [-1.6, 0.89, s * 0.465], rot: [0, 0, -Math.PI / 2 + 0.2] })
  k.add(ball(0.55, 2), ['#A97752', '#C2906A'], { at: [0.03, 1.08, 0], scale: [1.15, 0.34, 0.72] })
  return k.build()
}

export function mailbox() {
  const s = new THREE.Shape()
  s.moveTo(-0.26, 0)
  s.lineTo(-0.26, 0.26)
  s.absarc(0, 0.26, 0.26, Math.PI, 0, true)
  s.lineTo(0.26, 0)
  return new Kit()
    .add(peg(0.075, 1.15), WOOD, { at: [0, -0.05, 0] })
    .add(puffy(s, 0.85, 0.07), ['#EE857E', '#F8A79D'], { at: [0, 1.05, 0] })
    .add(puffy(heartShape(0.13), 0.06, 0.02), '#FFF3DE', { at: [0, 1.36, 0.43] })
    .add(box(0.05, 0.42, 0.06, 0.02), '#FFD977', { at: [0.36, 1.5, 0.05] })
    .add(box(0.05, 0.16, 0.26, 0.02), '#FFD977', { at: [0.36, 1.66, -0.06] })
    .build()
}

/** Wooden board on posts. The lettering is a separate textured face. */
export function signpost(w: number, h: number, y: number) {
  const k = new Kit().add(box(w, h, 0.16, 0.08), PALE, { at: [0, y, 0] })
  const legs = w > 1.8 ? [-w * 0.34, w * 0.34] : [0]
  for (const x of legs) k.add(peg(0.09, y + h / 2 + 0.16), WOOD, { at: [x, -0.1, -0.11] })
  return k.build()
}

export function fence(points: XZ[], { height = 0.85, tone = ['#E9D3B0', '#FFF5E2'] as Tone, picket = false } = {}) {
  const k = new Kit()
  let carry = 0
  const gap = picket ? 0.42 : 1.25
  let last: V3 | null = null
  for (let i = 0; i < points.length - 1; i++) {
    const [a, b] = [points[i], points[i + 1]]
    const len = Math.hypot(b[0] - a[0], b[1] - a[1])
    const yaw = Math.atan2(b[0] - a[0], b[1] - a[1])
    for (let d = carry; d < len || (i === points.length - 2 && d < len + 0.2); d += gap) {
      const t = Math.min(d / len, 1)
      const [x, z] = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]
      const y = terrain(x, z)
      if (picket) k.add(box(0.09, height, 0.24, 0.045), tone, { at: [x, y + height / 2 - 0.05, z], rot: [0, yaw, 0] }).add(ball(0.13, 0), tone, { at: [x, y + height - 0.05, z], scale: [0.36, 0.8, 0.92], rot: [0, yaw, 0] })
      else k.add(peg(0.1, height + 0.12), tone, { at: [x, y - 0.1, z] })
      if (last)
        for (const lift of [0.34, 0.74]) k.add(tube([[last[0], last[1] + height * lift, last[2]], [(last[0] + x) / 2, (last[1] + y) / 2 + height * lift + 0.015, (last[2] + z) / 2], [x, y + height * lift, z]], () => (picket ? 0.04 : 0.058), 2, 5), tone)
      last = [x, y, z]
      carry = d + gap - len
    }
  }
  return k.build()
}

export function parasol() {
  const k = new Kit().add(peg(0.06, 2.9), CREAM, { at: [0, -0.2, 0] })
  const n = 10
  for (let i = 0; i < n; i++) {
    const seg = new THREE.SphereGeometry(1.75, 4, 6, (i / n) * TAU, TAU / n, 0, 1.12)
    k.add(seg, i % 2 ? '#FFF4E0' : ['#F08C86', '#F6A59B'], { at: [0, 1.45, 0], scale: [1, 0.72, 1] })
  }
  return k.add(ball(0.1, 1), '#FFD977', { at: [0, 2.76, 0] }).build()
}

/** Tea for two on the lawn below the cottage. */
export function picnic() {
  const k = new Kit()
  const n = 6
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const odd = (i + j) % 2
      k.add(box(0.62, 0.09, 0.62, 0.035), odd ? '#FFF4E0' : i % 2 ? '#F6AFA8' : '#F19A95', { at: [(i - 2.5) * 0.58, 0.05 + 0.02 * Math.sin(i * 2 + j), (j - 2.5) * 0.58] })
    }
  const basket = ['#C58F5C', '#E3B684'] as const
  k.add(turned([[0, 0], [0.42, 0.02], [0.52, 0.3], [0.56, 0.5], [0.5, 0.52], [0, 0.48]], 16, 3), basket, { at: [-1, 0.09, -0.9] })
  for (const y of [0.14, 0.3, 0.48]) k.add(ring(0.47 + y * 0.18, 0.045), '#D9A671', { at: [-1, 0.09 + y, -0.9], rot: [Math.PI / 2, 0, 0] })
  k.add(ring(0.47, 0.045, Math.PI), '#C58F5C', { at: [-1, 0.6, -0.9], rot: [0, 0.6, 0] })
  for (const [x, z, r] of [[-1.15, -0.8, 0.17], [-0.85, -0.95, 0.18], [-1, -0.68, 0.15], [-1.05, -1.1, 0.16]]) k.add(ball(r, 1), ['#E9605F', '#F58079'], { at: [x, 0.68, z], scale: [1, 1.15, 1] })
  // teapot
  k.add(ball(0.32, 2), ['#8FC5DD', '#C2E5F2'], { at: [0.75, 0.38, -0.75], scale: [1.1, 0.92, 1.1] })
  k.add(ball(0.16, 1), '#FFF4E0', { at: [0.75, 0.68, -0.75], scale: [1, 0.45, 1] }).add(ball(0.065, 1), '#F28C92', { at: [0.75, 0.78, -0.75] })
  k.add(tube([[1.02, 0.34, -0.75], [1.2, 0.42, -0.75], [1.3, 0.62, -0.75]], (t) => 0.075 - 0.03 * t, 5, 7), '#A9D6E8')
  k.add(ring(0.16, 0.035, Math.PI * 1.3), '#A9D6E8', { at: [0.4, 0.4, -0.75], rot: [0, 0, Math.PI * 0.35] })
  // cups, plate, cake
  for (const [x, z] of [[0.2, 0.55], [1.2, 0.2]]) k.add(turned([[0, 0], [0.12, 0.01], [0.17, 0.18], [0.14, 0.18], [0, 0.12]], 12, 3), ['#FBC6C2', '#FFF4E8'], { at: [x, 0.11, z] })
  k.add(turned([[0, 0], [0.4, 0.02], [0.46, 0.08], [0, 0.06]], 18, 2), '#FFFDF6', { at: [-0.35, 0.1, 0.15] })
  k.add(turned([[0, 0], [0.31, 0.01], [0.32, 0.26], [0.26, 0.31], [0, 0.31]], 16, 3), ['#E9B877', '#FFF1DC'], { at: [-0.35, 0.15, 0.15] }).add(ball(0.11, 1), ['#E9605F', '#F58079'], { at: [-0.35, 0.54, 0.15], scale: [1, 1.2, 1] })
  // cushions
  k.add(ball(0.5, 2), ['#C7B2EC', '#DCCDF6'], { at: [-1.1, 0.2, 1.05], scale: [1, 0.34, 1] }).add(ball(0.5, 2), ['#F7D27E', '#FFE6A8'], { at: [1.15, 0.2, 1.2], scale: [1, 0.34, 1] })
  return k.build()
}

/** Tree-stump seat. */
export function stump() {
  return new Kit()
    .add(turned([[0.52, -0.2], [0.42, 0.1], [0.4, 0.42], [0.36, 0.5], [0, 0.5]], 14, 3), ['#A9764C', '#C99467'])
    .add(turned([[0.33, 0], [0.32, 0.03], [0, 0.03]], 14, 2), '#F0CF9F', { at: [0, 0.49, 0] })
    .add(ring(0.17, 0.014), '#D3A878', { at: [0, 0.525, 0], rot: [Math.PI / 2, 0, 0] })
    .build()
}

/** Mochi's exercise ball: hoops here, the clear shell is drawn separately. */
export function hamsterBall() {
  const k = new Kit().add(new THREE.TorusGeometry(1, 0.05, 8, 40), ['#F28C92', '#FBB4B4'])
  for (const s of [-1, 1]) k.add(new THREE.TorusGeometry(0.42, 0.045, 7, 24), '#FFF1DA', { at: [0, 0, s * 0.905] })
  for (let i = 0; i < 6; i++) k.add(new THREE.TorusGeometry(1, 0.018, 5, 14, 1.12), '#FFF6E6', { rot: [0, Math.PI / 2, 0], at: [0, 0, 0] })
  return k.build()
}

// ---------------------------------------------------------------------------
// Starry island
// ---------------------------------------------------------------------------
export function starryIsland(): Built {
  const top = new THREE.BufferGeometry()
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const rings = 26
  const seg = 72
  const c = new THREE.Color()
  const grass = [srgb('#C9F0AC'), srgb('#B4E6AE'), srgb('#DDF6C8')]
  const under = ['#EFD9EC', '#E1CCEE', '#D2C2EE', '#C6BCEE'].map(srgb)
  for (let i = 0; i <= rings; i++)
    for (let j = 0; j < seg; j++) {
      const a = (j / seg) * TAU
      const R = starsRim(a)
      let x, y, z
      if (i <= 12) {
        const t = i / 12
        x = Math.cos(a) * R * t
        z = Math.sin(a) * R * t
        y = starsGround(STARS.x + x, STARS.z + z) - 0.25 * Math.max(t - 0.85, 0) ** 2 * 44
        c.copy(grass[0]).lerp(grass[1], t).lerp(grass[2], 0.35 + 0.25 * Math.sin(x * 0.9) * Math.cos(z * 1.1))
      } else {
        const t = (i - 12) / (rings - 12)
        const lump = 1 + 0.09 * Math.sin(a * 7 + t * 5) * Math.sin(t * 9) + 0.05 * Math.sin(a * 13 - t * 8)
        const r = R * (1 - t ** 1.35) * (1 + 0.1 * Math.sin(t * Math.PI)) * (0.985 * lump)
        x = Math.cos(a) * r
        z = Math.sin(a) * r
        y = STARS.y - 0.35 - 7.4 * t ** 0.82
        const s = Math.min(t * 3.2, 2.999)
        c.copy(under[Math.floor(s)]).lerp(under[Math.floor(s) + 1], s % 1)
        if (t < 0.12 + 0.05 * Math.sin(a * 11)) c.copy(grass[1])
      }
      pos.push(x + STARS.x, y, z + STARS.z)
      col.push(c.r, c.g, c.b)
      if (i < rings) {
        const [p, q] = [i * seg + j, i * seg + ((j + 1) % seg)]
        idx.push(p, q, p + seg, q, q + seg, p + seg)
      }
    }
  top.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  top.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  top.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  top.setIndex(idx)
  top.computeVertexNormals()

  const k = new Kit().put(top)
  const g = new Kit()
  const ground = (x: number, z: number) => starsGround(STARS.x + x, STARS.z + z)
  // little rocks drifting underneath
  for (const [x, y, z, r] of [[-6.5, 11.6, 2.5, 0.8], [5.8, 10.4, -3.2, 0.6], [2.5, 8.2, 4.4, 0.5], [-2.8, 7.6, -4, 0.42]]) k.add(ball(r, 2, 0.1, r * 9), ['#B9A5DA', '#E4D3EF'], { at: [STARS.x + x, y, STARS.z + z], scale: [1, 0.85, 1] })

  // the magical tree: a curling trunk with lilac puffs and hanging lights
  const tree = new Kit()
    .add(tube([[0, -0.3, 0], [0.5, 1, 0.1], [-0.25, 2.2, 0.2], [0.35, 3.5, 0]], (t) => 0.5 - 0.3 * t + 0.25 * (1 - t) ** 5, 12, 9), ['#A98AB0', '#C9AECB'])
    .add(tube([[-0.05, 2, 0.15], [-1, 2.6, 0.3], [-1.5, 3.2, 0.3]], (t) => 0.2 - 0.1 * t, 6, 7), '#BB9DC0')
    .add(tube([[0.1, 2.6, 0.1], [1, 3, 0], [1.6, 3.5, -0.1]], (t) => 0.18 - 0.09 * t, 6, 7), '#BB9DC0')
  for (const [x, y, z, r] of [[0.3, 4.5, 0, 1.35], [-1.35, 3.8, 0.3, 0.95], [1.55, 4, -0.1, 0.95], [0.1, 3.9, 1, 0.85], [0.3, 4, -1, 0.9], [-0.5, 5.2, 0.2, 0.75]]) tree.add(ball(r, 2, 0.04, x * 3), ['#BC9BE2', '#F0DEFC'], { at: [x, y, z] }, 0.05)
  const treeAt: V3 = [STARS.x + 1.2, ground(1.2, -1.6) - 0.05, STARS.z - 1.6]
  k.put(tree.build(), { at: treeAt })
  const five = puffy(starShape(1), 0.42, 0.16, 2)
  for (const [x, y, z] of [[-1.4, 2.45, 0.9], [1.7, 2.6, 0.7], [0.5, 2.75, 1.5], [-0.6, 2.9, 1.3], [1.1, 2.8, -1.1], [-1.2, 2.6, -0.6]]) {
    k.add(peg(0.012, 0.6, 4), '#E9DCF5', { at: [treeAt[0] + x, treeAt[1] + y + 0.12, treeAt[2] + z] })
    g.add(five, '#FFFFFF', { at: [treeAt[0] + x, treeAt[1] + y, treeAt[2] + z], scale: 0.16, rot: [0, x * 2, 0] })
  }
  // toadstool stools and a mossy seat
  for (const [x, z, s] of [[-3.4, 1.2, 0.9], [-4.6, -0.6, 0.6], [4.2, 2, 0.7]]) k.add(ball(0.55, 2, 0.08, s), ['#A897BD', '#C9E3B0'], { at: [STARS.x + x, ground(x, z) + 0.12, STARS.z + z], scale: [s * 1.2, s * 0.7, s] })
  return { solid: k.build(), glow: g.build() }
}

export const star = () => puffy(starShape(1), 0.5, 0.2, 2)

/** One puff to step on; flat-ish top at y = 0. */
export function cloudStep() {
  const k = new Kit()
  for (const [x, y, z, r] of [[0, -0.42, 0, 1], [0.95, -0.4, 0.2, 0.68], [-0.9, -0.4, -0.15, 0.7], [0.2, -0.42, 0.85, 0.62], [-0.15, -0.42, -0.85, 0.62]]) k.add(ball(r, 2), ['#E9DFF3', '#FFFDF8'], { at: [x, y, z], scale: [1, 0.42 / 1, 1] })
  return k.build()
}

export function cloud(seed: number) {
  const k = new Kit()
  const n = 6 + (seed % 3)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1) - 0.5
    const r = 1.35 - Math.abs(t) * 1.3 + 0.32 * Math.sin(seed * 3 + i * 2.2)
    k.add(ball(Math.max(r, 0.55), 2, 0.03, i + seed), ['#F3E9EA', '#FFFDF6'], { at: [t * 6, r * 0.42 + 0.12 * Math.sin(i * 5 + seed), 0.7 * Math.sin(i * 1.9 + seed)], scale: [1.15, 0.86, 1] })
  }
  return k.build()
}

// ---------------------------------------------------------------------------
// Biome discs and gateways (Phase 4)
// ---------------------------------------------------------------------------

const DISC_TONES: Record<string, Tone> = {
  'whispering-meadow': ['#E8CE96', '#A5DA88'],
  'mushroom-forest': ['#8A6B4F', '#7FB069'],
  'crystal-creek': ['#D9C29A', '#9CCB7E'],
  'hidden-blue': ['#EFDBAC', '#A9C68A'],
  'ancient-hollow': ['#9AA578', '#7E9A6B'],
}

/** A biome's ground disc in world coordinates, with a skirt dropping to the sea at the rim. */
export function biomeDisc(disc: BiomeDisc): Built {
  const seg = disc.id === 'crystal-creek' ? 44 : 30
  const size = disc.radius * 2.7
  const geo = new THREE.PlaneGeometry(size, size, seg, seg).rotateX(-Math.PI / 2)
  geo.translate(disc.center[0], 0, disc.center[1])
  const pos = geo.attributes.position
  for (let i = 0; i < pos.count; i++) pos.setY(i, biomeGround(disc, pos.getX(i), pos.getZ(i)))
  geo.computeVertexNormals()
  return { solid: new Kit().add(geo, DISC_TONES[disc.id] ?? STONE).build() }
}

/** Flattened stepping stones along a gateway causeway. */
export function causewayStones(g: Gateway): Built {
  const k = new Kit()
  const tone: Tone = g.id === 'hollow-steps' ? ['#C9BFD9', '#EDE6F7'] : STONE
  const step = 3
  for (let i = 0; i < g.points.length; i += step) {
    const t = i / (g.points.length - 1)
    const [x, z] = g.points[i]
    k.add(ball(1.15, 1, 0.1, i * 0.7), tone, { at: [x, gatewayY(g, t) - 0.22, z], rot: [0, i * 1.3, 0], scale: [1.35, 0.5, 1.15] })
  }
  return { solid: k.build() }
}

/** The creek's water ribbon, following CREEK_LINE at the shared water level. */
export function creekWater(): THREE.BufferGeometry {
  const pts = CREEK_LINE
  const positions: number[] = []
  const uvs: number[] = []
  const idx: number[] = []
  const half = 1.9
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i]
    const q = pts[Math.min(i + 1, pts.length - 1)]
    const r = pts[Math.max(i - 1, 0)]
    let dx = q[0] - r[0]
    let dz = q[1] - r[1]
    const l = Math.hypot(dx, dz) || 1
    dx /= l
    dz /= l
    positions.push(p[0] - dz * half, BIOME_WATER_Y, p[1] + dx * half, p[0] + dz * half, BIOME_WATER_Y, p[1] - dx * half)
    uvs.push(i * 0.4, 0, i * 0.4, 1)
    if (i > 0) {
      const a = (i - 1) * 2
      idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
    }
  }
  const g = new THREE.BufferGeometry()
  const count = positions.length / 3
  const flow = new Float32Array(count).fill(0.55)
  const edge = new Float32Array(count)
  for (let i = 0; i < count; i++) edge[i] = 0.35
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2))
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Hidden Blue's lagoon surface (the islet pokes through it). */
export function hiddenLagoon(): THREE.BufferGeometry {
  const disc = BIOMES.find((b) => b.id === 'hidden-blue')!
  const g = new THREE.CircleGeometry(disc.radius * 0.99, 44)
    .rotateX(-Math.PI / 2)
    .translate(disc.center[0], BIOME_WATER_Y, disc.center[1])
  const pos = g.attributes.position
  const flow = new Float32Array(pos.count)
  const edge = new Float32Array(pos.count)
  for (let i = 0; i < pos.count; i++) {
    const r = Math.hypot(pos.getX(i) - disc.center[0], pos.getZ(i) - disc.center[1])
    // Soft shoreline foam near both the islet and outer lip.
    edge[i] = Math.min(Math.abs(r - 3.3), Math.abs(disc.radius * 0.86 - r)) / 4
  }
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1))
  return g
}

// ---------------------------------------------------------------------------
// Whispering Meadow signature pieces (Phase 4): the old windmill, its
// spinning rotor (rendered separately in IslandScene, speed follows the
// live wind), ribbon poles for the sea breeze, and the stone path.
// Windmill origin: ground centre, door and rotor towards +Z.
// ---------------------------------------------------------------------------

export const WINDMILL_HUB: V3 = [0, 6.3, 1.55]

export function windmill(): Built {
  const k = new Kit()
  k.add(turned([[1.98, 0], [1.92, 0.35], [1.8, 0.72]]), STONE) // stone skirt
  k.add(turned([[1.76, 0.3], [1.66, 1], [1.44, 2.8], [1.26, 4.6], [1.18, 5.4], [1.3, 5.72]]), ['#F3E6CF', '#FCF3E1'])
  k.add(turned([[1.48, 5.55], [1.32, 6.2], [0.72, 7], [0.12, 7.4]]), ['#A9805E', '#C69B73']) // cap
  k.add(ring(1.34, 0.09), ['#B98A5F', '#D2A878'], { at: [0, 3.4, 0], rot: [Math.PI / 2, 0, 0] })
  k.add(box(0.95, 1.85, 0.24), ['#8A5A3B', '#A9714A'], { at: [0, 0.95, 1.62], rot: [-0.05, 0, 0] }) // door
  k.add(ball(0.55, 1, 0.1, 3), STONE, { at: [0, 0.02, 2.1], scale: [1.5, 0.35, 0.9] }) // step
  // windows: cream frame, soft glass
  for (const [x, y, z, ry] of [[0, 3.7, 1.24, 0], [1.4, 2.3, 0, Math.PI / 2]] as const) {
    k.add(box(0.72, 0.88, 0.12), CREAM, { at: [x, y, z], rot: [0, ry, 0] })
    k.add(box(0.54, 0.7, 0.18), ['#7FB0C4', '#A8CBD9'], { at: [x, y, z], rot: [0, ry, 0] })
  }
  k.add(box(0.34, 0.34, 1.7), ['#9C6A47', '#BC8A5E'], { at: [0, WINDMILL_HUB[1], 0.75] }) // hub beam
  // tail pole with its little fantail vane out the back
  k.add(box(0.2, 0.2, 4.4), WOOD, { at: [0, 5.45, -2.75], rot: [0.5, 0, 0] })
  k.add(box(1.5, 0.95, 0.12), ['#F08C86', '#F6A59B'], { at: [0, 4.3, -4.75], rot: [0.5, 0, 0] })
  return { solid: k.build() }
}

/** The four sails, built around the hub origin in the XY plane (faces +Z). */
export function windmillRotor(): THREE.BufferGeometry {
  const k = new Kit()
  k.add(ball(0.34, 1), ['#9C6A47', '#BC8A5E'])
  for (let b = 0; b < 4; b++) {
    const rot: V3 = [0, 0, (b * Math.PI) / 2 + 0.4]
    k.add(box(0.15, 3.6, 0.1).translate(0, 1.95, 0), WOOD, { rot })
    k.add(box(0.09, 3.3, 0.08).translate(1.02, 1.95, 0), WOOD, { rot })
    for (const y of [1.1, 1.95, 2.8]) k.add(box(1.15, 0.44, 0.06).translate(0.55, y, -0.03), ['#FFF3DC', '#FFE9C2'], { rot })
  }
  return k.build()
}

const RIBBON_TONES: Tone[] = [
  ['#F08C86', '#F8B4AE'],
  ['#8EC4DD', '#B9E0EE'],
  ['#9ED181', '#C9E7B4'],
  ['#FFD977', '#FFE7A8'],
]

/** A pole with a crossbar of fluttering ribbons (aSway does the fluttering). */
export function ribbonPole(tint = 0): Built {
  const k = new Kit()
  k.add(peg(0.07, 2.7), WOOD)
  k.add(ball(0.13, 1), '#FFD977', { at: [0, 2.8, 0] })
  k.add(box(1.5, 0.09, 0.09), WOOD, { at: [0, 2.52, 0] })
  for (let i = 0; i < 4; i++) {
    const x = -0.6 + i * 0.4
    k.add(box(0.17, 1.15, 0.05), RIBBON_TONES[(tint + i) % RIBBON_TONES.length], { at: [x, 1.9, 0] }, (y) => Math.min(0.55, Math.max(0, 2.45 - y) * 0.5))
  }
  k.add(ball(0.3, 1, 0.25, tint + 2), STONE, { at: [0.25, 0.02, 0.15], scale: [1.2, 0.5, 1] })
  return { solid: k.build() }
}

/** Stepping stones from the causeway landing up to the windmill. */
const pathStones = (pts: XZ[], seedOff = 0): Built => {
  const k = new Kit()
  for (let i = 0; i < pts.length; i += 2) {
    const [x, z] = pts[i]
    k.add(ball(0.55, 1, 0.18, (i + seedOff) * 1.7), i % 2 ? STONE : ['#D8C6AC', '#F2E4CC'], { at: [x, terrain(x, z) + 0.04, z], rot: [0, i * 1.37, 0], scale: [1.25, 0.4, 1.05] })
  }
  return { solid: k.build() }
}

export function meadowPath(): Built {
  return pathStones(MEADOW_PATH)
}

export function forestPath(): Built {
  return pathStones(FOREST_PATH, 7)
}

// ---------------------------------------------------------------------------
// Mushroom Forest signature pieces (Phase 4): the Eldest Cap fairy house,
// its fairy ring, the teal glow-shroom grove, and a mossy fallen log.
// Eldest Cap origin: ground centre under the stem, door towards +Z.
// ---------------------------------------------------------------------------

export function eldestCap(): Built {
  const k = new Kit()
  const glow = new Kit()
  // stem and gills
  k.add(turned([[1.6, 0], [1.5, 0.6], [1.18, 2.2], [1.08, 3.6], [1.28, 4.3]]), ['#F6E8D2', '#FFF6E2'])
  k.add(turned([[0.15, 4.08], [2.2, 4.3], [4.2, 4.62], [5.28, 4.95]]), ['#F7D9B8', '#FFE9CE'])
  // the great coral cap (dome squashed over the gills), with cream spots
  k.add(new THREE.SphereGeometry(5.3, 20, 12, 0, TAU, 0, 1.32), ['#F08C6A', '#F9B183'], { at: [0, 4.55, 0], scale: [1, 0.55, 1] })
  const rng = seeded(77)
  for (let i = 0; i < 9; i++) {
    const phi = 0.3 + rng() * 0.85
    const theta = rng() * TAU
    const r = 5.3 * Math.sin(phi)
    k.add(ball(0.3 + rng() * 0.35, 1, 0.15, i * 2.3), ['#FFF3DC', '#FFE9C2'], {
      at: [r * Math.cos(theta), 4.55 + 5.3 * 0.55 * Math.cos(phi) - 0.1, r * Math.sin(theta)],
      scale: [1, 0.45, 1],
    })
  }
  // door, step and a round window pair that glows after dark
  k.add(box(0.88, 1.65, 0.22), ['#8A5A3B', '#A9714A'], { at: [0, 0.85, 1.42], rot: [-0.04, 0, 0] })
  k.add(ball(0.09, 1), '#FFD977', { at: [0.3, 0.85, 1.56] })
  k.add(ball(0.5, 1, 0.12, 5), STONE, { at: [0, 0.03, 1.95], scale: [1.4, 0.35, 0.9] })
  for (const s of [-1, 1]) glow.add(box(0.52, 0.62, 0.16), '#FFCF7D', { at: [s * 0.58, 2.15, 1.06], rot: [0, -s * 0.5, 0] })
  // chimney puffs frozen mid-drift over the cap
  k.add(peg(0.22, 1.1), STONE, { at: [2.1, 6.55, -1.78], rot: [0, 0, -0.32] })
  k.add(ball(0.34, 1, 0.2, 9), ['#FFFFFF', '#F4EFE6'], { at: [2.55, 7.85, -2], scale: [1.25, 0.7, 1] })
  k.add(ball(0.5, 1, 0.2, 12), ['#FFFFFF', '#F4EFE6'], { at: [3.15, 8.15, -2.25], scale: [1.3, 0.65, 1] })
  // a lantern hangs from the cap rim, lighting the fairy ring
  k.add(peg(0.035, 0.85), WOOD, { at: [4.0, 3.95, 2.8] })
  glow.add(ball(0.21, 1), '#FFCF7D', { at: [4.0, 3.45, 2.8] })
  // fairy ring: mini mushrooms and pebbles under the drip line
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + 0.2
    const x = Math.cos(a) * 5.9
    const z = Math.sin(a) * 5.9
    if (i % 2) {
      k.add(ball(0.3, 1, 0.2, i * 1.9), STONE, { at: [x, 0.1, z], scale: [1.2, 0.6, 1] })
    } else {
      const h = 0.45 + (i % 3) * 0.16
      k.add(peg(0.09, h), ['#F6E8D2', '#FFF6E2'], { at: [x, 0, z] })
      k.add(ball(0.3, 1, 0.12, i), i % 4 ? ['#F08C6A', '#F9B183'] : ['#F49AC1', '#FBC2D9'], { at: [x, h + 0.06, z], scale: [1, 0.6, 1] })
    }
  }
  return { solid: k.build(), glow: glow.build() }
}

/** Mossy fallen log along +X, with baby mushrooms sprouting along its back. */
export function fallenLog(): Built {
  const k = new Kit()
  k.add(tube([[-2.1, 0.45, 0], [-0.7, 0.55, 0.15], [0.8, 0.5, -0.1], [2.1, 0.42, 0.05]], (t) => 0.52 - 0.14 * t, 8, 10), ['#A97B54', '#C79B6E'])
  k.add(peg(0.14, 0.9), WOOD, { at: [0.9, 0.75, 0.25], rot: [0, 0, -0.7] })
  for (let i = 0; i < 4; i++) {
    const x = -1.5 + i * 1.0
    k.add(ball(0.42, 1, 0.25, i * 3.7), ['#7FB069', '#A9CE8E'], { at: [x, 0.88, (i % 2 ? 0.18 : -0.12)], scale: [1.3, 0.4, 1] })
  }
  for (const [x, z] of [[-0.9, 0.3], [0.4, -0.3], [1.4, 0.25]] as const) {
    k.add(peg(0.07, 0.4), ['#F6E8D2', '#FFF6E2'], { at: [x, 0.85, z] })
    k.add(ball(0.24, 1, 0.12, x * 7), ['#F49AC1', '#FBC2D9'], { at: [x, 1.28, z], scale: [1, 0.6, 1] })
  }
  return { solid: k.build() }
}

/**
 * The glow-shroom grove in world space: pale stems (clay) and teal caps
 * (rendered with the unlit glow material in IslandScene).
 */
export function glowGrove(): { stems: THREE.BufferGeometry; caps: THREE.BufferGeometry } {
  const rng = seeded(2024)
  const stems = new Kit()
  const caps = new Kit()
  for (const [cx, cz] of FOREST_GROVE) {
    for (let i = 0; i < 9; i++) {
      const a = rng() * TAU
      const r = Math.sqrt(rng()) * 1.7
      const x = cx + Math.cos(a) * r
      const z = cz + Math.sin(a) * r
      const y = terrain(x, z)
      const h = 0.5 + rng() * 0.95
      const cr = 0.32 + rng() * 0.42
      stems.add(peg(0.09 + cr * 0.14, h), ['#EFDFC2', '#FFF3DC'], { at: [x, y - 0.05, z], rot: [(rng() - 0.5) * 0.3, 0, (rng() - 0.5) * 0.3] })
      caps.add(ball(cr, 1, 0.15, i * 3.1), '#8FE8D4', { at: [x, y + h, z], rot: [0, rng() * TAU, 0], scale: [1, 0.55, 1] })
    }
  }
  return { stems: stems.build(), caps: caps.build() }
}

// ---------------------------------------------------------------------------
// Crystal Creek signature pieces (Phase 4): stepping stones across the
// channel, a bank jetty, and the stone plinth the singing crystals rise
// from (the crystals themselves are flora geometry placed in world.ts).
// ---------------------------------------------------------------------------

export function creekCrossing(): Built {
  const k = new Kit()
  for (let i = 0; i < 5; i++) {
    const x = CREEK_CROSSING[0] + Math.sin(i * 1.9) * 0.35
    const z = CREEK_CROSSING[1] - 2.4 + i * 1.2
    k.add(ball(0.72, 1, 0.2, i * 2.9), i % 2 ? STONE : ['#D8C6AC', '#F2E4CC'], { at: [x, BIOME_WATER_Y - 0.04, z], rot: [0, i * 1.1, 0], scale: [1.15, 0.42, 0.95] })
  }
  for (const s of [-1, 1]) {
    const z = CREEK_CROSSING[1] + s * 3.4
    k.add(ball(0.8, 1, 0.2, s * 3), STONE, { at: [CREEK_CROSSING[0], terrain(CREEK_CROSSING[0], z) + 0.05, z], scale: [1.3, 0.45, 1] })
  }
  return { solid: k.build() }
}

/** Little plank jetty reaching from the bank out over the creek (+Z). */
export function creekJetty(): Built {
  const k = new Kit()
  for (const [x, z] of [[-0.55, 0.4], [0.55, 0.4], [-0.55, 2.9], [0.55, 2.9]] as const)
    k.add(peg(0.09, 1.7), WOOD, { at: [x, -1.15, z] })
  for (let i = 0; i < 6; i++) k.add(box(1.35, 0.1, 0.42), i % 2 ? PALE : WOOD, { at: [0, 0.5, 0.35 + i * 0.5] })
  k.add(box(0.16, 0.16, 3.1), WOOD, { at: [-0.6, 0.62, 1.6] })
  k.add(box(0.16, 0.16, 3.1), WOOD, { at: [0.6, 0.62, 1.6] })
  return { solid: k.build() }
}

/** Low stone plinth with pebbles — the singing crystals grow out of it. */
export function crystalPlinth(): Built {
  const k = new Kit()
  k.add(ball(1.5, 1, 0.2, 4), STONE, { at: [0, 0.05, 0], scale: [1.5, 0.32, 1.2] })
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.4
    k.add(ball(0.32 + (i % 3) * 0.1, 1, 0.25, i * 2.2), i % 2 ? STONE : ['#B9C4C6', '#D8DEDE'], { at: [Math.cos(a) * 2.1, 0.08, Math.sin(a) * 1.7], scale: [1.2, 0.55, 1] })
  }
  return { solid: k.build() }
}

// ---------------------------------------------------------------------------
// Hidden Blue signature pieces (Phase 4): the islet cairn, a boardwalk
// along the crater lip, and a jetty reaching over the moat. The moat
// itself stays uncrossable until swimming (Phase 5).
// ---------------------------------------------------------------------------

/** Stacked-stone cairn for the quiet islet (a crystal goes on top in world.ts). */
export function lagoonCairn(): Built {
  const k = new Kit()
  const stones: [number, number][] = [[0.85, 0.3], [0.68, 0.62], [0.52, 0.9], [0.38, 1.14]]
  stones.forEach(([r, y], i) => k.add(ball(r, 1, 0.18, i * 2.4), i % 2 ? STONE : ['#B9C4C6', '#D8DEDE'], { at: [(i % 2 ? 0.08 : -0.06), y, (i % 3) * 0.05 - 0.05], rot: [0, i * 1.3, 0], scale: [1.25, 0.55, 1.05] }))
  return { solid: k.build() }
}

/** Plank boardwalk hugging the lagoon lip on the home-island side. */
export function lagoonBoardwalk(): Built {
  const disc = BIOMES.find((b) => b.id === 'hidden-blue')!
  const a0 = Math.atan2(28 - disc.center[1], 36 - disc.center[0])
  const k = new Kit()
  for (let i = -4; i <= 4; i++) {
    const a = a0 + i * 0.115
    const x = disc.center[0] + Math.cos(a) * 12.2
    const z = disc.center[1] + Math.sin(a) * 12.2
    k.add(box(1.6, 0.12, 0.62), i % 2 ? PALE : WOOD, { at: [x, terrain(x, z) + 0.12, z], rot: [0, -a + Math.PI / 2, 0] })
    if (i % 3 === 0) k.add(peg(0.08, 0.8), WOOD, { at: [x, terrain(x, z) - 0.3, z] })
  }
  return { solid: k.build() }
}

/** Short mooring jetty from the lip out over the moat (+Z towards the islet). */
export function lagoonJetty(): Built {
  const k = new Kit()
  for (const [x, z] of [[-0.85, 0.3], [0.85, 0.3], [-0.85, 2.6], [0.85, 2.6]] as const)
    k.add(peg(0.1, 2.2), WOOD, { at: [x, -1.5, z] })
  for (let i = 0; i < 5; i++) k.add(box(2.0, 0.11, 0.5), i % 2 ? WOOD : PALE, { at: [0, 0.42, 0.3 + i * 0.55] })
  k.add(ball(0.16, 1), ['#FFD977', '#FFE7A8'], { at: [0.85, 0.62, 2.9] })
  return { solid: k.build() }
}

// ---------------------------------------------------------------------------
// Ancient Hollow signature pieces (Phase 4): standing-stone circle, stone
// lanterns, the hollow path, and the rope swing (animated in IslandScene).
// The First Tree itself is flora geometry placed in world.ts.
// ---------------------------------------------------------------------------

/** Ring of weathered standing stones around the First Tree's roots. */
export function stoneCircle(): Built {
  const k = new Kit()
  const rng = seeded(31)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.3
    const h = 1.25 + rng() * 0.8
    k.add(ball(0.55, 1, 0.3, i * 3.3), i % 2 ? STONE : ['#B9C4C6', '#D8DEDE'], {
      at: [Math.cos(a) * 3.4, h * 0.42, Math.sin(a) * 3.4],
      rot: [(rng() - 0.5) * 0.22, a, (rng() - 0.5) * 0.22],
      scale: [0.62, h, 0.45],
    })
  }
  for (let i = 0; i < 3; i++) {
    const a = 0.9 + i * 0.5
    k.add(ball(0.7, 1, 0.2, i * 5), STONE, { at: [Math.cos(a) * 1.9, 0.04, Math.sin(a) * 1.9], rot: [0, a * 2, 0], scale: [1.3, 0.3, 1] })
  }
  return { solid: k.build() }
}

/** Stone lantern with a warm glow window. Origin on the ground. */
export function stoneLantern(): Built {
  const k = new Kit()
  const glow = new Kit()
  k.add(box(0.72, 0.24, 0.72), STONE, { at: [0, 0.12, 0] })
  k.add(peg(0.13, 0.75), STONE, { at: [0, 0.22, 0] })
  k.add(box(0.58, 0.14, 0.58), STONE, { at: [0, 1.0, 0] })
  k.add(box(0.5, 0.44, 0.5), ['#CBB9A3', '#EADCC8'], { at: [0, 1.28, 0] })
  glow.add(box(0.34, 0.28, 0.34), '#FFCF7D', { at: [0, 1.28, 0] })
  k.add(new THREE.ConeGeometry(0.66, 0.42, 4).translate(0, 1.71, 0), ['#A9805E', '#C69B73'], { rot: [0, Math.PI / 4, 0] })
  k.add(ball(0.11, 1), STONE, { at: [0, 1.98, 0] })
  return { solid: k.build(), glow: glow.build() }
}

export function hollowPath(): Built {
  return pathStones(HOLLOW_PATH, 3)
}

/** Rope swing built hanging from its branch pivot (origin at the pivot). */
export function treeSwing(): THREE.BufferGeometry {
  const k = new Kit()
  for (const s of [-1, 1]) {
    k.add(peg(0.035, 3.1), ['#C8A878', '#DEC093'], { at: [s * 0.55, -3.1, 0] })
    k.add(box(0.09, 0.3, 0.09), WOOD, { at: [s * 0.55, -3.05, 0] })
  }
  k.add(box(1.5, 0.1, 0.5), WOOD, { at: [0, -3.18, 0] })
  k.add(box(1.5, 0.16, 0.08), PALE, { at: [0, -3.3, 0.24] })
  return k.build()
}
