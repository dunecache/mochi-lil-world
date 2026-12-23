import * as THREE from 'three'
import { Kit, ball, box, leaf, peg, soften, tube, turned, type Tone, type V3 } from './kit'

const TAU = Math.PI * 2

// ---------------------------------------------------------------------------
// Trees and bushes
// ---------------------------------------------------------------------------
const BARK: Tone = ['#A9764F', '#C6946A']

function canopy(puffs: [number, number, number, number][], tone: Tone, centre: V3) {
  const k = new Kit()
  puffs.forEach(([x, y, z, r], i) => k.add(ball(r, r > 1.2 ? 3 : 2, 0.035, i * 1.7), tone, { at: [x, y, z] }))
  const g = soften(k.build(), centre, 0.45)
  // One vertical blend over the whole crown reads softer than one per puff.
  const p = g.attributes.position
  const c = g.attributes.color
  g.computeBoundingBox()
  const { min, max } = g.boundingBox!
  const [lo, hi] = (tone as [string, string]).map((h) => new THREE.Color(h))
  const v = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    const t = (p.getY(i) - min.y) / (max.y - min.y)
    v.copy(lo).lerp(hi, t ** 0.85)
    c.setXYZ(i, v.r, v.g, v.b)
  }
  const sway = g.attributes.aSway
  for (let i = 0; i < p.count; i++) sway.setX(i, 0.03 + 0.05 * ((p.getY(i) - min.y) / (max.y - min.y)))
  return g
}

const LEAF: Record<string, [string, string]> = {
  fresh: ['#79BE76', '#C4E694'],
  mint: ['#6DB890', '#B6E3AC'],
  olive: ['#93C06A', '#DCEB9C'],
  blossom: ['#F090A4', '#FFD3D6'],
  lilac: ['#B293DC', '#EAD8FB'],
}

export function roundTree(tint: keyof typeof LEAF = 'fresh') {
  return new Kit()
    .add(tube([[0, -0.3, 0], [0.05, 0.8, 0], [-0.05, 2.2, 0.03]], (t) => 0.42 - 0.2 * t + 0.16 * (1 - t) ** 4, 6, 8), BARK)
    .put(canopy([[0, 3.35, 0, 1.5], [1.05, 2.85, 0.25, 0.95], [-1, 2.75, 0.3, 1], [0.1, 2.75, 1, 0.92], [-0.1, 2.9, -1, 0.95], [0.35, 4.35, 0.1, 0.95]], LEAF[tint], [0, 3.1, 0]))
    .build()
}

export function tallTree(tint: keyof typeof LEAF = 'mint') {
  return new Kit()
    .add(tube([[0, -0.3, 0], [0.06, 1, 0.02], [0, 2.4, 0]], (t) => 0.36 - 0.16 * t + 0.14 * (1 - t) ** 4, 6, 8), BARK)
    .put(canopy([[0, 2.6, 0, 1.3], [0.12, 3.9, 0.05, 1.12], [-0.05, 5, 0, 0.8], [0.75, 2.35, 0.5, 0.7], [-0.75, 2.4, -0.35, 0.72]], LEAF[tint], [0, 3.6, 0]))
    .build()
}

/** The big one Mochi naps under. */
export function shadeTree() {
  return new Kit()
    .add(tube([[0, -0.5, 0], [0.12, 1.3, 0.05], [-0.1, 3.1, 0], [0.05, 4.4, 0]], (t) => 0.72 - 0.38 * t + 0.35 * (1 - t) ** 5, 9, 10), BARK)
    .add(tube([[0, 2.2, 0], [1.1, 3.3, 0.2], [1.9, 4.3, 0.3]], (t) => 0.27 - 0.12 * t, 5, 7), BARK)
    .add(tube([[0, 2.5, 0], [-1.1, 3.4, 0.4], [-1.9, 4.2, 0.6]], (t) => 0.25 - 0.12 * t, 5, 7), BARK)
    .add(tube([[0.35, -0.1, 0.3], [0.9, 0.06, 0.75], [1.35, -0.12, 1.1]], (t) => 0.2 * (1 - 0.6 * t), 4, 6), BARK)
    .add(tube([[-0.4, -0.1, 0.25], [-0.95, 0.05, 0.6], [-1.4, -0.12, 0.75]], (t) => 0.19 * (1 - 0.6 * t), 4, 6), BARK)
    .put(canopy([[0, 6, 0, 2.15], [2, 5.1, 0.3, 1.5], [-2, 5, 0.5, 1.55], [0.3, 5, 1.8, 1.45], [-0.2, 5.1, -1.8, 1.55], [1.2, 6.7, -0.6, 1.3], [-1.2, 6.6, 0.4, 1.25], [0.1, 7.4, 0.2, 1.2]], LEAF.fresh, [0, 5.3, 0]))
    .build()
}

