import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import * as B from './builds'
import * as F from './flora'
import { freshWater, islandEdge, islandTop, seabedShelf } from './ground'
import { Kit, ball, box } from './kit'
import { BIOMES, COTTAGE, GATEWAYS, LIGHTHOUSE, MEADOW_HERO_TREE, MEADOW_RIBBON_SPOTS, CREEK_JETTY, CREEK_SINGING, FOREST_ELDEST, LAGOON_JETTY, FOREST_ELDEST_YAW, FOREST_LOG, MEADOW_WINDMILL, MEADOW_WINDMILL_YAW, HOLLOW_LANTERNS, HOLLOW_SWING, HOLLOW_TREE, STARS, ZONES, terrain, type ZoneId } from './layout'
import { BEDS, paintIsland } from './paint'
import { FIELD_FENCE, PROPS, SIGNS, YARD_FENCE, furnitureSolids, plantIsland } from './scatter'
import { STAR_SIGNS } from './starSpots'
import { STAR_BY_ID } from '../game/stars'
import { detectInitialLevel, deviceSignals, readSafeMode } from '../quality/manager'

const initialDensity = () => {
  if (readSafeMode(globalThis as unknown as Parameters<typeof readSafeMode>[0])) return 0.42
  const level = detectInitialLevel(deviceSignals())
  return level === 'low' ? 0.42 : level === 'medium' ? 0.7 : 1
}

export const COTTAGE_Y = terrain(...COTTAGE)
export const LIGHTHOUSE_Y = terrain(...LIGHTHOUSE)
export const LIGHTHOUSE_TURN = 0.85

/** Species -> model. Everything here is instanced. */
const SPECIES: Record<string, { make: () => THREE.BufferGeometry; foliage?: boolean; shadow?: boolean; chunks?: number }> = {
  shadeTree: { make: F.shadeTree, shadow: true, chunks: 6 },
  roundFresh: { make: () => F.roundTree('fresh'), shadow: true, chunks: 6 },
  roundOlive: { make: () => F.roundTree('olive'), shadow: true, chunks: 6 },
  roundMint: { make: () => F.roundTree('mint'), shadow: true, chunks: 6 },
  tallMint: { make: () => F.tallTree('mint'), shadow: true, chunks: 6 },
  blossom: { make: () => F.roundTree('blossom'), shadow: true, chunks: 6 },
  palm: { make: F.palm, foliage: true, shadow: true, chunks: 6 },
  bush: { make: () => F.bush('fresh'), shadow: true, chunks: 6 },
  bushMint: { make: () => F.bush('mint'), shadow: true, chunks: 6 },
  bushRose: { make: () => F.bush('olive', '#F7A3AE'), shadow: true, chunks: 6 },
  bushBerry: { make: () => F.bush('fresh', '#FFF1D2'), shadow: true, chunks: 6 },
  fern: { make: F.fern, foliage: true, chunks: 6 },
  reed: { make: F.reed, foliage: true, chunks: 6 },
  mushroomBig: { make: () => F.mushroom(3, 2.45, 'coral'), shadow: true, chunks: 6 },
  mushroomPink: { make: () => F.mushroom(2.7, 1.8, 'pink', 1), shadow: true, chunks: 6 },
  mushroomPeach: { make: () => F.mushroom(2.1, 1.75, 'peach', 2), shadow: true, chunks: 6 },
  capCoral: { make: () => F.mushroom(3, 2.45, 'coral', 0, 0), shadow: true, chunks: 6 },
  capPink: { make: () => F.mushroom(2.7, 1.8, 'pink', 1, 0), shadow: true, chunks: 6 },
  capPeach: { make: () => F.mushroom(2.1, 1.75, 'peach', 2, 0), shadow: true, chunks: 6 },
  berryPlant: { make: F.berryPlant, foliage: true, shadow: true, chunks: 6 },
  strawberry: { make: F.strawberry, foliage: true, shadow: true, chunks: 6 },
  rockA: { make: () => F.rock(1), shadow: true, chunks: 6 },
  rockB: { make: () => F.rock(4.2), shadow: true, chunks: 6 },
  rockC: { make: () => F.rock(7.7), shadow: true, chunks: 6 },
  mossRock: { make: () => F.rock(2.6, true), shadow: true, chunks: 6 },
  lily: { make: () => F.lilyPad(), foliage: true, chunks: 6 },
  lilyBloom: { make: () => F.lilyPad(true), foliage: true, chunks: 6 },
  shellPink: { make: () => F.shell() },
  shellCream: { make: () => F.shell(['#EBD3BE', '#FFF6E8']) },
  starfish: { make: F.starfish },
  daisyWhite: { make: () => F.daisy(['#FFF3E4', '#FFFDF7'], '#FFD063', 0.9, 9), foliage: true, chunks: 5 },
  daisyYellow: { make: () => F.daisy(['#FFCF63', '#FFE08A'], '#F0A25A', 0.8, 8), foliage: true, chunks: 5 },
  daisyPink: { make: () => F.daisy(['#F48FA2', '#FBB9C2'], '#FFE39A', 1.0, 7, 1.15), foliage: true, chunks: 5 },
  daisyLilac: { make: () => F.daisy(['#B79AE6', '#D9C6F6'], '#FFE39A', 0.95, 7, 1.1), foliage: true, chunks: 5 },
  tulipCoral: { make: () => F.tulip(['#F0817A', '#FBB0A2']), foliage: true, chunks: 5 },
  spireLilac: { make: () => F.spire(['#AF93E0', '#D8C5F5']), foliage: true, chunks: 5 },
  clover: { make: F.clover, foliage: true, chunks: 6 },
  grass: { make: () => F.grassTuft(), foliage: true, chunks: 7 },
  grassMint: { make: () => F.grassTuft(['#7FC29A', '#B8E3B4']), foliage: true },
  grassStar: { make: () => F.grassTuft(['#A5DDA9', '#DFF3C4']), foliage: true },
  duneGrass: { make: () => F.grassTuft(['#A9BC6E', '#E3DFA0']), foliage: true },
  cloudStep: { make: B.cloudStep },
  crystal: { make: F.crystal, shadow: true, chunks: 4 },
  crystalPink: { make: () => F.crystal(['#E8A8C8', '#FFE3F1']), shadow: true, chunks: 4 },
}

