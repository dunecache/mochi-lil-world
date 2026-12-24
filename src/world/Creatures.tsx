import { useEffect, useMemo, useRef } from 'react'
import { useQualityStore } from '../quality/store'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import {
  CREATURE_DEFS,
  createCreatureSim,
  isAquaticCreature,
  isFishCreature,
  reactCreature,
  stepCreature,
  type CreatureDef,
  type CreatureKind,
  type CreatureSim,
} from '../game/creatures'
import { mochiAudio } from '../audio/mochi'
import { journalIdForCreature } from '../game/journal'
import { useJournalStore } from '../store/useJournalStore'
import { srgb } from '../lib/clay'
import { fx } from './fx'
import { Kit, ball, box } from './kit'
import { POND_LEVEL, STARS, footing, starsGround, terrain } from './layout'
import { islandClay } from './materials'
import { seeded } from './random'
import { live } from './useIslandStore'
import { waterAt } from './water'

const SIM_STEP = 1 / 30

function rabbitGeometry() {
  return new Kit()
    .add(ball(0.30, 2, 0.05), ['#CBB9A6', '#EFE3D2'], { at: [0, 0.30, 0], scale: [0.95, 0.85, 1.25] })
    .add(ball(0.20, 2), ['#EFE3D2', '#FFF6E8'], { at: [0, 0.52, 0.30] })
    .add(box(0.07, 0.34, 0.035, 0.03), '#EFE3D2', { at: [-0.09, 0.82, 0.26], rot: [-0.15, 0, 0.18] })
    .add(box(0.07, 0.30, 0.035, 0.03), '#EFE3D2', { at: [0.09, 0.80, 0.26], rot: [-0.3, 0, -0.12] })
    .add(ball(0.11, 1), '#FFFDF6', { at: [0, 0.36, -0.36] })
    .add(ball(0.09, 1), ['#EFE3D2', '#FFF6E8'], { at: [-0.16, 0.10, 0.28], scale: [0.7, 0.5, 1.3] })
    .add(ball(0.09, 1), ['#EFE3D2', '#FFF6E8'], { at: [0.16, 0.10, 0.28], scale: [0.7, 0.5, 1.3] })
    .build()
}

function birdGeometry() {
  return new Kit()
    .add(ball(0.20, 2), ['#8FB8D8', '#C4E2F2'], { at: [0, 0.22, 0], scale: [0.9, 0.85, 1.3] })
    .add(ball(0.13, 1), '#DFF2FB', { at: [0, 0.30, 0.20] })
    .add(box(0.05, 0.05, 0.16, 0.02), '#F2A65A', { at: [0, 0.29, 0.36] })
    .add(box(0.34, 0.04, 0.16, 0.02), ['#7FA8CC', '#A9CBE8'], { at: [0, 0.26, -0.05], rot: [0, 0, 0.0] })
    .add(box(0.20, 0.03, 0.16, 0.015), '#6E9CC4', { at: [0, 0.20, -0.30], rot: [0.35, 0, 0] })
    .build()
}

function duckGeometry() {
  return new Kit()
    .add(ball(0.26, 2, 0.04), ['#FFF6E0', '#FFFDF6'], { at: [0, 0.20, 0], scale: [1, 0.8, 1.3] })
    .add(ball(0.16, 2), '#FFFDF6', { at: [0, 0.42, 0.26] })
    .add(box(0.16, 0.05, 0.14, 0.02), '#F7B955', { at: [0, 0.40, 0.44] })
    .add(ball(0.09, 1), '#F5E7C8', { at: [0, 0.26, -0.32] })
    .build()
}

function frogGeometry() {
  return new Kit()
    .add(ball(0.20, 2, 0.04), ['#7FB069', '#A7C98B'], { at: [0, 0.14, 0], scale: [1.15, 0.7, 1] })
    .add(ball(0.12, 1), ['#E9F5D8', '#FFFBEF'], { at: [0, 0.10, 0.10], scale: [1, 0.7, 1] })
    .add(ball(0.055, 1), '#FFFDF6', { at: [-0.11, 0.27, 0.10] })
    .add(ball(0.055, 1), '#FFFDF6', { at: [0.11, 0.27, 0.10] })
    .add(ball(0.028, 0), '#2E2A26', { at: [-0.11, 0.28, 0.145] })
    .add(ball(0.028, 0), '#2E2A26', { at: [0.11, 0.28, 0.145] })
    .build()
}

