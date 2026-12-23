import { useEffect, useMemo, useRef } from 'react'
import { useQualityStore } from '../quality/store'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import * as THREE from 'three'
import { CREATURE_DEFS, createCreatureSim, reactCreature, stepCreature, type CreatureDef, type CreatureSim } from '../game/creatures'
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

const groundY = (def: CreatureDef, x: number, z: number, phase: number) => {
  if (def.kind === 'duck') return POND_LEVEL + Math.sin(phase * 2.1) * 0.03
  if (def.kind === 'bird') {
    const base = Math.hypot(x - STARS.x, z - STARS.z) < 12 ? starsGround(x, z) : terrain(x, z)
    return base + 2.6 + Math.sin(phase * 1.7) * 0.35
  }
  return footing(x, z).y
}

/** One InstancedMesh per species; matrices recomputed from the shared behaviour sim. */
export function Creatures() {
  const material = useMemo(() => islandClay({}), [])
  const species = useMemo(() => {
    const rng = seeded(77)
    const byKind = new Map<string, CreatureDef[]>()
    for (const def of CREATURE_DEFS) byKind.set(def.kind, [...(byKind.get(def.kind) ?? []), def])
    const entries: { kind: string; defs: CreatureDef[]; sims: CreatureSim[]; mesh: THREE.InstancedMesh; offset: number }[] = []
    for (const [kind, defs] of byKind) {
      const geo = kind === 'rabbit' ? rabbitGeometry() : kind === 'bird' ? birdGeometry() : kind === 'frog' ? frogGeometry() : duckGeometry()
      const mesh = new THREE.InstancedMesh(geo, material, defs.length)
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      mesh.frustumCulled = false
      mesh.castShadow = kind === 'rabbit'
      defs.forEach((_def, i) => {
        if (kind === 'rabbit') mesh.setColorAt(i, srgb(rng.pick(['#FFFFFF', '#EFE3D2', '#D8C3AE', '#CBB9A6'])))
      })
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
      entries.push({ kind, defs, sims: defs.map((d) => createCreatureSim(d, rng)), mesh, offset: entries.reduce((n, e) => n + e.defs.length, 0) })
    }
    return entries
  }, [material])
  const simAcc = useRef(new Float32Array(CREATURE_DEFS.length))
  // Low quality draws fewer creatures per species (the sim still ticks all
  // of them cheaply, so raising quality later just reveals the rest).
  const level = useQualityStore((s) => s.level)
  useEffect(() => {
    const share = level === 'low' ? 0.6 : 1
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

  useFrame((_, rawDt) => {
    // Fixed-timestep sim: behaviour does not depend on the render frame rate.
    // Distant creatures tick at a lower rate with a larger step (the sim is
    // dt-based, so behaviour is unchanged — just sampled less often).
    const dt = Math.min(rawDt, 0.5)
    for (const entry of species) {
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
    }
    for (const entry of species) {
      entry.defs.forEach((def, i) => {
        const sim = entry.sims[i]
        const moving = sim.state === 'wander' || sim.state === 'react'
        let y = groundY(def, sim.x, sim.z, sim.phase)
        let pitch = 0
        let scaleY = 1
        if (def.kind === 'rabbit') {
          if (moving) y += Math.abs(Math.sin(sim.phase * 9)) * 0.16
          if (sim.state === 'eat') { pitch = 0.45; }
          if (sim.state === 'sleep') { scaleY = 0.75; pitch = 0.15 }
        } else if (def.kind === 'bird') {
          y += sim.state === 'react' ? 0.5 : 0
          pitch = moving ? -0.12 : 0.08
        } else if (def.kind === 'duck') {
          pitch = sim.state === 'eat' ? 0.3 : Math.sin(sim.phase * 2.1) * 0.04
        } else if (def.kind === 'frog') {
          if (moving) y += Math.abs(Math.sin(sim.phase * 7)) * 0.10
          if (sim.state === 'eat' || sim.state === 'react') pitch = -0.18
        }
        tmp.e.set(pitch, sim.heading, 0, 'YXZ')
        tmp.q.setFromEuler(tmp.e)
        tmp.m.compose(tmp.p.set(sim.x, y, sim.z), tmp.q, tmp.s.set(1, scaleY, 1))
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