/** One of everything that only stands in one place, merged into a few meshes. */
function furnish() {
  // One mesh per place, so whatever is behind the camera is skipped.
  const lots = new Map<ZoneId, Kit>(ZONES.map((z) => [z.id, new Kit()]))
  const lot = (x: number, z: number) => lots.get(ZONES.reduce((a, b) => (Math.hypot(x - a.at[0], z - a.at[1]) < Math.hypot(x - b.at[0], z - b.at[1]) ? a : b)).id)!
  const glow = new Kit()
  const place = (b: B.Built, at: readonly [number, number, number], ry = 0, home = lot(at[0], at[2])) => {
    home.put(b.solid, { at, rot: [0, ry, 0] })
    if (b.glow) glow.put(b.glow, { at, rot: [0, ry, 0] })
  }
  place(B.cottage(), [COTTAGE[0], COTTAGE_Y, COTTAGE[1]])
  place(B.lighthouse(), [LIGHTHOUSE[0], LIGHTHOUSE_Y - 0.1, LIGHTHOUSE[1]], LIGHTHOUSE_TURN)
  lots.get('pond')!.put(B.bridge())
  place(B.dock(), [0, 0, 0], 0, lots.get('beach'))
  place(B.starryIsland(), [0, 0, 0], 0, lots.get('stars'))

  // Phase 4 biome discs and their causeways (hollow-steps are cloud steps
  // scattered in plantIsland, like the grove stair).
  for (const disc of BIOMES) place(B.biomeDisc(disc), [0, 0, 0], 0, lots.get(disc.id))
  const GATEWAY_HOME: Record<string, ZoneId> = {
    'meadow-causeway': 'whispering-meadow',
    'forest-causeway': 'mushroom-forest',
    'creek-causeway': 'crystal-creek',
    'hidden-causeway': 'hidden-blue',
  }
  for (const g of GATEWAYS) if (g.id !== 'hollow-steps') place(B.causewayStones(g), [0, 0, 0], 0, lots.get(GATEWAY_HOME[g.id]!))

  // Mushroom Forest signature pieces (Phase 4): the Eldest Cap fairy
  // house, the stone path to its door, and the mossy fallen log. The glow
  // grove is exported from grow() because its caps use the unlit material.
  place(B.eldestCap(), [FOREST_ELDEST[0], terrain(...FOREST_ELDEST) - 0.05, FOREST_ELDEST[1]], FOREST_ELDEST_YAW, lots.get('mushroom-forest'))
  place(B.forestPath(), [0, 0, 0], 0, lots.get('mushroom-forest'))
  place(B.fallenLog(), [FOREST_LOG.at[0], terrain(...FOREST_LOG.at) - 0.03, FOREST_LOG.at[1]], FOREST_LOG.ry, lots.get('mushroom-forest'))

  // Crystal Creek signature pieces (Phase 4): stepping-stone crossing,
  // bank jetty, and the singing-crystal cluster on its stone plinth.
  place(B.creekCrossing(), [0, 0, 0], 0, lots.get('crystal-creek'))
  place(B.creekJetty(), [CREEK_JETTY.at[0], terrain(...CREEK_JETTY.at) - 0.55, CREEK_JETTY.at[1]], CREEK_JETTY.ry, lots.get('crystal-creek'))
  const creekLot = lots.get('crystal-creek')!
  creekLot.put(B.crystalPlinth().solid, { at: [CREEK_SINGING[0], terrain(...CREEK_SINGING) - 0.03, CREEK_SINGING[1]] })
  const singY = terrain(...CREEK_SINGING)
  creekLot.put(F.crystal(), { at: [CREEK_SINGING[0], singY + 0.3, CREEK_SINGING[1]], rot: [0.05, 0.4, 0.04], scale: 2.6 })
  creekLot.put(F.crystal(['#E8A8C8', '#FFE3F1']), { at: [CREEK_SINGING[0] + 1.9, terrain(CREEK_SINGING[0] + 1.9, CREEK_SINGING[1] - 0.8) + 0.2, CREEK_SINGING[1] - 0.8], rot: [-0.06, 2.1, 0.1], scale: 1.9 })
  creekLot.put(F.crystal(), { at: [CREEK_SINGING[0] - 1.7, terrain(CREEK_SINGING[0] - 1.7, CREEK_SINGING[1] - 1.3) + 0.18, CREEK_SINGING[1] - 1.3], rot: [0.1, 1.2, -0.08], scale: 1.35 })
  creekLot.put(F.crystal(['#E8A8C8', '#FFE3F1']), { at: [CREEK_SINGING[0] + 1.1, terrain(CREEK_SINGING[0] + 1.1, CREEK_SINGING[1] + 1.4) + 0.15, CREEK_SINGING[1] + 1.4], rot: [0, 2.9, 0.12], scale: 1.1 })

  // Hidden Blue signature pieces (Phase 4): islet cairn with its crystal,
  // lip boardwalk, and the moat jetty (still no crossing until swimming).
  const hiddenLot = lots.get('hidden-blue')!
  const hiddenDisc = BIOMES.find((b) => b.id === 'hidden-blue')!
  const isletY = terrain(...hiddenDisc.center)
  hiddenLot.put(B.lagoonCairn().solid, { at: [hiddenDisc.center[0], isletY - 0.03, hiddenDisc.center[1]] })
  hiddenLot.put(F.crystal(), { at: [hiddenDisc.center[0], isletY + 1.28, hiddenDisc.center[1]], rot: [0.12, 0.7, 0.08], scale: 0.55 })
  place(B.lagoonBoardwalk(), [0, 0, 0], 0, hiddenLot)
  place(B.lagoonJetty(), [LAGOON_JETTY.at[0], terrain(...LAGOON_JETTY.at) - 0.35, LAGOON_JETTY.at[1]], LAGOON_JETTY.ry, hiddenLot)

  // Ancient Hollow signature pieces (Phase 4): the First Tree with its
  // stone circle, lantern-lit path, and the rope swing (animated).
  const hollowLot = lots.get('ancient-hollow')!
  hollowLot.put(F.shadeTree(), {
    at: [HOLLOW_TREE[0], terrain(...HOLLOW_TREE) - 0.05, HOLLOW_TREE[1]],
    rot: [0.03, 2.2, 0.06],
    scale: 2.6,
  })
  hollowLot.put(B.stoneCircle().solid, { at: [HOLLOW_TREE[0], terrain(...HOLLOW_TREE) - 0.02, HOLLOW_TREE[1]] })
  place(B.hollowPath(), [0, 0, 0], 0, hollowLot)
  for (const l of HOLLOW_LANTERNS)
    place(B.stoneLantern(), [l.at[0], terrain(...l.at) - 0.03, l.at[1]], l.ry, hollowLot)

  // Whispering Meadow signature pieces (Phase 4): windmill, hero tree,
  // ribbon poles and the stone path into the whispering lot. The rotor is
  // exported separately (bottom of grow) because it spins.
  const WINDMILL_BASE = [MEADOW_WINDMILL[0], terrain(...MEADOW_WINDMILL) - 0.05, MEADOW_WINDMILL[1]] as const
  place(B.windmill(), WINDMILL_BASE, MEADOW_WINDMILL_YAW, lots.get('whispering-meadow'))
  place(B.meadowPath(), [0, 0, 0], 0, lots.get('whispering-meadow'))
  MEADOW_RIBBON_SPOTS.forEach((spot, i) =>
    place(B.ribbonPole(i), [spot.at[0], terrain(...spot.at) - 0.03, spot.at[1]], spot.ry, lots.get('whispering-meadow')),
  )
  lots.get('whispering-meadow')!.put(F.shadeTree(), {
    at: [MEADOW_HERO_TREE[0], terrain(...MEADOW_HERO_TREE) - 0.05, MEADOW_HERO_TREE[1]],
    rot: [0.05, 0.8, 0.13],
    scale: 1.9,
  })

  const models: Record<string, () => THREE.BufferGeometry> = {
    bench: B.bench, birdhouse: B.birdhouse, mailbox: B.mailbox, crate: B.crate, wateringCan: B.wateringCan, wheelbarrow: B.wheelbarrow, parasol: B.parasol, picnic: B.picnic, stump: B.stump,
    pot: () => B.pot(), potBlue: () => B.pot(['#8EC4DD', '#B9E0EE'], '#FFD977'),
  }
  for (const p of PROPS) lot(...p.at).put(models[p.kind](), { at: [p.at[0], terrain(...p.at) - 0.02 + (p.lift ?? 0), p.at[1]], rot: [0, p.ry, 0], scale: p.s ?? 1 })
  for (const s of SIGNS) lot(...s.at).put(B.signpost(s.w, s.h, s.y), { at: [s.at[0], terrain(...s.at), s.at[1]], rot: [0, s.ry, 0] })
  for (const s of STAR_SIGNS) lot(...s.at).put(B.signpost(s.w, s.h, s.y), { at: [s.at[0], terrain(...s.at), s.at[1]], rot: [0, s.ry, 0] })
  for (const line of YARD_FENCE) lots.get('cottage')!.put(B.fence(line, { picket: true, height: 0.78 }))
  for (const line of FIELD_FENCE) lots.get('strawberry')!.put(B.fence(line, { tone: ['#D3A274', '#EBC497'], height: 0.95 }))

  // strawberry beds: timber edge round a soft mound of soil
  const solid = lots.get('strawberry')!
  for (const b of BEDS) {
    const y = terrain(...b.at)
    for (const s of [-1, 1]) {
      solid.add(box(b.w + 0.24, 0.42, 0.2, 0.09), ['#C6915F', '#DDAE7E'], { at: [b.at[0], y + 0.16, b.at[1] + (s * b.d) / 2] })
      solid.add(box(0.2, 0.42, b.d, 0.09), ['#C6915F', '#DDAE7E'], { at: [b.at[0] + (s * b.w) / 2, y + 0.16, b.at[1]] })
    }
    solid.add(box(b.w - 0.1, 0.6, b.d - 0.1, 0.26), ['#9C6E4C', '#B9875F'], { at: [b.at[0], y + 0.13, b.at[1]] })
    for (let i = 0; i < 9; i++) solid.add(ball(0.24, 1, 0.1, i), ['#A67551', '#C08E65'], { at: [b.at[0] + (i / 8 - 0.5) * (b.w - 1), y + 0.36, b.at[1] + (i % 2 ? 0.55 : -0.6)], scale: [1.5, 0.45, 1] })
  }
  // stepping stones from the path to the door
  for (const [i, [x, z]] of ([[0.6, 4.35], [-0.1, 3.5], [-0.62, 2.6], [-0.5, 1.65], [0.05, 0.85], [0.28, 0], [0.05, -0.75]] as const).entries())
    lots.get('cottage')!.add(ball(0.46, 2, 0.06, i * 2), ['#D6C6B2', '#F0E4D2'], { at: [x, terrain(x, z) + 0.01, z], scale: [1.1, 0.2, 0.86], rot: [0, i * 1.3, 0] })
  return { solids: [...lots.entries()].filter(([, k]) => !k.empty).map(([zone, k]) => ({ zone, geometry: k.build() })), glow: glow.build() }
}