export function bush(tint: keyof typeof LEAF = 'fresh', dots?: string) {
  const k = new Kit().put(canopy([[0, 0.42, 0, 0.62], [0.55, 0.3, 0.12, 0.44], [-0.52, 0.32, 0.1, 0.46], [0.05, 0.28, 0.45, 0.42], [0, 0.3, -0.42, 0.44]], LEAF[tint], [0, 0.2, 0]))
  if (dots)
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4
      const up = 0.25 + ((i * 7) % 10) / 13
      const r = Math.sqrt(1 - Math.min(up * up, 0.95))
      k.add(ball(0.075, 1), dots, { at: [Math.cos(a) * r * 0.82, 0.3 + up * 0.62, Math.sin(a) * r * 0.74] }, 0.04)
    }
  return k.build()
}

export function palm() {
  const k = new Kit()
  const spine: V3[] = [[0, -0.4, 0], [0.15, 1.4, 0], [0.55, 3, 0], [1.25, 4.5, 0]]
  k.add(tube(spine, (t) => 0.36 - 0.16 * t + 0.12 * (1 - t) ** 4, 12, 9), ['#B98A62', '#DDB489'])
  const curve = new THREE.CatmullRomCurve3(spine.map((p) => new THREE.Vector3(...p)))
  for (let i = 1; i < 8; i++) {
    const p = curve.getPointAt(i / 8.4)
    k.add(new THREE.TorusGeometry(0.33 - 0.017 * i, 0.055, 5, 12), '#A97B55', { at: [p.x, p.y, p.z], rot: [Math.PI / 2, 0, 0] })
  }
  for (let i = 0; i < 9; i++) {
    const g = leaf(2.5 - (i % 3) * 0.25, 0.85, 1.55, 7, 0.5, (t) => Math.sin(Math.PI * (0.06 + 0.94 * t)) ** 0.6)
    k.add(g, i % 2 ? ['#7CC486', '#A9DD95'] : ['#8CCB82', '#C3E798'], { at: [1.25, 4.45, 0], rot: [0.62 + (i % 3) * 0.24, (i / 9) * TAU, 0] }, (y) => 0.05 + 0.02 * Math.abs(y - 4.5))
  }
  k.add(ball(0.23, 1), '#A5714C', { at: [1.42, 4.28, 0.2] }).add(ball(0.21, 1), '#B27F57', { at: [1.05, 4.24, 0.14] }).add(ball(0.2, 1), '#A5714C', { at: [1.25, 4.22, -0.22] })
  return k.build()
}

// ---------------------------------------------------------------------------
// Flowers, grass, ground cover
// ---------------------------------------------------------------------------
const STEM: Tone = ['#7DBE74', '#A3D585']

/** Foliage lit as if it faced the sky, so blades match the ground they grow from. */
const skyward = (g: THREE.BufferGeometry, amount = 1) => {
  const n = g.attributes.normal
  const v = new THREE.Vector3()
  const up = new THREE.Vector3(0, 1, 0)
  for (let i = 0; i < n.count; i++) {
    v.fromBufferAttribute(n, i)
    if (v.y < 0) v.negate()
    v.lerp(up, amount).normalize()
    n.setXYZ(i, v.x, v.y, v.z)
  }
  return g
}

