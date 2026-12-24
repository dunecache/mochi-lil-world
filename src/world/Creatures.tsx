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
  }
}

const groundY = (def: CreatureDef, x: number, z: number, phase: number) => {
  if (isAquaticCreature(def.kind)) {
    const w = waterAt(x, z)
    const surf = w.inVolume ? w.surfaceY : 0
    const bed = w.floorY
    const bobAmp = def.kind === 'glow-jelly' ? 0.32 : def.kind === 'manta-ray' ? 0.25 : 0.14
    const bobFreq = def.kind === 'glow-jelly' ? 1.3 : def.kind === 'sea-turtle' || def.kind === 'manta-ray' ? 0.95 : 2.3
    const desired = surf - (def.depth ?? 0.65) + Math.sin(phase * bobFreq) * bobAmp
    const minY = bed + (def.kind === 'sea-turtle' || def.kind === 'manta-ray' ? 0.65 : 0.35)
    const openTop = surf - (def.kind === 'sea-turtle' || def.kind === 'manta-ray' ? 0.65 : 0.3)
    const ceilTop = w.ceilingY !== undefined && Number.isFinite(w.ceilingY) ? w.ceilingY - 0.85 : openTop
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

/** One InstancedMesh per species; matrices recomputed from the shared behaviour sim. */
export function Creatures() {
  // yields: false so swimming right beside fish, turtles, and rabbits never dissolves them.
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
      defs.forEach((_def, i) => {
        if (kind === 'rabbit') mesh.setColorAt(i, srgb(rng.pick(['#FFFFFF', '#EFE3D2', '#D8C3AE', '#CBB9A6'])))
        else if (kind === 'koi') mesh.setColorAt(i, srgb(rng.pick(['#FFFFFF', '#FFE8D2', '#FFD6B8'])))
        else if (kind === 'lagoon-fish') mesh.setColorAt(i, srgb(rng.pick(['#FFFFFF', '#E6FBFF', '#FFF3D4'])))
        else if (kind === 'reef-fish') mesh.setColorAt(i, srgb(rng.pick(['#FFFFFF', '#FFE6C4', '#FFD6E6', '#D8FFF4'])))
        else if (kind === 'glow-jelly') mesh.setColorAt(i, srgb(rng.pick(['#FFFFFF', '#D8F8FF', '#F2DCFF'])))
      })
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      entries.push({ kind, defs, sims: defs.map((d) => createCreatureSim(d, rng)), mesh, offset: entries.reduce((n, e) => n + e.defs.length, 0) })
    }
    return entries
  }, [material, glowMaterial])
  const simAcc = useRef(new Float32Array(CREATURE_DEFS.length))
  // Quality-dependent creature populations: Low draws ~75%, Medium ~90%, High 100%.
  const level = useQualityStore((s) => s.level)
  useEffect(() => {
    const share = level === 'low' ? 0.75 : level === 'medium' ? 0.9 : 1
    for (const entry of species) entry.mesh.count = Math.max(1, Math.ceil(entry.defs.length * share))
  }, [level, species])
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), p: new THREE.Vector3(), s: new THREE.Vector3() }), [])

  const poke = (entry: (typeof species)[number], index: number) => {
    const sim = entry.sims[index]
    const def = entry.defs[index]
    reactCreature(sim)
    useJournalStore.getState().discover(journalIdForCreature(def.kind))
    fx.emit({ kind: 'heart', x: sim.x, y: groundY(def, sim.x, sim.z, sim.phase) + 0.8, z: sim.z, count: 3, power: 0.7 })
    mochiAudio.play('chirp')
  }

  useFrame(({ camera }, rawDt) => {
    // Fixed-timestep sim with distance-based visibility culling so distant ocean
    // biome creatures skip both simulation and GPU matrix updates when out of range.
    const dt = Math.min(rawDt, 0.5)
    const cx = camera.position.x
    const cz = camera.position.z
    for (const entry of species) {
      let anyNear = false
      for (let i = 0; i < entry.defs.length; i++) {
        const def = entry.defs[i]
        if (Math.hypot(def.home[0] - cx, def.home[1] - cz) < 115 + def.range) {
          anyNear = true
          break
        }
      }
      entry.mesh.visible = anyNear
      if (!anyNear) continue

      entry.defs.forEach((def, i) => {
        const sim = entry.sims[i]
        const dist = Math.hypot(sim.x - live.x, sim.z - live.z)
        const interval = dist < 25 ? SIM_STEP : dist < 60 ? 0.1 : 0.25
        simAcc.current[i + entry.offset] += dt
        while (simAcc.current[i + entry.offset] >= interval) {
          simAcc.current[i + entry.offset] -= interval
          stepCreature(sim, def, interval, Math.random, { playerX: live.x, playerZ: live.z })
        }
      })

      entry.defs.forEach((def, i) => {
        const sim = entry.sims[i]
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
                      ? 1.3
                      : 1
        if (def.kind === 'rabbit') {
          if (moving) y += Math.abs(Math.sin(sim.phase * 9)) * 0.16
          if (sim.state === 'eat') { pitch = 0.45 }
          if (sim.state === 'sleep') { scaleY = 0.75; pitch = 0.15 }
        } else if (def.kind === 'bird') {
          y += sim.state === 'react' ? 0.5 : 0
          pitch = moving ? -0.12 : 0.08
        } else if (def.kind === 'duck') {
          // Gentle dabble-dive when feeding on the surface!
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
        } else if (def.kind === 'glow-jelly') {
          scaleY = 0.86 + Math.sin(sim.phase * 2.2) * 0.2
          roll = Math.sin(sim.phase * 0.9) * 0.09
        } else if (def.kind === 'seahorse') {
          pitch = Math.sin(sim.phase * 2.2) * 0.12
          roll = Math.cos(sim.phase * 1.7) * 0.08
        }
        tmp.e.set(pitch, yaw, roll, 'YXZ')
        tmp.q.setFromEuler(tmp.e)
        tmp.m.compose(
          tmp.p.set(sim.x, y, sim.z),
          tmp.q,
          tmp.s.set(baseScale, baseScale * scaleY, baseScale),
        )
        entry.mesh.setMatrixAt(i, tmp.m)
      })
      entry.mesh.instanceMatrix.needsUpdate = true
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