function fishGeometry(bodyTone: [string, string], finColor: string, scale = 1) {
  return new Kit()
    .add(ball(0.16 * scale, 1), bodyTone, { at: [0, 0, 0], scale: [0.65, 0.88, 1.55] })
    .add(box(0.035 * scale, 0.17 * scale, 0.15 * scale, 0.015 * scale), finColor, { at: [0, 0, -0.27 * scale], rot: [0, 0, 0] })
    .add(box(0.03 * scale, 0.1 * scale, 0.16 * scale, 0.012 * scale), finColor, { at: [0, 0.14 * scale, -0.02 * scale], rot: [-0.25, 0, 0] })
    .add(box(0.16 * scale, 0.03 * scale, 0.09 * scale, 0.012 * scale), finColor, { at: [0, -0.04 * scale, 0.04 * scale], rot: [0, 0, 0] })
    .add(ball(0.024 * scale, 0), '#2E2A26', { at: [-0.072 * scale, 0.04 * scale, 0.16 * scale] })
    .add(ball(0.024 * scale, 0), '#2E2A26', { at: [0.072 * scale, 0.04 * scale, 0.16 * scale] })
    .build()
}

function seaTurtleGeometry() {
  return new Kit()
    // Domed emerald-olive carapace
    .add(ball(0.46, 1, 0.04), ['#4E8E72', '#7BBF96'], { at: [0, 0.06, 0], scale: [1.05, 0.56, 1.28] })
    // Pale cream underbelly
    .add(ball(0.4, 1), '#EFE2BF', { at: [0, -0.05, 0], scale: [0.95, 0.35, 1.15] })
    // Friendly head
    .add(ball(0.16, 1), ['#72B08A', '#9ED1AE'], { at: [0, 0.04, 0.62], scale: [0.9, 0.85, 1.15] })
    .add(ball(0.028, 0), '#2E2A26', { at: [-0.09, 0.08, 0.72] })
    .add(ball(0.028, 0), '#2E2A26', { at: [0.09, 0.08, 0.72] })
    // Front gliding flippers
    .add(box(0.56, 0.06, 0.22, 0.025), ['#63A37E', '#8FC9A3'], { at: [-0.52, -0.02, 0.24], rot: [0.05, -0.35, -0.1] })
    .add(box(0.56, 0.06, 0.22, 0.025), ['#63A37E', '#8FC9A3'], { at: [0.52, -0.02, 0.24], rot: [0.05, 0.35, 0.1] })
    // Hind flippers
    .add(box(0.28, 0.05, 0.16, 0.02), '#63A37E', { at: [-0.26, -0.04, -0.52], rot: [0, 0.45, 0] })
    .add(box(0.28, 0.05, 0.16, 0.02), '#63A37E', { at: [0.26, -0.04, -0.52], rot: [0, -0.45, 0] })
    .build()
}

function seahorseGeometry() {
  return new Kit()
    // Upright curved emerald-gold torso & belly
    .add(ball(0.14, 1), ['#6CC49B', '#B8EEAE'], { at: [0, 0.14, 0], scale: [0.68, 1.35, 0.85] })
    // Curled lower tail
    .add(ball(0.08, 0), ['#52A883', '#8ED9AF'], { at: [0, -0.08, -0.04], scale: [0.75, 1.1, 0.9] })
    // Head & cute snout
    .add(ball(0.11, 1), ['#8EE2AE', '#E5F8C5'], { at: [0, 0.34, 0.06], scale: [0.8, 0.9, 1.1] })
    .add(box(0.045, 0.045, 0.14, 0.015), '#F3DC96', { at: [0, 0.33, 0.18] })
    // Crown fin & dorsal flutter fin
    .add(box(0.03, 0.12, 0.1, 0.012), '#F5D67F', { at: [0, 0.16, -0.11] })
    .add(ball(0.02, 0), '#2E2A26', { at: [-0.07, 0.36, 0.09] })
    .add(ball(0.02, 0), '#2E2A26', { at: [0.07, 0.36, 0.09] })
    .build()
}

