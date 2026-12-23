import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { srgb } from '../lib/clay'

/** A flat colour, or [bottom, top] for a vertical blend. */
export type Tone = string | readonly [string, string]
export type V3 = readonly [number, number, number]

export interface Place {
  at?: V3
  rot?: V3
  scale?: number | V3
}

const matrix = ({ at = [0, 0, 0], rot = [0, 0, 0], scale = 1 }: Place) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(...at),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ')),
    typeof scale === 'number' ? new THREE.Vector3(scale, scale, scale) : new THREE.Vector3(...scale),
  )

/**
 * Collects simple rounded shapes into one vertex-coloured mesh, so a whole cottage is a single draw call.
 * Every vertex carries `aSway`: how far the wind may push it, in units.
 */
export class Kit {
  private parts: THREE.BufferGeometry[] = []

  add(geo: THREE.BufferGeometry, tone: Tone, place: Place = {}, sway: number | ((y: number) => number) = 0) {
    let g = geo.clone()
    for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    g.morphAttributes = {}
    if (!g.index) g = mergeVertices(g)
    g.applyMatrix4(matrix(place))
    const pos = g.attributes.position
    g.computeBoundingBox()
    const { min, max } = g.boundingBox!
    const [lo, hi] = (typeof tone === 'string' ? [tone, tone] : tone).map(srgb)
    const colour = new Float32Array(pos.count * 3)
    const bend = new Float32Array(pos.count)
    const c = new THREE.Color()
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i)
      c.copy(lo).lerp(hi, (y - min.y) / Math.max(max.y - min.y, 1e-4)).toArray(colour, i * 3)
      bend[i] = typeof sway === 'number' ? sway : sway(y)
    }
    g.setAttribute('color', new THREE.BufferAttribute(colour, 3))
    g.setAttribute('aSway', new THREE.BufferAttribute(bend, 1))
    g.setIndex(Array.from(g.index!.array)) // one index type for merging
    g.boundingBox = null
    this.parts.push(g)
    return this
  }

  /** Drop in something already built, keeping its colours. */
  put(built: THREE.BufferGeometry, place: Place = {}) {
    this.parts.push(built.clone().applyMatrix4(matrix(place)))
    return this
  }

  get empty() {
    return this.parts.length === 0
  }

  build(): THREE.BufferGeometry {
    const g = mergeGeometries(this.parts)!
    g.computeBoundingSphere()
    this.parts = []
    return g
  }
}

// ---------------------------------------------------------------------------
// Shapes
// ---------------------------------------------------------------------------
const weld = (g: THREE.BufferGeometry) => {
  g.deleteAttribute('uv')
  g.deleteAttribute('normal')
  const w = mergeVertices(g, 1e-4)
  w.computeVertexNormals()
  return w
}

/** Smooth low-poly ball. `lumps` makes it a little hand-pressed. */
export function ball(r = 1, detail = 2, lumps = 0, seed = 0) {
  const g = weld(new THREE.IcosahedronGeometry(r, detail))
  if (!lumps) return g
  const p = g.attributes.position
  const v = new THREE.Vector3()
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i)
    const [x, y, z] = v.clone().divideScalar(r).toArray()
    const n = Math.sin(x * 2.7 + seed) * Math.cos(y * 2.3 - seed * 1.7) + Math.sin(z * 3.1 + seed * 2.3) * 0.7
    v.multiplyScalar(1 + n * lumps)
    p.setXYZ(i, v.x, v.y, v.z)
  }
  g.computeVertexNormals()
  return g
}

export const box = (w: number, h: number, d: number, r = 0.08) => new RoundedBoxGeometry(w, h, d, r > 0.15 ? 2 : 1, Math.min(r, w / 2.01, h / 2.01, d / 2.01))
/** Upright rod with round ends; `h` is the full height, base at y = 0. */
export const peg = (r: number, h: number, seg = 8) => new THREE.CapsuleGeometry(r, Math.max(h - 2 * r, 0.001), 2, seg).translate(0, h / 2, 0)
export const ring = (r: number, t: number, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, 6, 20, arc)

/** Surface of revolution through smooth profile points [radius, y]. */
export function turned(profile: [number, number][], seg = 18, smoothSteps = 4) {
  const curve = new THREE.SplineCurve(profile.map(([x, y]) => new THREE.Vector2(x, y)))
  const pts = curve.getPoints((profile.length - 1) * smoothSteps).map((p) => new THREE.Vector2(Math.max(p.x, 0), p.y))
  return weld(new THREE.LatheGeometry(pts, seg))
}

/** Tapered tube through points. */
export function tube(pts: V3[], radius: (t: number) => number, seg = 10, radial = 8) {
  const path = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)))
  const g = new THREE.TubeGeometry(path, seg, 1, radial)
  const p = g.attributes.position
  const c = new THREE.Vector3()
  const v = new THREE.Vector3()
  for (let i = 0; i <= seg; i++) {
    path.getPointAt(i / seg, c)
    for (let j = 0; j <= radial; j++) {
      const k = i * (radial + 1) + j
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(radius(i / seg)).add(c)
      p.setXYZ(k, v.x, v.y, v.z)
    }
  }
  return weld(g)
}

/** Flat outline pushed out and rounded off. Centred in depth. */
export function puffy(shape: THREE.Shape | THREE.Shape[], depth: number, bevel: number, curve = 10) {
  return new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(depth - 2 * bevel, 0.001),
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 3,
    curveSegments: curve,
  }).translate(0, 0, bevel - depth / 2)
}

/** Curved strip with a soft fold: petals, leaves, blades, fronds. Grows up +Y and bends towards +Z. */
export function leaf(length: number, width: number, bend = 0.6, seg = 4, fold = 0.15, shape = (t: number) => Math.sin(Math.PI * (0.08 + 0.92 * t)) ** 0.75, tip = 0.02) {
  const pos: number[] = []
  const idx: number[] = []
  let y = 0
  let z = 0
  for (let i = 0; i <= seg; i++) {
    const t = i / seg
    const w = (i === seg ? tip : shape(t)) * width * 0.5
    pos.push(-w, y, z, 0, y, z - fold * w, w, y, z)
    const a = bend * (t + 0.5 / seg)
    y += (Math.cos(a) * length) / seg
    z += (Math.sin(a) * length) / seg
    if (i < seg) {
      const k = i * 3
      idx.push(k, k + 1, k + 4, k, k + 4, k + 3, k + 1, k + 2, k + 5, k + 1, k + 5, k + 4)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Point normals away from a centre so overlapping puffs shade as one soft mass. */
export function soften(g: THREE.BufferGeometry, centre: V3, amount = 0.6) {
  const p = g.attributes.position
  const n = g.attributes.normal
  const v = new THREE.Vector3()
  const m = new THREE.Vector3()
  const c = new THREE.Vector3(...centre)
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).sub(c).normalize()
    m.fromBufferAttribute(n, i).lerp(v, amount).normalize()
    n.setXYZ(i, m.x, m.y, m.z)
  }
  return g
}

export function starShape(r = 1, inner = 0.52) {
  const s = new THREE.Shape()
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i * Math.PI) / 5
    const q = i % 2 ? r * inner : r
    s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q)
  }
  s.closePath()
  return s
}

export function heartShape(r = 1) {
  const s = new THREE.Shape()
  s.moveTo(0, -0.9 * r)
  s.bezierCurveTo(-1.5 * r, 0.1 * r, -0.85 * r, 1.05 * r, 0, 0.45 * r)
  s.bezierCurveTo(0.85 * r, 1.05 * r, 1.5 * r, 0.1 * r, 0, -0.9 * r)
  return s
}
