import * as THREE from 'three'
import { srgb } from '../lib/clay'
import { POND_LEVEL, STREAM, beachMask, inland, pondEdge, rim, terrain, terrainNormal } from './layout'
import { SPAN } from './paint'
import { COASTAL_BED_BOUNDS, LAGOON_BASIN } from './water'

const TAU = Math.PI * 2
const { sin, cos, abs, PI } = Math

/** Walkable top of the island, textured with the painted ground. */
export function islandTop(rings = 92, seg = 264) {
  const pos: number[] = []
  const nor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= rings; i++) {
    const s = i / rings
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU
      const r = rim(a) * s
      const [x, z] = [cos(a) * r, sin(a) * r]
      pos.push(x, terrain(x, z), z)
      nor.push(...(s > 0.999 ? [cos(a) * 0.6, 0.8, sin(a) * 0.6] : terrainNormal(x, z)))
      uv.push(x / (2 * SPAN) + 0.5, z / (2 * SPAN) + 0.5)
      if (i < rings && j < seg) {
        const p = i * (seg + 1) + j
        idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  return g
}

/** Earthy edge: three courses of rounded stone under a fringe of turf. */
export function islandEdge(seg = 600, rings = 18) {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const turf = srgb('#93C877')
  const soil = srgb('#B98A64')
  const stones = ['#CDA680', '#DBBB98', '#BE9A7C', '#C9AB8E', '#D8B48C', '#B8957B'].map(srgb)
  const wet = srgb('#9A8272')
  const c = new THREE.Color()
  for (let i = 0; i <= rings; i++) {
    const t = i / rings
    for (let j = 0; j <= seg; j++) {
      const a = (j / seg) * TAU
      const R = rim(a)
      const top = terrain(cos(a) * R, sin(a) * R)
      const y = top + (-2.6 - top) * t
      const fringe = 0.12 + 0.05 * sin(a * 47) + 0.035 * sin(a * 83 + 1)
      const course = Math.min(Math.floor(Math.max(t - 0.1, 0) / 0.3), 2)
      const v = (Math.max(t - 0.1, 0) / 0.3) % 1
      const u = a * [27, 21, 25][course] + 1.3 * sin(a * 6 + course) + course * 1.9
      const stone = abs(sin(u)) ** 0.42 * abs(sin(PI * v)) ** 0.5
      const out = t < 0.1 ? 0.3 * sin((t / 0.1) * PI * 0.5) : 0.1 + 0.95 * stone + 0.5 * t
      const r = R + out * (1 - 0.6 * beachMask(a))
      pos.push(cos(a) * r, y, sin(a) * r)
      if (t < fringe) c.copy(turf)
      else {
        c.copy(stones[(Math.floor(u / PI) * 5 + course * 2 + 600) % 6])
        c.lerp(soil, 0.75 * (1 - Math.min(stone * 1.5, 1)))
        c.lerp(wet, 0.7 * Math.max(0, Math.min(1, (0.35 - y) / 0.5)))
      }
      col.push(c.r, c.g, c.b)
      if (i < rings && j < seg) {
        const p = i * (seg + 1) + j
        idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  // close the seam where the ring meets itself
  const n = g.attributes.normal
  for (let i = 0; i <= rings; i++) n.setXYZ(i * (seg + 1) + seg, n.getX(i * (seg + 1)), n.getY(i * (seg + 1)), n.getZ(i * (seg + 1)))
  return g
}

/** Pond surface, stream ribbon and the fall over the edge, in one mesh. */
export function freshWater() {
  const pos: number[] = []
  const uv: number[] = []
  const flow: number[] = []
  const edge: number[] = []
  const idx: number[] = []
  const push = (x: number, y: number, z: number, u: number, v: number, f: number, e: number) => {
    pos.push(x, y, z)
    uv.push(u, v)
    flow.push(f)
    edge.push(e)
  }
  const seg = 72
  const [cx, cz] = [28.4, -9]
  for (let i = 0; i <= 6; i++)
    for (let j = 0; j <= seg; j++) {
      const [ex, ez] = pondEdge((j / seg) * TAU)
      const t = i / 6
      push(cx + (ex - cx) * t, POND_LEVEL, cz + (ez - cz) * t, 0.5, 0, 0, (1 - t) * 1.0)
      if (i < 6 && j < seg) {
        const p = i * (seg + 1) + j
        idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1)
      }
    }
  // stream centre line, then an arc over the lip
  const line: [number, number, number][] = []
  for (const [x, z] of STREAM) if (inland(x, z) > 0.35) line.push([x, POND_LEVEL - 0.01, z])
  const [lx, , lz] = line[line.length - 1]
  const [px, , pz] = line[line.length - 5]
  const l = Math.hypot(lx - px, lz - pz)
  const [dx, dz] = [(lx - px) / l, (lz - pz) / l]
  for (const [o, y] of [[0.35, 2.44], [0.75, 2.24], [1.1, 1.85], [1.4, 1.3], [1.6, 0.6], [1.72, -0.25]]) line.push([lx + dx * o, y, lz + dz * o])
  const base = pos.length / 3
  let v = 0
  line.forEach(([x, y, z], i) => {
    const [qx, qy, qz] = line[Math.max(i - 1, 0)]
    const [nx, , nz] = line[Math.min(i + 1, line.length - 1)]
    v += Math.hypot(x - qx, y - qy, z - qz)
    const d = Math.hypot(nx - qx, nz - qz) || 1
    const w = 1.12 + 0.12 * sin(i * 0.9)
    const [sx, sz] = [(-(nz - qz) / d) * w, ((nx - qx) / d) * w]
    for (let k = 0; k <= 4; k++) push(x + sx * (k / 2 - 1), y + (y < 2.3 ? 0.12 * (1 - (k / 2 - 1) ** 2) : 0), z + sz * (k / 2 - 1), k / 4, v, Math.min(i / 5, 1), 0.5)
    if (i) for (let k = 0; k < 4; k++) {
      const p = base + (i - 1) * 5 + k
      idx.push(p, p + 5, p + 1, p + 1, p + 5, p + 6)
    }
  })
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setAttribute('aFlow', new THREE.Float32BufferAttribute(flow, 1))
  g.setAttribute('aEdge', new THREE.Float32BufferAttribute(edge, 1))
  g.setIndex(idx)
  return { geometry: g, splash: [lx + dx * 1.8, 0, lz + dz * 1.8] as [number, number, number] }
}

/**
 * Simple sandy underwater floor shelf beneath the Sea Edge and Lagoon volumes.
 * Uses `COASTAL_BED_BOUNDS.sampleFloor` so visual floor and aquatic collision agree.
 */
export function seabedShelf(rings = 26, seg = 52) {
  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const shallowSand = srgb('#EAD8AE')
  const midSand = srgb('#D2C498')
  const lagoonFloor = srgb('#9BB8A3')
  const c = new THREE.Color()
  const { thetaMin, thetaMax, sampleFloor } = COASTAL_BED_BOUNDS

  for (let i = 0; i <= rings; i++) {
    const s = i / rings
    for (let j = 0; j <= seg; j++) {
      const u = j / seg
      const theta = thetaMin + (thetaMax - thetaMin) * u
      const { x, y, z } = sampleFloor(theta, s)
      // Tuck the inner seam slightly under the beach sand mesh to prevent z-fighting.
      const seamDip = s < 0.08 ? -0.06 * (1 - s / 0.08) : 0
      pos.push(x, y + seamDip, z)
      const depthNorm = Math.max(0, Math.min(1, -y / 3.2))
      const basinMix = Math.max(0, 1 - Math.hypot(x - LAGOON_BASIN[0], z - LAGOON_BASIN[1]) / 16)
      const ripple = 0.05 * sin(x * 0.7 + z * 0.5)
      c.copy(shallowSand)
        .lerp(midSand, Math.min(1, depthNorm * 0.85 + ripple))
        .lerp(lagoonFloor, basinMix * 0.55)
      col.push(c.r, c.g, c.b)
      if (i < rings && j < seg) {
        const p = i * (seg + 1) + j
        idx.push(p, p + 1, p + seg + 1, p + 1, p + seg + 2, p + seg + 1)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3))
  g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3), 1))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