function mantaRayGeometry() {
  return new Kit()
    // Broad graceful sapphire-and-cream diamond wings
    .add(ball(0.62, 1), ['#356A9E', '#7AB4DE'], { at: [0, 0.04, 0], scale: [2.15, 0.22, 1.15] })
    .add(ball(0.42, 1), '#E4F4FA', { at: [0, -0.05, 0.04], scale: [1.55, 0.16, 0.9] })
    // Swept wingtips
    .add(box(0.95, 0.06, 0.42, 0.02), ['#2D5D8D', '#5D9AC9'], { at: [-0.95, 0.02, -0.08], rot: [0, 0.35, -0.06] })
    .add(box(0.95, 0.06, 0.42, 0.02), ['#2D5D8D', '#5D9AC9'], { at: [0.95, 0.02, -0.08], rot: [0, -0.35, 0.06] })
    // Slender trailing tail
    .add(box(0.05, 0.05, 1.15, 0.02), '#2C5987', { at: [0, 0, -1.05] })
    // Front cephalic lobes
    .add(box(0.1, 0.06, 0.26, 0.02), '#4D88BC', { at: [-0.22, 0, 0.65], rot: [0, 0.18, 0] })
    .add(box(0.1, 0.06, 0.26, 0.02), '#4D88BC', { at: [0.22, 0, 0.65], rot: [0, -0.18, 0] })
    .build()
}

function glowJellyGeometry() {
  return new Kit()
    // Translucent-look pastel lavender-aqua dome bell
    .add(ball(0.32, 1), ['#92F0EA', '#D4B8FF'], { at: [0, 0.16, 0], scale: [1.1, 0.85, 1.1] })
    .add(ball(0.2, 0), '#FFF0FF', { at: [0, 0.14, 0], scale: [0.9, 0.65, 0.9] })
    // Four trailing bioluminescent ribbons
    .add(box(0.045, 0.56, 0.045, 0.015), ['#7CE8FF', '#C4A8FF'], { at: [-0.1, -0.22, 0.06], rot: [0.08, 0, 0.08] })
    .add(box(0.045, 0.62, 0.045, 0.015), ['#8FF5E0', '#D8B8FF'], { at: [0.1, -0.25, -0.04], rot: [-0.06, 0, -0.08] })
    .add(box(0.04, 0.48, 0.04, 0.015), ['#A8E6FF', '#F2C8FF'], { at: [0.05, -0.19, 0.1], rot: [0.1, 0, -0.05] })
    .add(box(0.04, 0.5, 0.04, 0.015), ['#84F0F8', '#CCB8FF'], { at: [-0.06, -0.2, -0.1], rot: [-0.1, 0, 0.06] })
    .build()
}

function lanternFishGeometry() {
  return new Kit()
    // Velvet-indigo deep body + glowing warm golden brow lantern
    .add(ball(0.2, 1), ['#253E70', '#5A84C4'], { at: [0, 0, 0], scale: [0.72, 0.95, 1.48] })
    .add(box(0.04, 0.2, 0.18, 0.015), '#6FA4E0', { at: [0, 0, -0.32] })
    .add(box(0.035, 0.12, 0.18, 0.012), '#88BCEF', { at: [0, 0.18, -0.04], rot: [-0.2, 0, 0] })
    // Curved brow lure stalk & bright warm lantern orb
    .add(box(0.025, 0.16, 0.18, 0.01), '#7BA8DB', { at: [0, 0.19, 0.22], rot: [0.55, 0, 0] })
    .add(ball(0.075, 0), '#FFEFA8', { at: [0, 0.22, 0.36] })
    .add(ball(0.028, 0), '#FFF7D4', { at: [-0.09, 0.05, 0.19] })
    .add(ball(0.028, 0), '#FFF7D4', { at: [0.09, 0.05, 0.19] })
    .build()
}