function signFaces() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 1024
  const g = canvas.getContext('2d')!
  const allSigns = [
    ...SIGNS,
    ...STAR_SIGNS.map((s) => ({ text: STAR_BY_ID[s.id].signHint, at: s.at, ry: s.ry, w: s.w, h: s.h, y: s.y })),
  ]
  const row = canvas.height / allSigns.length
  const parts: THREE.BufferGeometry[] = []
  allSigns.forEach((s, i) => {
    const mid = (i + 0.5) * row
    const width = Math.min(row * 0.92 * (s.w / s.h), 1000)
    g.fillStyle = '#6B4431'
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    let px = 84
    g.font = `600 ${px}px Fredoka, sans-serif`
    while (g.measureText(s.text).width > width * 0.84 && px > 20) g.font = `600 ${(px -= 4)}px Fredoka, sans-serif`
    if (s.text === '***') {
      g.fillStyle = '#E9A93F'
      for (const o of [-1, 0, 1]) {
        g.beginPath()
        for (let k = 0; k < 10; k++) {
          const a = -Math.PI / 2 + (k * Math.PI) / 5
          const r = (k % 2 ? 0.17 : 0.33) * row * (o ? 0.8 : 1)
          g.lineTo(512 + o * width * 0.27 + Math.cos(a) * r, mid + Math.sin(a) * r)
        }
        g.closePath()
        g.lineJoin = 'round'
        g.lineWidth = 8
        g.strokeStyle = '#E9A93F'
        g.stroke()
        g.fill()
      }
    } else g.fillText(s.text, 512, mid + 4)
    const face = new THREE.PlaneGeometry(s.w * 0.94, s.h * 0.92)
    const uv = face.attributes.uv
    for (let k = 0; k < 4; k++) uv.setXY(k, 0.5 + ((uv.getX(k) - 0.5) * width) / 1024, 1 - (i + 1 - uv.getY(k)) / allSigns.length)
    face.translate(0, s.y, 0.086).rotateY(s.ry).translate(s.at[0], terrain(...s.at), s.at[1])
    parts.push(face)
  })
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  texture.anisotropy = 8
  // All sign faces share one atlas texture, so they merge into a single
  // draw call (the per-sign parts are kept for potential per-sign culling).
  return { parts, texture, merged: mergeGeometries(parts)! }
}

