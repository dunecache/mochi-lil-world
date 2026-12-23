import { BEDS } from './paint'
import {
  COTTAGE, LIGHTHOUSE, MAIN_PATH, POND_LEVEL, STAIR, STARS, ZONES, BIOMES, CREEK_LINE, GATEWAYS, beachMask, biomeGround, clearance, distToLine, gatewayY, inland, onSand, pathEdge, pondDist, pondEdge, rim, stairY, starsGround, starsRim, terrain, zoneById, type XZ,
  CREEK_CROSSING, CREEK_JETTY, CREEK_SINGING, HOLLOW_LANTERNS, HOLLOW_PATH, HOLLOW_SWING, HOLLOW_TREE, LAGOON_JETTY, FOREST_ELDEST, FOREST_GROVE, FOREST_LOG, FOREST_PATH, MEADOW_HERO_TREE,
  MEADOW_PATH,
  MEADOW_WINDMILL,
} from './layout'
import { seeded } from './random'
import { STAR_SIGNS } from './starSpots'

const TAU = Math.PI * 2
const { hypot, atan2, sin, cos } = Math

export interface Spot {
  x: number
  y: number
  z: number
  ry: number
  s: number
  /** Lean away from vertical, radians. */
  tilt?: number
}
/** Solid capsule on the ground plan: a circle when both ends coincide. */
export interface Solid {
  a: XZ
  b: XZ
  r: number
}

const near = (c: XZ, x: number, z: number) => hypot(x - c[0], z - c[1])
const at = (id: keyof typeof zoneById) => zoneById[id].at