function dolphinGeometry() {
  return new Kit()
    // Sleek sky-blue torso with soft cream belly
    .add(ball(0.32, 1), ['#68B7E8', '#A7DDF7'], { at: [0, 0.04, 0], scale: [0.85, 0.82, 2.25] })
    .add(ball(0.24, 1), '#F2FAFF', { at: [0, -0.09, 0.08], scale: [0.72, 0.5, 1.95] })
    // Cheerful tapered snout
    .add(ball(0.14, 1), ['#7CC6F0', '#CBEBFB'], { at: [0, -0.02, 0.72], scale: [0.7, 0.55, 1.45] })
    // Curved dorsal fin & side flippers
    .add(box(0.06, 0.28, 0.26, 0.02), '#59A6DA', { at: [0, 0.3, -0.04], rot: [-0.38, 0, 0] })
    .add(box(0.46, 0.06, 0.2, 0.02), '#5EAEE0', { at: [-0.36, -0.08, 0.18], rot: [0.08, -0.35, -0.22] })
    .add(box(0.46, 0.06, 0.2, 0.02), '#5EAEE0', { at: [0.36, -0.08, 0.18], rot: [0.08, 0.35, 0.22] })
    // Horizontal tail flukes
    .add(box(0.56, 0.06, 0.22, 0.02), '#5AA8DB', { at: [0, 0.02, -0.82], rot: [0.08, 0, 0] })
    .add(ball(0.032, 0), '#242A36', { at: [-0.14, 0.05, 0.52] })
    .add(ball(0.032, 0), '#242A36', { at: [0.14, 0.05, 0.52] })
    .build()
}

function octopusGeometry() {
  const k = new Kit()
    // Cute round pastel peach-coral mantle head & warm eyes
    .add(ball(0.32, 1), ['#F79C8E', '#FFD3BE'], { at: [0, 0.26, 0], scale: [0.95, 1.05, 0.95] })
    .add(ball(0.06, 0), '#FFFDF6', { at: [-0.14, 0.18, 0.24] })
    .add(ball(0.06, 0), '#FFFDF6', { at: [0.14, 0.18, 0.24] })
    .add(ball(0.032, 0), '#2E2A26', { at: [-0.14, 0.18, 0.29] })
    .add(ball(0.032, 0), '#2E2A26', { at: [0.14, 0.18, 0.29] })
  // Six cozy curling tentacles fanning around the base
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3
    k.add(box(0.11, 0.36, 0.11, 0.04), ['#EE8982', '#FFBFA8'], {
      at: [Math.cos(a) * 0.26, -0.06, Math.sin(a) * 0.26],
      rot: [Math.sin(a) * 0.55, 0, -Math.cos(a) * 0.55],
    })
  }
  return k.build()
}

function starlightWhaleGeometry() {
  return new Kit()
    // Serene storybook sapphire whale body with pale moonlit belly
    .add(ball(1.15, 2, 0.06), ['#3A78B8', '#78B9E8'], { at: [0, 0.12, 0], scale: [0.92, 0.85, 2.35] })
    .add(ball(0.95, 1), '#DFF3FF', { at: [0, -0.35, 0.15], scale: [0.84, 0.48, 2.05] })
    // Gentle wide pectoral fins
    .add(box(1.55, 0.16, 0.65, 0.05), ['#346CA8', '#68AEE0'], { at: [-1.25, -0.22, 0.48], rot: [0.08, -0.4, -0.18] })
    .add(box(1.55, 0.16, 0.65, 0.05), ['#346CA8', '#68AEE0'], { at: [1.25, -0.22, 0.48], rot: [0.08, 0.4, 0.18] })
    // Tapered tail peduncle & broad graceful flukes
    .add(ball(0.55, 1), ['#3974B2', '#6AAEE0'], { at: [0, 0.02, -2.35], scale: [0.75, 0.65, 1.5] })
    .add(box(2.15, 0.14, 0.72, 0.05), ['#356CA8', '#72B8EA'], { at: [0, 0.08, -3.25], rot: [0.06, 0, 0] })
    // Luminous starlight speckles crowning the whale's back
    .add(ball(0.14, 0), '#FFF7C8', { at: [-0.36, 0.96, 0.65] })
    .add(ball(0.12, 0), '#C8F7FF', { at: [0.42, 0.94, 0.18] })
    .add(ball(0.13, 0), '#FFF7C8', { at: [-0.28, 0.88, -0.55] })
    .add(ball(0.11, 0), '#D9E8FF', { at: [0.32, 0.82, -1.15] })
    .add(ball(0.11, 0), '#FFF7C8', { at: [0, 0.98, 1.25] })
    // Kind smiling dark eyes
    .add(ball(0.085, 0), '#1E2A3A', { at: [-0.88, -0.05, 1.55] })
    .add(ball(0.085, 0), '#1E2A3A', { at: [0.88, -0.05, 1.55] })
    .build()
}