const matrixOf = (() => {
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const p = new THREE.Vector3()
  const k = new THREE.Vector3()
  return (s: { x: number; y: number; z: number; ry: number; s: number; tilt?: number }) =>
    m.compose(p.set(s.x, s.y, s.z), q.setFromEuler(e.set(s.tilt ?? 0, s.ry, 0, 'YXZ')), k.setScalar(s.s))
})()

function grow(density = initialDensity()) {
  // Planting density follows the detected quality level (see src/quality);
  // the governor may lower rendering cost later, but the planted world is
  // grown once, so start from what the device signals support.
  const plan = plantIsland(density)
  const painted = paintIsland(density < 1 ? 1024 : 2048, plan.shade)

  const flocks: { kind: string; mesh: THREE.InstancedMesh }[] = []
  for (const [kind, spots] of Object.entries(plan.spots)) {
    const species = SPECIES[kind]
    if (!species) throw new Error(`No model for "${kind}"`)
    const geometry = species.make()
    // Split the widely spread kinds by compass sector so the camera can skip what it cannot see.
    const chunks = species.chunks ?? 1
    for (let c = 0; c < chunks; c++) {
      const mine = chunks === 1 ? spots : spots.filter((s) => Math.floor(((Math.atan2(s.z, s.x) / (Math.PI * 2) + 0.5) * chunks) % chunks) === c)
      if (!mine.length) continue
      const mesh = new THREE.InstancedMesh(geometry, undefined, mine.length)
      mine.forEach((s, i) => mesh.setMatrixAt(i, matrixOf(s)))
      mesh.castShadow = !!species.shadow
      mesh.receiveShadow = true
      mesh.userData.foliage = !!species.foliage
      mesh.name = kind
      flocks.push({ kind, mesh })
    }
  }
  const lamp = B.lantern()
  const lampMeshes = [lamp.solid, lamp.glow!].map((g, k) => {
    const mesh = new THREE.InstancedMesh(g, undefined, plan.lamps.length)
    plan.lamps.forEach((s, i) => mesh.setMatrixAt(i, matrixOf(s)))
    mesh.castShadow = k === 0
    return mesh
  })

  return {
    plan,
    painted,
    solids: [...plan.solids, ...furnitureSolids()],
    top: islandTop(),
    edge: islandEdge(),
    seabed: seabedShelf(),
    water: freshWater(),
    furniture: furnish(),
    signs: signFaces(),
    flocks,
    lampSolid: lampMeshes[0],
    lampGlow: lampMeshes[1],
    starCentre: new THREE.Vector3(STARS.x, STARS.y, STARS.z),
    creekWater: B.creekWater(),
    hiddenWater: B.hiddenLagoon(),
    windmillRotor: B.windmillRotor(),
    windmillHub: new THREE.Vector3(...B.WINDMILL_HUB)
      .applyEuler(new THREE.Euler(0, MEADOW_WINDMILL_YAW, 0))
      .add(new THREE.Vector3(MEADOW_WINDMILL[0], terrain(...MEADOW_WINDMILL) - 0.05, MEADOW_WINDMILL[1])),
    windmillYaw: MEADOW_WINDMILL_YAW,
    glowGrove: B.glowGrove(),
    hollowSwing: B.treeSwing(),
    swingPivot: new THREE.Vector3(HOLLOW_SWING[0], terrain(...HOLLOW_SWING) + 4.4, HOLLOW_SWING[1]),
    swingYaw: Math.atan2(HOLLOW_SWING[0] - HOLLOW_TREE[0], HOLLOW_SWING[1] - HOLLOW_TREE[1]),
  }
}

let cached: ReturnType<typeof grow> | null = null
/**
 * Grown once, kept while the page is open. If growing at full density runs
 * the device out of memory, retry once with the lightest planting before
 * giving up — a sparser island beats the error screen.
 */
export const getWorld = () => {
  if (cached) return cached
  try {
    cached = grow()
  } catch (error) {
    console.error('World grow failed at full density; retrying light:', error)
    cached = grow(0.42)
  }
  return cached
}
export type World = ReturnType<typeof grow>