/** Where everything stands. Pure data, so it can be checked without a renderer. */
export function plantIsland(density = 1) {
  const rng = seeded(2024)
  const spots: Record<string, Spot[]> = {}
  const solids: Solid[] = []
  const shade: { x: number; z: number; r: number }[] = []
  const taken: { x: number; z: number; r: number }[] = []

  const add = (kind: string, x: number, z: number, s = 1, o: Partial<Spot> = {}) => {
    ;(spots[kind] ??= []).push({ x, y: terrain(x, z), z, ry: rng() * TAU, s, ...o })
  }
  const block = (x: number, z: number, r: number) => solids.push({ a: [x, z], b: [x, z], r })
  const claim = (x: number, z: number, r: number) => taken.push({ x, z, r })
  const free = (x: number, z: number, r: number) => taken.every((t) => hypot(t.x - x, t.z - z) > t.r + r)
  // Nothing tall may stand between a postcard camera and its subject.
  const sightlines = ZONES.map(({ view: v }) => {
    const reach = Math.cos(v.pitch) * v.distance
    return { a: [v.look[0], v.look[2]] as XZ, b: [v.look[0] + sin(v.yaw) * (reach + 1), v.look[2] + cos(v.yaw) * (reach + 1)] as XZ }
  })
  const inShot = (x: number, z: number, wide: number) =>
    sightlines.some(({ a, b }) => {
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.min(Math.max(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz), 0), 1)
      return t > 0.15 && hypot(x - a[0] - dx * t, z - a[1] - dz * t) < wide + 1.6
    })
  const land = (): XZ => {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * 49
    return [cos(a) * r, sin(a) * r]
  }
  const around = (c: XZ, r: number, inner = 0): XZ => {
    const a = rng() * TAU
    const d = Math.sqrt(rng.range((inner / r) ** 2, 1)) * r
    return [c[0] + cos(a) * d, c[1] + sin(a) * d]
  }

  for (const p of PROPS) claim(...p.at, (p.r ?? 0.3) + 0.15)
  for (const s of SIGNS) claim(...s.at, 0.5)
  for (const s of STAR_SIGNS) claim(...s.at, 0.5)

  // --- trees -----------------------------------------------------------------
  const tree = (kind: string, x: number, z: number, s: number) => {
    add(kind, x, z, s)
    const wide = kind === 'shadeTree' ? 2.6 : 1.5
    claim(x, z, wide * s)
    block(x, z, kind === 'shadeTree' ? 0.85 : 0.42 * s)
    shade.push({ x, z, r: wide * s * 1.35 })
  }
  tree('shadeTree', 8.6, 31.2, 1)
  for (const [k, x, z, s] of [
    ['roundFresh', -11.5, 32.5, 1.1], ['tallMint', -15, 28.5, 1.05], ['roundOlive', -9.6, 38.2, 0.9], ['roundFresh', 14.6, 35.4, 0.95],
    ['blossom', 6.8, -11.2, 0.95], ['tallMint', -7.6, -10.6, 1], ['roundOlive', 12.6, -2.4, 0.9],
    ['blossom', -38.4, 9.5, 1.05], ['roundOlive', -36, -3.6, 1], ['tallMint', -39.6, 1, 1.05], ['roundFresh', -33.2, 16.4, 1.1], ['blossom', -22.4, 18.6, 0.9],
    ['roundMint', -16.8, -31.4, 1.05], ['tallMint', -22, -35.4, 1.1], ['roundMint', -33, -20, 1.1], ['tallMint', -14.6, -23.4, 0.95], ['roundMint', -36.4, -25.6, 0.95], ['roundMint', -28.4, -34.8, 0.9],
    ['roundFresh', 22.4, -32.4, 1.05], ['roundOlive', 36.4, -20.6, 1], ['tallMint', 32.4, 0.4, 0.95], ['blossom', 20, -13.4, 0.9],
    ['blossom', 9.2, 9.4, 1.05], ['roundFresh', 19.6, 6.4, 1.1], ['roundOlive', 13, -8.4, 0.95], ['roundFresh', 18.6, 14.8, 0.95],
  ] as [string, number, number, number][]) tree(k, x, z, s)
  for (let tries = 0, n = 0; tries < 4000 && n < 26; tries++) {
    const [x, z] = land()
    const s = rng.range(0.75, 1.1)
    if (clearance(x, z) < 2 || !free(x, z, 2.6) || inShot(x, z, 3) || onSand(x, z, 1.5)) continue
    if (near(at('meadow'), x, z) < 11.5 || near(at('garden'), x, z) < 9 || near([9.5, -32], x, z) < 11.5 || near(at('pond'), x, z) < 9.5 || near(at('grove'), x, z) < 9) continue
    if (near(COTTAGE, x, z) < 10 || (Math.abs(x) < 7 && z > 4)) continue // keep the hilltop and the view up to the cottage open
    tree(rng.pick(['roundFresh', 'roundFresh', 'roundOlive', 'tallMint', 'roundMint', 'blossom']), x, z, s)
    n++
  }
  for (const [x, z, s, ry] of [[18.4, 27.6, 1, 2.2], [22.4, 24, 1.1, 0.4], [38.8, 21.2, 1.05, 5.6], [30.4, 14.4, 0.92, 3.6], [16.6, 32.6, 0.86, 1.4]]) {
    add('palm', x, z, s, { ry })
    claim(x, z, 1.2)
    block(x, z, 0.4)
    shade.push({ x, z, r: 1.7 })
  }

  // --- mushrooms ---------------------------------------------------------------
  for (const [kind, x, z, s] of [
    ['mushroomBig', -29.4, -23.4, 1], ['mushroomBig', -19.4, -28.2, 0.84], ['mushroomPink', -25.6, -31, 1], ['mushroomPeach', -18.4, -22.8, 0.95],
    ['mushroomPink', -31.6, -26.8, 0.72], ['mushroomPeach', -22.6, -31.8, 0.66], ['mushroomBig', -26.8, -19.8, 0.5], ['mushroomPeach', -29.4, -26.2, 0.4], ['mushroomPink', -20.6, -24.6, 0.45],
  ] as [string, number, number, number][]) {
    add(kind, x, z, s)
    claim(x, z, 1.4 * s)
    block(x, z, 0.75 * s)
    shade.push({ x, z, r: 3.2 * s })
  }
  for (let n = 0, tries = 0; n < 34 && tries < 900; tries++) {
    const [x, z] = around(at('grove'), 12)
    if (clearance(x, z) < 0.35 || !free(x, z, 0.4)) continue
    add(rng.pick(['capCoral', 'capPink', 'capPeach']), x, z, rng.range(0.1, 0.24), { tilt: rng.range(0, 0.12) })
    claim(x, z, 0.45)
    n++
  }

  // --- strawberry beds -------------------------------------------------------------
  for (const b of BEDS) {
    solids.push({ a: [b.at[0] - b.w / 2 + 1, b.at[1]], b: [b.at[0] + b.w / 2 - 1, b.at[1]], r: 1.05 })
    claim(b.at[0] - 2, b.at[1], 2.2)
    claim(b.at[0] + 2, b.at[1], 2.2)
    for (let i = 0; i < 4; i++) {
      const x = b.at[0] + (i - 1.5) * 1.7
      const y = terrain(x, b.at[1]) + 0.42
      add('berryPlant', x, b.at[1] - 0.15, rng.range(1.05, 1.3), { y })
      add('strawberry', x + rng.range(-0.75, -0.55), b.at[1] + rng.range(0.35, 0.6), rng.range(0.9, 1.15), { y: y - 0.04, tilt: rng.range(0.08, 0.28) })
      if (i % 2 || rng() > 0.3) add('strawberry', x + rng.range(0.5, 0.7), b.at[1] + rng.range(-0.7, 0.5), rng.range(0.7, 0.95), { y: y - 0.03, tilt: rng.range(0.1, 0.35) })
    }
  }

  // --- pond ---------------------------------------------------------------------------
  for (let i = 0; i < 40; i++) {
    const phi = (i / 40) * TAU + rng.range(-0.05, 0.05)
    const [x, z] = pondEdge(phi)
    if (Math.abs(x - 27) < 2 || (x > 33.4 && z < -8.2)) continue
    const k = rng.range(1.02, 1.09)
    const [px, pz] = [28.4 + (x - 28.4) * k, -9 + (z + 9) * k]
    if (i % 3 === 0) add('reed', 28.4 + (x - 28.4) * 0.96, -9 + (z + 9) * 0.96, rng.range(0.8, 1.15), { y: POND_LEVEL - 0.15 })
    else add(rng() < 0.4 ? 'mossRock' : 'rockA', px, pz, rng.range(0.4, 0.85), { y: terrain(px, pz) - 0.05 })
  }
  for (const [x, z, s, f] of [[23.4, -10.2, 1, 1], [24.4, -8.4, 0.7, 0], [22.7, -8.3, 0.62, 0], [30.6, -11.2, 1.05, 1], [32.2, -10.2, 0.72, 0], [31.4, -7.2, 0.9, 1], [30, -6.2, 0.62, 0], [33, -7.6, 0.6, 0], [24.6, -12.2, 0.66, 0], [30.2, -9.4, 0.5, 0]])
    add(f ? 'lilyBloom' : 'lily', x, z, s, { y: POND_LEVEL + 0.015 })

  // --- beach ---------------------------------------------------------------------------
  const sandy = (x: number, z: number) => beachMask(atan2(z, x)) > 0.9 && terrain(x, z) > 0.12 && terrain(x, z) < 1.9
  for (let n = 0, tries = 0; n < 34 && tries < 1500; tries++) {
    const [x, z] = around([28, 27], 18)
    if (!sandy(x, z) || pathEdge(x, z) < 0.3 || !free(x, z, 0.3)) continue
    add(rng.pick(['shellPink', 'shellPink', 'shellCream', 'starfish']), x, z, rng.range(0.8, 1.5))
    claim(x, z, 0.4)
    n++
  }
  for (const [x, z, s] of [[40.6, 21, 1.6], [41.8, 19.6, 1], [39.6, 20.2, 0.7], [16, 35.6, 1.4], [17.4, 36.4, 0.8], [44.6, 13.6, 1.5], [44.8, 10, 1.7], [42.6, 7.8, 1.2], [39.8, 8.8, 0.8], [38.8, 13.4, 0.7]]) {
    add('rockB', x, z, s)
    block(x, z, 0.62 * s)
    claim(x, z, 0.7 * s)
  }

  // --- rocks inland and along the coast ----------------------------------------------------
  for (let n = 0, tries = 0; n < 30 && tries < 1500; tries++) {
    const [x, z] = land()
    const s = rng.range(0.45, 1.15)
    if (clearance(x, z) < 0.7 + s * 0.5 || !free(x, z, 0.7) || onSand(x, z, 0.6) || near(COTTAGE, x, z) < 9 || near([9.5, -32], x, z) < 10) continue
    add(near(at('grove'), x, z) < 15 || rng() < 0.4 ? 'mossRock' : 'rockA', x, z, s)
    if (s > 0.6) block(x, z, 0.55 * s)
    claim(x, z, 0.8 * s)
    n++
  }
  for (let i = 0; i < 92; i++) {
    const a = (i / 92) * TAU + rng.range(-0.03, 0.03)
    const b = beachMask(a)
    if (b > 0.25 || Math.abs(a - TAU + 0.33) < 0.07) continue
    const r = rim(a) + rng.range(0.9, 2.2)
    add(rng.pick(['rockA', 'rockB', 'rockC']), cos(a) * r, sin(a) * r, rng.range(1, 2.3), { y: rng.range(-0.55, -0.1) })
  }

  // --- bushes, ferns ---------------------------------------------------------------------------
  for (let n = 0, tries = 0; n < 60 && tries < 4000; tries++) {
    const [x, z] = land()
    const s = rng.range(0.7, 1.35)
    if (clearance(x, z) < 0.9 * s || !free(x, z, 0.95 * s) || onSand(x, z, 1) || near(at('meadow'), x, z) < 10 || near(COTTAGE, x, z) < 8.4 || near([9.5, -32], x, z) < 10) continue
    add(rng.pick(['bush', 'bush', 'bushRose', 'bushBerry', 'bushMint']), x, z, s)
    claim(x, z, 0.95 * s)
    if (s > 0.9) block(x, z, 0.62 * s)
    n++
  }
  for (let n = 0, tries = 0; n < 44 && tries < 1800; tries++) {
    const [x, z] = n < 32 ? around(at('grove'), 14) : land()
    if (clearance(x, z) < 0.4 || !free(x, z, 0.45) || onSand(x, z, 1) || near(COTTAGE, x, z) < 10) continue
    add('fern', x, z, rng.range(0.7, 1.25))
    claim(x, z, 0.5)
    n++
  }

  // --- flowers -------------------------------------------------------------------------------------
  // Keep the few steps between a posing Mochi and the postcard camera low.
  const hidesMochi = (x: number, z: number) =>
    ZONES.some(({ spawn: [mx, mz] }, i) => {
      const [cx, cz] = sightlines[i].b
      const l = hypot(cx - mx, cz - mz)
      const [ux, uz] = [(cx - mx) / l, (cz - mz) / l]
      const along = (x - mx) * ux + (z - mz) * uz
      return along > -0.5 && along < 9 && Math.abs((x - mx) * uz - (z - mz) * ux) < 0.9
    })
  const bloom = (kinds: string[], n: number, sample: () => XZ, size: [number, number], margin = 0.3, gap = 0.28) => {
    for (let k = 0, tries = 0; k < n * density && tries < n * 14; tries++) {
      const [x, z] = sample()
      if (clearance(x, z) < margin || onSand(x, z, 0.4) || !free(x, z, gap) || hidesMochi(x, z)) continue
      add(rng.pick(kinds), x, z, rng.range(...size), { tilt: rng.range(0, 0.12) })
      k++
    }
  }
  const ALL = ['daisyWhite', 'daisyYellow', 'daisyPink', 'tulipCoral', 'spireLilac', 'daisyLilac']
  // the meadow grows in drifts, each led by one or two colours
  for (let d = 0; d < 26; d++) {
    const c = around(at('meadow'), 12.5)
    const kinds = [ALL[d % 6], ALL[d % 6], rng.pick(ALL)]
    bloom(kinds, 24, () => around(c, 3.4), d % 3 ? [0.65, 1.15] : [1.1, 1.75], 0.25, 0.1)
  }
  bloom(ALL, 80, () => around(at('garden'), 13), [0.5, 0.9])
  // drifts tumbling down the lawn between the cottage and the pond
  for (const [i, c] of ([[7.6, 5.6], [13.4, 5], [8.4, 14.8], [15.6, 16.6], [12, 20.6], [4.6, 18.2], [21, 10.4], [15, -4.4], [-9.6, 14.4], [-14.6, 20.6], [16.4, -18.6], [36, 5]] as XZ[]).entries())
    bloom([ALL[(i * 2 + 1) % 6], ALL[(i * 2 + 1) % 6], ALL[(i + 3) % 6]], 22, () => around(c, 2.5), [0.55, 1.05], 0.25, 0.2)
  bloom(['tulipCoral', 'daisyWhite', 'daisyPink', 'spireLilac'], 130, () => around(COTTAGE, 11.5, 6.6), [0.55, 0.95], 0.2)
  bloom(ALL, 290, land, [0.5, 1])
  bloom(['daisyWhite', 'daisyYellow'], 40, () => around(at('strawberry'), 14, 9), [0.5, 0.8])
  // front garden, inside the fence
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1
    const x = side * rng.range(1.7, 5.6)
    const z = i % 3 ? rng.range(-1.7, -0.9) : rng.range(0.3, 1.1)
    if ((Math.abs(x - 5) < 0.6 && z > 0) || !free(x, z, 0.12)) continue
    add(rng.pick(['tulipCoral', 'daisyWhite', 'daisyPink', 'spireLilac', 'daisyYellow']), x, z, rng.range(0.55, 0.85))
  }
  // starry island
  for (let k = 0, tries = 0; k < 90 && tries < 900; tries++) {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * (starsRim(a) - 0.8)
    const [x, z] = [STARS.x + cos(a) * r, STARS.z + sin(a) * r]
    const onWay = hypot(x + 41.6, z + 49) < 2.2 || hypot(x - STARS.x - 1.2, z - STARS.z + 1.6) < 1
    if (onWay) continue
    add(rng.pick(['daisyLilac', 'spireLilac', 'daisyPink', 'daisyLilac']), x, z, rng.range(0.4, 0.85), { y: starsGround(x, z) - 0.02 })
    k++
  }

  for (let k = 0; k < 170 * density; k++) {
    const a = rng() * TAU
    const r = Math.sqrt(rng()) * (starsRim(a) - 0.35)
    const [x, z] = [STARS.x + cos(a) * r, STARS.z + sin(a) * r]
    add(k % 7 ? 'grassStar' : 'clover', x, z, rng.range(0.55, 1.05), { y: starsGround(x, z) - 0.03 })
  }

  // --- ground cover ----------------------------------------------------------------------------------
  for (let k = 0, tries = 0; k < 230 * density && tries < 3600; tries++) {
    const [x, z] = k % 3 === 0 ? around(at('garden'), 12) : k % 3 === 1 ? around([11, 13], 9) : land()
    if (clearance(x, z) < 0.12 || onSand(x, z, 0.4)) continue
    add('clover', x, z, rng.range(0.9, 1.6))
    k++
  }
  for (let k = 0, tries = 0; k < 3800 * density && tries < 16000; tries++) {
    // a third of the tufts hug the path edges, so the way reads clearly
    let [x, z] = land()
    if (k % 3 === 0) {
      const p = rng.pick(MAIN_PATH.points)
      const a = rng() * TAU
      const d = MAIN_PATH.half + rng.range(0.15, 0.9)
      ;[x, z] = [p[0] + cos(a) * d, p[1] + sin(a) * d]
    }
    const c = clearance(x, z)
    if (c < 0.12 || onSand(x, z, 0.4) || BEDS.some((b) => Math.abs(x - b.at[0]) < b.w / 2 + 0.3 && Math.abs(z - b.at[1]) < b.d / 2 + 0.3)) continue
    add(near(at('grove'), x, z) < 13 ? 'grassMint' : 'grass', x, z, rng.range(0.6, 1.25))
    k++
  }
  // a few long grasses where sand meets turf
  for (let i = 0; i < 60; i++) {
    const a = rng.range(0.2, 1.4)
    const r = rim(a) - rng.range(17.5, 20)
    const [x, z] = [cos(a) * r, sin(a) * r]
    if (clearance(x, z) > 0.4 && free(x, z, 0.3)) add('duneGrass', x, z, rng.range(1.3, 2.2), { y: terrain(x, z) - 0.05 })
  }

  // --- cloud steps ---------------------------------------------------------------------------------------
  const steps = 19
  for (let i = 0; i <= steps; i++) {
    const t = 0.055 + (i / steps) * 0.945
    const p = STAIR.points[Math.round(t * (STAIR.points.length - 1))]
    add('cloudStep', p[0], p[1], 1.18, { y: stairY(t) - 0.02 })
  }

  // --- biome discs (Phase 4) ---------------------------------------------------------------------------------
  // Each disc gets its own planting plan. `add` reads terrain(), which now
  // includes the discs, so heights agree with the disc meshes.
  const TALL = new Set(['shadeTree', 'roundFresh', 'roundOlive', 'roundMint', 'tallMint', 'blossom', 'palm', 'mushroomBig', 'mushroomPink', 'mushroomPeach', 'capCoral', 'capPink', 'capPeach', 'crystal', 'crystalPink', 'rockB', 'rockC'])
  const plantDisc = (discId: string, plan: [string, number, number?][]) => {
    const disc = BIOMES.find((b) => b.id === discId)!
    const zone = zoneById[disc.id]
    for (const [kind, count, baseScale = 1] of plan) {
      const wanted = Math.round(count * density)
      let placed = 0
      for (let tries = 0; tries < wanted * 4 && placed < wanted; tries++) {
        const a = rng() * TAU
        const r = Math.sqrt(rng()) * disc.radius * 0.82
        const x = disc.center[0] + Math.cos(a) * r
        const z = disc.center[1] + Math.sin(a) * r
        if (Math.hypot(x - zone.spawn[0], z - zone.spawn[1]) < 3) continue
        if (GATEWAYS.some((g) => distToLine(g.points, x, z).d < 2.3)) continue
        if (disc.id === 'whispering-meadow') {
          if (Math.hypot(x - MEADOW_WINDMILL[0], z - MEADOW_WINDMILL[1]) < 3.4) continue
          if (Math.hypot(x - MEADOW_HERO_TREE[0], z - MEADOW_HERO_TREE[1]) < 2.4) continue
          if (TALL.has(kind) && distToLine(MEADOW_PATH, x, z).d < 1.3) continue
        }
        if (disc.id === 'ancient-hollow') {
          const dt = Math.hypot(x - HOLLOW_TREE[0], z - HOLLOW_TREE[1])
          if (dt < 3.4) continue
          if (TALL.has(kind) && dt < 6) continue
          if (Math.hypot(x - HOLLOW_SWING[0], z - HOLLOW_SWING[1]) < 1.8) continue
          if (HOLLOW_LANTERNS.some((l) => Math.hypot(x - l.at[0], z - l.at[1]) < 1.2)) continue
          if (TALL.has(kind) && distToLine(HOLLOW_PATH, x, z).d < 1.2) continue
        }
        if (disc.id === 'hidden-blue') {
          const dc = Math.hypot(x - disc.center[0], z - disc.center[1])
          if (TALL.has(kind) && dc < 2.2) continue
          if (Math.hypot(x - LAGOON_JETTY.at[0], z - LAGOON_JETTY.at[1]) < 1.6) continue
          if (TALL.has(kind) && dc > 11 && dc < 13.4) {
            const ang = Math.atan2(z - disc.center[1], x - disc.center[0])
            const home = Math.atan2(28 - disc.center[1], 36 - disc.center[0])
            if (Math.abs(ang - home) < 0.55) continue
          }
        }
        if (disc.id === 'crystal-creek') {
          if (Math.hypot(x - CREEK_SINGING[0], z - CREEK_SINGING[1]) < 2.8) continue
          if (Math.hypot(x - CREEK_JETTY.at[0], z - CREEK_JETTY.at[1]) < 1.5) continue
          if (TALL.has(kind) && Math.abs(x - CREEK_CROSSING[0]) < 1.6 && Math.abs(z - CREEK_CROSSING[1]) < 3.4) continue
        }
        if (disc.id === 'mushroom-forest') {
          const de = Math.hypot(x - FOREST_ELDEST[0], z - FOREST_ELDEST[1])
          if (de < 2.3) continue
          if (TALL.has(kind) && de < 6.4) continue
          if (FOREST_GROVE.some(([gx, gz]) => Math.hypot(x - gx, z - gz) < 1.9)) continue
          if (TALL.has(kind) && distToLine(FOREST_PATH, x, z).d < 1.2) continue
        }
        if (disc.id === 'hidden-blue' && biomeGround(disc, x, z) < 2.35) continue
        if (disc.id === 'ancient-hollow') {
          const dt = Math.hypot(x - HOLLOW_TREE[0], z - HOLLOW_TREE[1])
          if (dt < 3.4) continue
          if (TALL.has(kind) && dt < 6) continue
          if (Math.hypot(x - HOLLOW_SWING[0], z - HOLLOW_SWING[1]) < 1.8) continue
          if (HOLLOW_LANTERNS.some((l) => Math.hypot(x - l.at[0], z - l.at[1]) < 1.2)) continue
          if (TALL.has(kind) && distToLine(HOLLOW_PATH, x, z).d < 1.2) continue
        }
        if (disc.id === 'hidden-blue') {
          const dc = Math.hypot(x - disc.center[0], z - disc.center[1])
          if (TALL.has(kind) && dc < 2.2) continue
          if (Math.hypot(x - LAGOON_JETTY.at[0], z - LAGOON_JETTY.at[1]) < 1.6) continue
          if (TALL.has(kind) && dc > 11 && dc < 13.4) {
            const ang = Math.atan2(z - disc.center[1], x - disc.center[0])
            const home = Math.atan2(28 - disc.center[1], 36 - disc.center[0])
            if (Math.abs(ang - home) < 0.55) continue
          }
        }
        if (disc.id === 'crystal-creek') {
          const cd = distToLine(CREEK_LINE, x, z).d
          if (kind === 'reed') {
            if (cd < 1.5 || cd > 4.5) continue
          } else if (cd < 2.2) continue
        }
        add(kind, x, z, baseScale * (0.85 + rng() * 0.4))
        if (TALL.has(kind)) block(x, z, 0.55 * baseScale)
        placed++
      }
    }
  }
  plantDisc('whispering-meadow', [
    ['roundFresh', 6], ['roundMint', 4], ['shadeTree', 2], ['bush', 10], ['bushRose', 6],
    ['daisyWhite', 34], ['daisyPink', 24], ['daisyYellow', 16], ['tulipCoral', 14],
    ['grassMint', 60], ['grassMint', 45, 1.55], ['clover', 20], ['rockA', 6],
  ])
  plantDisc('mushroom-forest', [
    ['tallMint', 8, 1.15], ['roundOlive', 6], ['mushroomBig', 6, 1.35], ['mushroomPink', 6, 1.2], ['mushroomPeach', 7],
    ['fern', 34], ['bushMint', 10], ['bush', 6], ['mossRock', 8], ['grassStar', 30], ['grassStar', 18, 1.5],
  ])
  plantDisc('crystal-creek', [
    ['roundFresh', 5], ['palm', 2], ['bush', 8], ['bushRose', 4], ['daisyWhite', 20], ['daisyPink', 10], ['grass', 36], ['grassMint', 20, 1.3],
    ['crystal', 7, 1.15], ['crystalPink', 5], ['reed', 22], ['rockB', 4],
  ])
  // Lily pads ride the creek surface.
  for (let i = 4; i < CREEK_LINE.length - 4; i += 7) {
    const [x, z] = CREEK_LINE[i]
    ;(spots.lily ??= []).push({ x: x + (rng() - 0.5) * 1.4, y: 2.52, z: z + (rng() - 0.5) * 1.4, ry: rng() * TAU, s: 0.9 + rng() * 0.4 })
  }
  plantDisc('hidden-blue', [
    ['palm', 7], ['roundMint', 4], ['bushBerry', 6],
    ['duneGrass', 34], ['grassMint', 12, 0.8], ['shellPink', 7], ['shellCream', 6], ['starfish', 5], ['rockC', 3],
  ])
  plantDisc('ancient-hollow', [
    ['tallMint', 7, 1.65], ['shadeTree', 2, 1.5], ['roundOlive', 3, 1.3], ['mushroomPeach', 7],
    ['fern', 28], ['bushMint', 6], ['mossRock', 9], ['grassStar', 30], ['grassStar', 16, 1.5], ['rockB', 4],
  ])
  // Cloud steps up to the hollow, like the grove stair.
  const hollowSteps = GATEWAYS.find((g) => g.id === 'hollow-steps')!
  for (let i = 3; i < hollowSteps.points.length; i += 3) {
    const t = i / (hollowSteps.points.length - 1)
    const [x, z] = hollowSteps.points[i]
    add('cloudStep', x, z, 1.3, { y: gatewayY(hollowSteps, t) - 0.05 })
  }

  // Whispering Meadow landmarks Mochi walks round.
  block(MEADOW_WINDMILL[0], MEADOW_WINDMILL[1], 2.1)
  block(MEADOW_HERO_TREE[0], MEADOW_HERO_TREE[1], 1.0)
  block(FOREST_ELDEST[0], FOREST_ELDEST[1], 2.0)
  block(CREEK_SINGING[0], CREEK_SINGING[1], 1.7)
  block(LAGOON_JETTY.at[0], LAGOON_JETTY.at[1], 0.9)
  block(HOLLOW_TREE[0], HOLLOW_TREE[1], 1.8)
  for (const l of HOLLOW_LANTERNS) block(l.at[0], l.at[1], 0.5)
  block(CREEK_JETTY.at[0], CREEK_JETTY.at[1], 0.9)
  const logDir: XZ = [Math.cos(FOREST_LOG.ry), -Math.sin(FOREST_LOG.ry)]
  solids.push({
    a: [FOREST_LOG.at[0] - logDir[0] * 1.7, FOREST_LOG.at[1] - logDir[1] * 1.7],
    b: [FOREST_LOG.at[0] + logDir[0] * 1.7, FOREST_LOG.at[1] + logDir[1] * 1.7],
    r: 0.6,
  })

  // --- lanterns along the main path, alternating sides ------------------------------------------------------
  const lamps: Spot[] = []
  for (const [i, side] of [[34, 1], [62, -1], [104, 1], [148, -1], [188, 1], [222, -1], [298, -1], [330, -1], [356, 1]] as const) {
    const p = MAIN_PATH.points[i]
    const q = MAIN_PATH.points[i + 1]
    if (!q) continue
    const yaw = atan2(q[0] - p[0], q[1] - p[1])
    const [x, z] = [p[0] + cos(yaw) * side * 1.95, p[1] - sin(yaw) * side * 1.95]
    if (pondDist(x, z) < 0.6 || inland(x, z) < 1.5 || pathEdge(x, z) < 0.3) continue
    lamps.push({ x, y: terrain(x, z) - 0.02, z, ry: yaw + (side > 0 ? Math.PI : 0), s: 1 })
    block(x, z, 0.16)
  }

  // --- buildings and fences Mochi walks round -----------------------------------------------------------------
  solids.push({ a: [COTTAGE[0], COTTAGE[1] - 0.6], b: [COTTAGE[0], COTTAGE[1] + 0.1], r: 2.95 })
  for (const s of [-1, 1]) solids.push({ a: [s * 2.5, COTTAGE[1] - 2.2], b: [s * 2.5, COTTAGE[1] + 2.2], r: 0.75 })
  block(...LIGHTHOUSE, 2.05)
  block(STARS.x + 1.2, STARS.z - 1.6, 0.6)
  return { spots, solids, shade, lamps }
}