function geometryForKind(kind: CreatureKind) {
  switch (kind) {
    case 'rabbit':
      return rabbitGeometry()
    case 'bird':
      return birdGeometry()
    case 'frog':
      return frogGeometry()
    case 'duck':
      return duckGeometry()
    case 'koi':
      return fishGeometry(['#F28B50', '#FFF1DC'], '#F7B46E', 1.1)
    case 'lagoon-fish':
      return fishGeometry(['#59C9CE', '#B8F3EC'], '#F7D070', 1.0)
    case 'creek-minnow':
      return fishGeometry(['#7CE0F4', '#E0FAFF'], '#A8ECFA', 0.78)
    case 'deepwater-fish':
      return fishGeometry(['#6E9CF0', '#C4D9FF'], '#B69EF7', 1.05)
    case 'sea-turtle':
      return seaTurtleGeometry()
    case 'reef-fish':
      return fishGeometry(['#F58B6E', '#FFE29C'], '#8CE8DC', 1.05)
    case 'seahorse':
      return seahorseGeometry()
    case 'manta-ray':
      return mantaRayGeometry()
    case 'glow-jelly':
      return glowJellyGeometry()
    case 'lantern-fish':
      return lanternFishGeometry()
    case 'dolphin':
      return dolphinGeometry()
    case 'octopus':
      return octopusGeometry()
    case 'starlight-whale':
      return starlightWhaleGeometry()
  }
}

const groundY = (def: CreatureDef, x: number, z: number, phase: number) => {
  if (isAquaticCreature(def.kind)) {
    const w = waterAt(x, z)
    const surf = w.inVolume ? w.surfaceY : 0
    const bed = w.floorY
    const bobAmp =
      def.kind === 'dolphin'
        ? 0.55
        : def.kind === 'starlight-whale'
          ? 0.45
          : def.kind === 'glow-jelly' || def.kind === 'octopus'
            ? 0.34
            : def.kind === 'manta-ray'
              ? 0.25
              : 0.14
    const bobFreq =
      def.kind === 'starlight-whale'
        ? 0.55
        : def.kind === 'dolphin'
          ? 2.1
          : def.kind === 'glow-jelly' || def.kind === 'octopus'
            ? 1.35
            : def.kind === 'sea-turtle' || def.kind === 'manta-ray'
              ? 0.95
              : 2.3
    const desired = surf - (def.depth ?? 0.65) + Math.sin(phase * bobFreq) * bobAmp
    const pad = def.kind === 'starlight-whale' ? 1.8 : def.kind === 'sea-turtle' || def.kind === 'manta-ray' || def.kind === 'dolphin' ? 0.65 : 0.35
    const minY = bed + pad
    const openTop = surf - (def.kind === 'starlight-whale' ? 2.2 : def.kind === 'dolphin' ? 0.35 : pad)
    const ceilTop = w.ceilingY !== undefined && Number.isFinite(w.ceilingY) ? w.ceilingY - (def.kind === 'starlight-whale' ? 1.8 : 0.85) : openTop
    const maxY = Math.min(openTop, ceilTop)
    return maxY > minY ? Math.max(minY, Math.min(maxY, desired)) : (minY + maxY) * 0.5
  }
  if (def.kind === 'duck') return POND_LEVEL + Math.sin(phase * 2.1) * 0.03
  if (def.kind === 'bird') {
    const base = Math.hypot(x - STARS.x, z - STARS.z) < 12 ? starsGround(x, z) : terrain(x, z)
    return base + 2.6 + Math.sin(phase * 1.7) * 0.35
  }
  return footing(x, z).y
}