function stalk(h: number, leaves = 2) {
  const bend = (y: number) => 0.17 * Math.max(y / h, 0) ** 1.6
  const k = new Kit().add(tube([[0, -0.08, 0], [0.03, h * 0.5, 0.01], [0, h, 0]], () => 0.028, 3, 5), STEM, {}, bend)
  for (let i = 0; i < leaves; i++) k.add(leaf(0.42, 0.17, 1, 3), STEM, { at: [0, 0.06 + i * h * 0.2, 0], rot: [0.55, i * 2.6 + 0.5, 0] }, bend)
  return { k, bend }
}

/** Open flower facing up and slightly out. */
export function daisy(petal: Tone, eye: string, h = 0.9, petals = 9, size = 1) {
  const { k, bend } = stalk(h)
  for (let i = 0; i < petals; i++)
    k.add(leaf(0.31 * size, (1.75 * 0.31 * size) / Math.sqrt(petals), -0.3, 3, 0.12, (t) => 0.35 + 0.65 * Math.sin(Math.PI * (0.12 + t * 0.66)), 0.42), petal, { at: [0, h, 0], rot: [1.22, (i / petals) * TAU, 0] }, bend)
  k.add(new THREE.SphereGeometry(0.105 * size, 8, 3, 0, TAU, 0, 1.75), eye, { at: [0, h + 0.03, 0], scale: [1, 0.75, 1] }, bend)
  return skyward(k.build(), 0.55)
}