// ---------------------------------------------------------------------------
// Fence lines (shared by the models and the collisions)
// ---------------------------------------------------------------------------
export const YARD_FENCE: XZ[][] = [
  [[-1.5, 1.7], [-4.2, 1.7], [-6, 0.4], [-6.7, -3], [-6.5, -7], [-4.4, -9.8], [0, -10.6], [4.4, -9.8], [6.5, -7], [6.7, -3], [6, 0.4], [4.2, 1.7], [1.5, 1.7]],
]
export const FIELD_FENCE: XZ[][] = [
  [[7.3, -27.8], [0.4, -27.8], [0, -31.6], [0.3, -35.6], [8.7, -36.2], [16.9, -35.6], [17.4, -31.6], [17, -27.8], [10.1, -27.8]],
]
export const PROPS: { kind: string; at: XZ; ry: number; s?: number; r?: number; lift?: number }[] = [
  { kind: 'bench', at: [6.4, 25], ry: 0.35, r: 0.8 },
  { kind: 'bench', at: [-4.7, 0.2], ry: 0.35, r: 0.7, s: 0.9 },
  { kind: 'bench', at: [33.6, -2.4], ry: 3.5, r: 0.8 },
  { kind: 'birdhouse', at: [-6.4, 26.4], ry: 0.7, r: 0.2 },
  { kind: 'birdhouse', at: [5.1, -1.2], ry: 0.3, r: 0.2, s: 0.95 },
  { kind: 'birdhouse', at: [-26.8, 13], ry: 1.4, r: 0.2, s: 1.1 },
  { kind: 'mailbox', at: [2.5, 3], ry: 0.35, r: 0.4 },
  { kind: 'pot', at: [-1.42, -1.75], ry: 0, r: 0.4 },
  { kind: 'potBlue', at: [1.42, -1.75], ry: 1, r: 0.4 },
  { kind: 'pot', at: [3.4, 30], ry: 2, r: 0.4, s: 0.9 },
  { kind: 'potBlue', at: [2.6, 30.7], ry: 0.4, r: 0.35, s: 0.7 },
  { kind: 'crate', at: [15.9, -27.2], ry: 0.3, r: 0.55, s: 0.9 },
  { kind: 'crate', at: [-10.8, 9.8], ry: 0.9, r: 0.5, s: 0.8 },
  { kind: 'wateringCan', at: [8.7, -31.4], ry: 0.7, r: 0.4 },
  { kind: 'wateringCan', at: [4.3, -0.4], ry: 2.4, r: 0.35, s: 0.75 },
  { kind: 'wheelbarrow', at: [8.7, -34.9], ry: -0.3, r: 0.9 },
  { kind: 'picnic', at: [12.6, 11.4], ry: 0.5, r: 1.75 },
  { kind: 'stump', at: [15.6, 12.2], ry: 0, r: 0.45 },
  { kind: 'stump', at: [10.6, 13.8], ry: 1, r: 0.4, s: 0.85 },
  { kind: 'birdhouse', at: [16.8, 9.2], ry: -0.5, r: 0.2 },
  { kind: 'parasol', at: [34, 28.2], ry: 0.4, r: 0.15 },
  { kind: 'bench', at: [-85, 13], ry: -1.2, r: 0.8 },
  { kind: 'stump', at: [-89, 7.5], ry: 0.7, r: 0.45 },
  { kind: 'picnic', at: [-99, -38], ry: 0.4, r: 1.1 },
  { kind: 'bench', at: [-93.5, -40.2], ry: 2.6, r: 0.8 },
  { kind: 'pot', at: [-95, -42.4], ry: 0.5, r: 0.25 },
  { kind: 'stump', at: [-91, -47], ry: 1.9, r: 0.45, s: 1.2 },
  { kind: 'bench', at: [97, -17], ry: 2.8, r: 0.8 },
  { kind: 'crate', at: [87.6, -29.2], ry: 0.8, r: 0.5 },
  { kind: 'pot', at: [95.8, -19.2], ry: 0.5, r: 0.25 },
  { kind: 'parasol', at: [91.2, -27.8], ry: 0.4, r: 0.15 },
  { kind: 'parasol', at: [84, 60], ry: 0.4, r: 0.15 },
  { kind: 'bench', at: [73.5, 53.5], ry: 2.2, r: 0.8 },
  { kind: 'bench', at: [-70, -84], ry: -2.4, r: 0.8 },
  { kind: 'pot', at: [-75, -92], ry: 0.5, r: 0.25 },
  { kind: 'potBlue', at: [-74.5, -90.5], ry: 0.9, r: 0.25 },
  { kind: 'picnic', at: [-84.5, 1.6], ry: 2.4, r: 1.1 },
  { kind: 'pot', at: [-91.2, 14.3], ry: 0.5, r: 0.25 },
]
export const SIGNS: { text: string; at: XZ; ry: number; w: number; h: number; y: number }[] = [
  { text: 'Welcome!', at: [-3.3, 30.6], ry: 0.42, w: 2.5, h: 0.95, y: 1.5 },
  { text: 'Mushroom Grove', at: [-24.4, -18.2], ry: 0.5, w: 1.75, h: 0.52, y: 1.15 },
  { text: 'Strawberries', at: [6.4, -27.2], ry: 0.15, w: 1.6, h: 0.52, y: 1.15 },
  { text: 'Flower Meadow', at: [-15.6, 9.9], ry: 0.9, w: 1.75, h: 0.52, y: 1.15 },
  { text: 'Pond', at: [24.4, -17], ry: -2.6, w: 1.1, h: 0.52, y: 1.15 },
  { text: 'Beach', at: [21.7, 13.4], ry: -2.6, w: 1.1, h: 0.52, y: 1.15 },
  { text: 'Lighthouse', at: [34, 22.9], ry: -1.1, w: 1.45, h: 0.52, y: 1.15 },
  { text: '***', at: [-30.9, -31.9], ry: 0.9, w: 1.2, h: 0.52, y: 1.15 },
  { text: 'Whispering Meadow', at: [-39.5, 1.6], ry: -1.35, w: 2.1, h: 0.52, y: 1.15 },
  { text: 'Mushroom Forest', at: [-86.5, -2.5], ry: 0.35, w: 1.9, h: 0.52, y: 1.15 },
  { text: 'Crystal Creek', at: [38.5, -13], ry: 1.35, w: 1.7, h: 0.52, y: 1.15 },
  { text: 'Hidden Blue', at: [34.5, 26.5], ry: 0.9, w: 1.5, h: 0.52, y: 1.15 },
  { text: 'Ancient Hollow', at: [-103.5, -48], ry: 2.2, w: 1.8, h: 0.52, y: 1.15 },
]