/** One InstancedMesh per species; matrices recomputed with distance-compacted GPU instancing. */
export function Creatures() {
  // yields: false so swimming right beside fish, turtles, dolphins, and whales never dissolves them.
  const material = useMemo(() => islandClay({ yields: false }), [])
  const glowMaterial = useMemo(() => new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }), [])
  const species = useMemo(() => {
    const rng = seeded(77)
    const byKind = new Map<CreatureKind, CreatureDef[]>()
    for (const def of CREATURE_DEFS) byKind.set(def.kind, [...(byKind.get(def.kind) ?? []), def])
    const entries: {
      kind: CreatureKind
      defs: CreatureDef[]
      sims: CreatureSim[]
      colors: THREE.Color[] | null
      slotToDef: Int16Array
      mesh: THREE.InstancedMesh
      offset: number
    }[] = []
    for (const [kind, defs] of byKind) {
      const geo = geometryForKind(kind)
      const mat = kind === 'glow-jelly' ? glowMaterial : material
      const mesh = new THREE.InstancedMesh(geo, mat, defs.length)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.castShadow = kind === 'rabbit'
      const hasColorVar =
        kind === 'rabbit' ||
        kind === 'koi' ||
        kind === 'lagoon-fish' ||
        kind === 'reef-fish' ||
        kind === 'glow-jelly' ||
        kind === 'octopus' ||
        kind === 'dolphin'
      let colors: THREE.Color[] | null = null
      if (hasColorVar) {
        colors = []
        for (let i = 0; i < defs.length; i++) {
          let hex = '#FFFFFF'
          if (kind === 'rabbit') hex = rng.pick(['#FFFFFF', '#EFE3D2', '#D8C3AE', '#CBB9A6'])
          else if (kind === 'koi') hex = rng.pick(['#FFFFFF', '#FFE8D2', '#FFD6B8'])
          else if (kind === 'lagoon-fish') hex = rng.pick(['#FFFFFF', '#E6FBFF', '#FFF3D4'])
          else if (kind === 'reef-fish') hex = rng.pick(['#FFFFFF', '#FFE6C4', '#FFD6E6', '#D8FFF4'])
          else if (kind === 'glow-jelly') hex = rng.pick(['#FFFFFF', '#D8F8FF', '#F2DCFF'])
          else if (kind === 'octopus') hex = rng.pick(['#FFFFFF', '#FFE2EE', '#FFEAD4', '#E6DCFF'])
          else if (kind === 'dolphin') hex = rng.pick(['#FFFFFF', '#E8F7FF', '#F2FCFF'])
          const col = srgb(hex)
          colors.push(col)
          mesh.setColorAt(i, col)
        }
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      }
      const slotToDef = new Int16Array(defs.length)
      for (let i = 0; i < defs.length; i++) slotToDef[i] = i
      entries.push({
        kind,
        defs,
        sims: defs.map((d) => createCreatureSim(d, rng)),
        colors,
        slotToDef,
        mesh,
        offset: entries.reduce((n, e) => n + e.defs.length, 0),
      })
    }
    return entries
  }, [material, glowMaterial])
  const simAcc = useRef(new Float32Array(CREATURE_DEFS.length))
  const heartCd = useRef(new Float32Array(CREATURE_DEFS.length))
  const level = useQualityStore((s) => s.level)
  useEffect(() => {
    return () => {
      for (const entry of species) entry.mesh.geometry.dispose()
      material.dispose()
      glowMaterial.dispose()
    }
  }, [species, material, glowMaterial])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }), [])

  const poke = (entry: (typeof species)[number], slot: number) => {
    const defIdx = entry.slotToDef[slot] ?? slot
    const sim = entry.sims[defIdx]
    const def = entry.defs[defIdx]
    if (!sim || !def) return
    reactCreature(sim)
    useJournalStore.getState().discover(journalIdForCreature(def.kind))
    fx.emit({ kind: 'heart', x: sim.x, y: groundY(def, sim.x, sim.z, sim.phase) + 0.8, z: sim.z, count: 4, power: 0.75 })
    mochiAudio.play('chirp')
  }

  useFrame(({ camera }, rawDt) => {
    // Distance-compacted GPU instancing & zero-closure tight loops:
    // only creatures near the camera are simulated and submitted to the GPU.
    const dt = Math.min(rawDt, 0.5)
    const cx = camera.position.x
    const cz = camera.position.z
    const share = level === 'low' ? 0.78 : level === 'medium' ? 0.92 : 1
    const cullR = level === 'low' ? 76 : level === 'medium' ? 102 : 132

    for (let eIdx = 0; eIdx < species.length; eIdx++) {
      const entry = species[eIdx]
      const defs = entry.defs
      const sims = entry.sims
      const maxPop = Math.max(1, Math.ceil(defs.length * share))
      let visibleCount = 0

      for (let i = 0; i < maxPop; i++) {
        const def = defs[i]
        const sim = sims[i]
        const reach = cullR + def.range
        const dxC = def.home[0] - cx
        const dzC = def.home[1] - cz
        if (dxC * dxC + dzC * dzC > reach * reach) continue

        const gIdx = i + entry.offset
        const dxP = sim.x - live.x
        const dzP = sim.z - live.z
        const distSq = dxP * dxP + dzP * dzP
        const interval = distSq < 625 ? SIM_STEP : distSq < 3600 ? 0.1 : 0.25
        simAcc.current[gIdx] += dt
        while (simAcc.current[gIdx] >= interval) {
          simAcc.current[gIdx] -= interval
          stepCreature(sim, def, interval, Math.random, { playerX: live.x, playerZ: live.z })
        }

        const moving = sim.state === 'wander' || sim.state === 'react'
        let y = groundY(def, sim.x, sim.z, sim.phase)
        let pitch = 0
        let roll = 0
        let yaw = sim.heading
        let scaleY = 1
        // Storybook scale multiplier so underwater creatures read clearly from the follow camera.
        const baseScale =
          def.kind === 'seahorse'
            ? 1.85
            : def.kind === 'lantern-fish'
              ? 1.65
              : def.kind === 'glow-jelly'
                ? 1.55
                : isFishCreature(def.kind)
                  ? 1.6
                  : def.kind === 'sea-turtle'
                    ? 1.35
                    : def.kind === 'manta-ray'
                      ? 1.35
                      : def.kind === 'dolphin'
                        ? 1.32
                        : def.kind === 'octopus'
                          ? 1.35
                          : def.kind === 'starlight-whale'
                            ? 1.65
                            : 1
        if (def.kind === 'rabbit') {
          if (moving) y += Math.abs(Math.sin(sim.phase * 9)) * 0.16
          if (sim.state === 'eat') pitch = 0.45
          if (sim.state === 'sleep') {
            scaleY = 0.75
            pitch = 0.15
          }
        } else if (def.kind === 'bird') {
          y += sim.state === 'react' ? 0.5 : 0
          pitch = moving ? -0.12 : 0.08
        } else if (def.kind === 'duck') {
          const dabble = sim.state === 'eat' ? Math.sin(sim.phase * 4.5) * 0.5 + 0.5 : 0
          pitch = dabble > 0.25 ? 0.85 * dabble : Math.sin(sim.phase * 2.1) * 0.04
          y -= dabble * 0.1
        } else if (def.kind === 'frog') {
          if (moving) y += Math.abs(Math.sin(sim.phase * 7)) * 0.1
          if (sim.state === 'eat' || sim.state === 'react') pitch = -0.18
        } else if (isFishCreature(def.kind)) {
          const dart = sim.state === 'react' ? 14 : 7.5
          yaw += Math.sin(sim.phase * dart) * 0.14
          pitch = Math.cos(sim.phase * 2.3) * 0.09
          roll = Math.sin(sim.phase * dart) * 0.1
        } else if (def.kind === 'sea-turtle') {
          pitch = Math.cos(sim.phase * 1.1) * 0.1
          roll = Math.sin(sim.phase * 1.6) * 0.08
        } else if (def.kind === 'manta-ray') {
          pitch = Math.cos(sim.phase * 0.95) * 0.14
          roll = Math.sin(sim.phase * 1.1) * 0.18
          scaleY = 1 + Math.sin(sim.phase * 2.4) * 0.12
        } else if (def.kind === 'dolphin') {
          // Graceful porpoising dive-and-arc motion!
          pitch = -Math.cos(sim.phase * 2.1) * 0.28
          roll = Math.sin(sim.phase * 1.7) * 0.16
        } else if (def.kind === 'octopus') {
          scaleY = 0.88 + Math.sin(sim.phase * 2.4) * 0.16
          roll = Math.sin(sim.phase * 1.2) * 0.12
        } else if (def.kind === 'starlight-whale') {
          pitch = Math.cos(sim.phase * 0.55) * 0.08
          roll = Math.sin(sim.phase * 0.48) * 0.06
        } else if (def.kind === 'glow-jelly') {
          scaleY = 0.86 + Math.sin(sim.phase * 2.2) * 0.2
          roll = Math.sin(sim.phase * 0.9) * 0.09
        } else if (def.kind === 'seahorse') {
          pitch = Math.sin(sim.phase * 2.2) * 0.12
          roll = Math.cos(sim.phase * 1.7) * 0.08
        }

        // Wholesome friendship aura: calm marine friends emit soft hearts when Mochi swims beside them!
        if (heartCd.current[gIdx] > 0) heartCd.current[gIdx] -= dt
        const greetR = def.kind === 'starlight-whale' ? 11 : 4.2
        if (
          heartCd.current[gIdx] <= 0 &&
          distSq < greetR * greetR &&
          (def.kind === 'dolphin' ||
            def.kind === 'sea-turtle' ||
            def.kind === 'starlight-whale' ||
            def.kind === 'manta-ray' ||
            def.kind === 'octopus')
        ) {
          const dyP = y - live.y
          if (dyP * dyP < greetR * greetR) {
            heartCd.current[gIdx] = 6.5
            fx.emit({ kind: 'heart', x: sim.x, y: y + 0.7, z: sim.z, count: 2, power: 0.65 })
            useJournalStore.getState().discover(journalIdForCreature(def.kind))
          }
        }

        tmp.e.set(pitch, yaw, roll, 'YXZ')
        tmp.q.setFromEuler(tmp.e)
        tmp.m.compose(
          tmp.p.set(sim.x, y, sim.z),
          tmp.q,
          tmp.s.set(baseScale, baseScale * scaleY, baseScale),
        )
        entry.slotToDef[visibleCount] = i
        entry.mesh.setMatrixAt(visibleCount, tmp.m)
        if (entry.colors) entry.mesh.setColorAt(visibleCount, entry.colors[i])
        visibleCount++
      }

      entry.mesh.count = visibleCount
      entry.mesh.visible = visibleCount > 0
      if (visibleCount > 0) {
        entry.mesh.instanceMatrix.needsUpdate = true
        if (entry.colors && entry.mesh.instanceColor) entry.mesh.instanceColor.needsUpdate = true
      }
    }
  })

  return (
    <group>
      {species.map((entry) => (
        <primitive
          key={entry.kind}
          object={entry.mesh}
          onClick={(ev: ThreeEvent<MouseEvent>) => {
            ev.stopPropagation()
            if (ev.instanceId !== undefined) poke(entry, ev.instanceId)
          }}
        />
      ))}
    </group>
  )
}