/** Smooth closed cup with three petal tips. */
function cup(r: number, tall: number) {
  const pos: number[] = []
  const idx: number[] = []
  const around = 9
  const rows = [[0.02, 0], [0.7, 0.1], [1, 0.34], [0.98, 0.62], [0.74, 0.9]]
  rows.forEach(([w, y], i) => {
    for (let j = 0; j < around; j++) {
      const a = (j / around) * TAU
      const tip = Math.cos(a * 3) * (i / 4) ** 2
      const q = r * w * (1 + 0.07 * Math.cos(a * 3) * (i / 4))
      pos.push(Math.cos(a) * q, tall * (y + 0.17 * tip), Math.sin(a) * q)
      if (i < rows.length - 1) {
        const [p, n] = [i * around + j, i * around + ((j + 1) % around)]
        idx.push(p, p + around, n, n, p + around, n + around)
      }
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function tulip(tone: Tone, h = 0.95) {
  const { k, bend } = stalk(h, 3)
  k.add(cup(0.17, 0.4), tone, { at: [0, h - 0.03, 0] }, bend).add(cup(0.12, 0.42), tone, { at: [0, h, 0], rot: [0, Math.PI / 3, 0] }, bend)
  return skyward(k.build(), 0.25)
}


/** Lavender-like spire of little puffs. */
export function spire(tone: Tone, h = 1.15) {
  const { k, bend } = stalk(h * 0.7, 3)
  const far = (y: number) => bend(Math.min(y, h * 0.8))
  for (let i = 0; i < 9; i++) {
    const t = i / 8
    k.add(ball(0.115 * (1 - 0.55 * t), 0), tone, { at: [Math.cos(i * 2.4) * 0.07 * (1 - t), h * (0.5 + 0.5 * t), Math.sin(i * 2.4) * 0.07 * (1 - t)] }, far)
  }
  return skyward(k.build(), 0.35)
}

export function grassTuft(tone: Tone = ['#9ED181', '#D5F0A9']) {
  const k = new Kit()
  for (let i = 0; i < 4; i++) k.add(leaf(0.3 + (i % 3) * 0.08, 0.085, 0.7, 2, 0, (t) => 1 - t * 0.55), tone, { at: [Math.cos(i * 1.7) * 0.05, -0.03, Math.sin(i * 1.7) * 0.05], rot: [0.16, i * 1.7, 0] }, (y) => Math.max(y, 0) * 0.28)
  return skyward(k.build())
}

export function clover() {
  const k = new Kit()
  for (let j = 0; j < 4; j++) {
    const at: V3 = [Math.cos(j * 2.1) * 0.17, 0.07 + (j % 2) * 0.035, Math.sin(j * 2.1) * 0.17]
    for (let i = 0; i < 3; i++) k.add(leaf(0.12, 0.13, 0, 2, 0.1, (t) => 0.4 + 0.6 * Math.sin(Math.PI * Math.min(0.1 + t * 0.75, 1))), ['#79C07C', '#9AD691'], { at, rot: [1.45, (i / 3) * TAU + j, 0] }, 0.012)
  }
  return skyward(k.build())
}

export function fern() {
  const k = new Kit()
  for (let i = 0; i < 9; i++) {
    const out = (i / 9) * TAU
    const len = 0.95 + (i % 3) * 0.18
    k.add(leaf(len, 0.34, 1.5, 6, 0.3, (t) => (0.35 + 0.65 * Math.sin(Math.PI * (0.1 + 0.9 * t))) * (0.72 + 0.28 * Math.cos(t * 38))), ['#5FAE86', '#A2DBA1'], { rot: [0.42, out, 0] }, (y) => 0.05 * Math.max(y, 0))
  }
  return skyward(k.build(), 0.5)
}

export function reed() {
  const k = new Kit()
  for (let i = 0; i < 5; i++) {
    const h = 1.25 + ((i * 3) % 5) * 0.16
    const [x, z] = [Math.cos(i * 2.3) * 0.17, Math.sin(i * 2.3) * 0.17]
    const bend = (y: number) => 0.06 * Math.max(y, 0) ** 1.4
    k.add(leaf(h * 0.95, 0.1, 0.45, 4, 0.1, (t) => 1 - 0.5 * t), ['#79B976', '#BEE39B'], { at: [x * 1.5, -0.1, z * 1.5], rot: [0.1, i * 1.9, 0] }, bend)
    if (i % 2 === 0) k.add(tube([[x, -0.1, z], [x * 1.1, h * 0.6, z * 1.1], [x * 1.25, h, z * 1.25]], () => 0.022, 3, 5), '#93C880', {}, bend).add(peg(0.065, 0.36), '#B47F58', { at: [x * 1.2, h - 0.12, z * 1.2] }, bend)
  }
  return skyward(k.build(), 0.4)
}

export function lilyPad(flower = false) {
  const s = new THREE.Shape()
  s.moveTo(0, 0)
  s.absarc(0, 0, 0.72, 0.28, TAU - 0.28)
  s.closePath()
  const pad = new THREE.ExtrudeGeometry(s, { depth: 0.02, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.025, bevelSegments: 2, curveSegments: 18 }).rotateX(-Math.PI / 2)
  const k = new Kit().add(pad, '#8FCF8A')
  for (let i = 0; i < 6; i++) k.add(leaf(0.62, 0.035, 0, 1, 0, () => 1), '#ABDD9E', { at: [0, 0.05, 0], rot: [Math.PI / 2, 0.75 + i * 0.95, 0] })
  if (flower) {
    for (let i = 0; i < 14; i++) k.add(leaf(0.34, 0.19, -0.35, 3, 0.3), i < 8 ? ['#F7A9B8', '#FFDDE0'] : ['#FBC3CC', '#FFEFEA'], { at: [0.1, 0.08, 0], rot: [i < 8 ? 1.05 : 0.5, (i / (i < 8 ? 8 : 6)) * TAU, 0] })
    k.add(ball(0.085, 1), '#FFD977', { at: [0.1, 0.14, 0] })
  }
  return k.build()
}

// ---------------------------------------------------------------------------
// Mushrooms
// ---------------------------------------------------------------------------
export const CAPS = {
  coral: ['#EF7F78', '#FA9E90'],
  pink: ['#F39AAC', '#FBC0C6'],
  peach: ['#F5A97C', '#FCCB9C'],
} satisfies Record<string, [string, string]>

/** `h` to the underside of the cap, `r` cap radius. */
/** `fine` = 1 for the big ones to walk under; the little ones are a few hundred triangles. */
export function mushroom(h: number, r: number, tone: keyof typeof CAPS = 'coral', seed = 0, fine = 1) {
  const k = new Kit()
  const at = (n: number) => Math.round(n * (fine ? 1 : 0.5))
  const s = 0.2 * r + 0.12
  k.add(turned([[0, -0.2], [s * 1.55, -0.12], [s * 1.6, h * 0.12], [s * 1.12, h * 0.5], [s * 1.02, h * 0.86], [s * 1.2, h * 1.08]], at(14), fine ? 3 : 1), ['#EFDDBF', '#FFF6E3'])
  // frilly collar
  k.add(turned([[s, h * 0.74], [s * 1.65, h * 0.66], [s * 1.72, h * 0.62], [s * 1.02, h * 0.66]], at(14), fine ? 2 : 1), '#FFF1DA')
  // gills, then a cap with a fat rolled rim
  k.add(turned([[s * 0.9, h * 1.06], [r * 0.6, h + r * 0.05], [r * 0.93, h - r * 0.04]], at(24), fine ? 2 : 1), ['#F3D9BB', '#E9C6A5'])
  const cap: [number, number][] = [[r * 0.86, h - r * 0.05], [r * 1.0, h - r * 0.02], [r * 1.02, h + r * 0.15], [r * 0.86, h + r * 0.46], [r * 0.5, h + r * 0.7], [0.001, h + r * 0.78]]
  k.add(turned(cap, at(24), fine ? 4 : 2), CAPS[tone])
  // cream spots, seated on the dome
  const dome = (q: number) => h + r * 0.78 * Math.sqrt(Math.max(1 - (q / (r * 1.03)) ** 2.3, 0))
  const spots: [number, number, number][] = [[0.12, 0, 0.21], [0.58, 0.4, 0.17], [0.55, 1.7, 0.2], [0.62, 2.9, 0.15], [0.56, 4.1, 0.19], [0.6, 5.3, 0.16], [0.88, 1.05, 0.12], [0.88, 2.3, 0.13], [0.87, 3.5, 0.12], [0.89, 4.7, 0.13], [0.88, 5.9, 0.11]]
  for (const [q, a, size] of spots) {
    const ang = a + seed
    const d = q * r
    const y = dome(d)
    const slope = Math.atan2(dome(d - 0.04 * r) - dome(d + 0.04 * r), 0.08 * r)
    k.add(ball(size * r * (fine ? 1 : 1.12), fine), '#FFF6E2', { at: [Math.sin(ang) * d, y, Math.cos(ang) * d], rot: [slope, ang, 0], scale: [1, 0.3, 1] })
  }
  return k.build()
}

// ---------------------------------------------------------------------------
// Strawberries
// ---------------------------------------------------------------------------
/** Fat berry standing on its tip. Height about 1. */
export function strawberry() {
  const k = new Kit()
  const profile: [number, number][] = [[0, 0], [0.13, 0.03], [0.31, 0.27], [0.43, 0.56], [0.41, 0.8], [0.24, 0.95], [0, 0.97]]
  k.add(turned(profile, 14, 2), ['#E9505A', '#F4737A'])
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  for (let row = 0; row < 5; row++) {
    const p = curve.getPoint(0.24 + row * 0.115)
    const n = 5 + Math.min(row, 2) * 2
    for (let i = 0; i < n; i++) {
      const a = ((i + (row % 2) * 0.5) / n) * TAU
      k.add(new THREE.OctahedronGeometry(0.034), '#FFE3A0', { at: [Math.sin(a) * (p.x + 0.002), p.y, Math.cos(a) * (p.x + 0.002)], rot: [0, a, 0], scale: [0.8, 1.35, 0.5] })
    }
  }
  for (let i = 0; i < 7; i++) k.add(leaf(0.42, 0.2, 0.75, 4, 0.2), ['#6BB56D', '#93CF7E'], { at: [0, 0.95, 0], rot: [1.15, (i / 7) * TAU, 0] })
  k.add(tube([[0, 0.93, 0], [0.02, 1.08, 0.02], [0.1, 1.2, 0.05]], () => 0.035, 4, 6), '#7DBE74')
  return k.build()
}

/** Leafy crown the berries hang from. */
export function berryPlant() {
  const k = new Kit()
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.2
    const [x, z] = [Math.sin(a) * 0.42, Math.cos(a) * 0.42]
    k.add(tube([[0, 0, 0], [x * 0.5, 0.42, z * 0.5], [x, 0.56, z]], () => 0.026, 4, 5), STEM, {}, 0.02)
    for (const turn of [-0.95, 0, 0.95]) k.add(leaf(0.4, 0.34, 0.5, 3, 0.2), ['#67B26C', '#9FD583'], { at: [x, 0.55, z], rot: [1.15, a + turn, 0] }, 0.03)
  }
  for (let i = 0; i < 3; i++) {
    const a = i * 2.2 + 0.7
    for (let j = 0; j < 5; j++) k.add(leaf(0.1, 0.1, 0, 2), '#FFFAEC', { at: [Math.sin(a) * 0.28, 0.72, Math.cos(a) * 0.28], rot: [1.3, (j / 5) * TAU, 0] }, 0.03)
    k.add(ball(0.04, 0), '#FFD977', { at: [Math.sin(a) * 0.28, 0.73, Math.cos(a) * 0.28] }, 0.03)
  }
  return skyward(k.build(), 0.4)
}

// ---------------------------------------------------------------------------
// Rocks and small finds
// ---------------------------------------------------------------------------
export const rock = (seed: number, moss = false) =>
  new Kit().add(ball(0.6, 2, 0.09, seed), moss ? ['#B3A596', '#A2CD8D'] : ['#BBA892', '#E3D3BC'], { at: [0, 0.22, 0], scale: [1.15, 0.72, 0.95] }).build()

export function shell(tone: Tone = ['#F7B6A8', '#FFE4D4']) {
  const k = new Kit()
  for (let i = -3; i <= 3; i++) k.add(ball(0.12, 1), tone, { at: [Math.sin(i * 0.36) * 0.2, 0.05, -Math.cos(i * 0.36) * 0.2 + 0.1], rot: [0, -i * 0.36, 0], scale: [0.55, 0.45, 1.9] })
  return k.add(box(0.16, 0.07, 0.08, 0.03), tone, { at: [0, 0.04, 0.16] }).build()
}

export function starfish() {
  const k = new Kit().add(ball(0.13, 1), '#F6A27E', { at: [0, 0.05, 0], scale: [1, 0.5, 1] })
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * TAU
    k.add(ball(0.12, 1), '#F6A27E', { at: [Math.sin(a) * 0.17, 0.045, Math.cos(a) * 0.17], rot: [0, a, 0], scale: [0.62, 0.42, 1.55] }).add(ball(0.025, 0), '#FFE1BE', { at: [Math.sin(a) * 0.17, 0.1, Math.cos(a) * 0.17] })
  }
  return k.build()
}

/** Crystal cluster: tapered hex shards from a rocky base (Crystal Creek). */
export function crystal(tone: Tone = ['#7FC4DE', '#DFF6FF']) {
  const k = new Kit()
  k.add(ball(0.55, 1, 0.12, 3), ['#9AA5A8', '#C3CDCE'], { at: [0, 0.10, 0], scale: [1.3, 0.55, 1.1] })
  const shard = (h: number, r: number, x: number, z: number, tilt: number, ry: number) =>
    k.add(new THREE.ConeGeometry(r, h, 6).translate(0, h / 2, 0), tone, { at: [x, 0.18, z], rot: [tilt, ry, tilt * 0.6] })
  shard(1.5, 0.30, 0, 0, 0.08, 0.4)
  shard(1.05, 0.22, 0.42, 0.18, 0.34, 1.7)
  shard(0.8, 0.18, -0.38, 0.22, -0.3, 2.9)
  shard(0.55, 0.13, 0.1, -0.4, 0.5, 0.9)
  return k.build()
}