/** Fences, furniture and signs as obstacles. */
export function furnitureSolids(): Solid[] {
  const out: Solid[] = []
  for (const line of [...YARD_FENCE, ...FIELD_FENCE]) for (let i = 0; i < line.length - 1; i++) out.push({ a: line[i], b: line[i + 1], r: 0.12 })
  for (const p of PROPS) if (p.r) out.push({ a: p.at, b: p.at, r: p.r })
  for (const s of [...SIGNS, ...STAR_SIGNS]) {
    const half = s.w > 1.8 ? s.w * 0.34 : 0
    out.push({ a: [s.at[0] - cos(s.ry) * half, s.at[1] + sin(s.ry) * half], b: [s.at[0] + cos(s.ry) * half, s.at[1] - sin(s.ry) * half], r: 0.14 })
  }
  return out
}

/** Slide out of anything solid. */
export function pushOut(solids: Solid[], x: number, z: number, body = 0.4): XZ {
  for (let pass = 0; pass < 2; pass++)
    for (const { a, b, r } of solids) {
      const reach = r + body
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]]
      const t = Math.min(Math.max(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0), 1)
      const [nx, nz] = [x - a[0] - dx * t, z - a[1] - dz * t]
      const d = hypot(nx, nz)
      if (d < reach && d > 1e-5) {
        x += (nx / d) * (reach - d)
        z += (nz / d) * (reach - d)
      }
    }
  return [x, z]
}
