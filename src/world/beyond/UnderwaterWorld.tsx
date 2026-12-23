import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useBeyondStore } from './store'
import {
  createCreature,
  stepCreature,
  CREATURE_TRAITS,
  type Creature,
  type CreatureKind,
} from './creatures'
import { bioluminescence } from './time'
import { underwaterLive } from './live'
import {
  POND,
  UNDERWATER_RADIUS,
  UNDERWATER_FLOOR,
  SURFACE_Y,
  UNDERWATER_PLANTS,
  UNDERWATER_CRYSTALS,
  UNDERWATER_SECRETS,
} from './secrets'
import { glowMaterial, halo } from '../materials'
import type { JournalInput } from './journal'

const KIND_COLOR: Record<CreatureKind, string> = {
  bubblefish: '#F2A65A',
  glowbell: '#8FE6FF',
  drift: '#7FC8C0',
  pebble: '#9C7A5A',
  mallow: '#B6D9A0',
  oldmoss: '#6E8F5A',
}

const CREATURE_DISCOVERY: Record<CreatureKind, Omit<JournalInput, 'at'>> = {
  bubblefish: { kind: 'creature', id: 'bubblefish', name: 'Bubblefish', note: 'Curious little fish that follow Mochi and blow bubbles.' },
  glowbell: { kind: 'creature', id: 'glowbell', name: 'Glowbell', note: 'Gentle jellyfish that light the dark caves.' },
  drift: { kind: 'creature', id: 'drift', name: 'Drift', note: 'Playful creatures that ride the water currents.' },
  pebble: { kind: 'creature', id: 'pebble', name: 'Pebble', note: 'Slow snails carrying tiny gardens on their shells.' },
  mallow: { kind: 'creature', id: 'mallow', name: 'Mallow', note: 'Shy amphibians that hide between the aquatic plants.' },
  oldmoss: { kind: 'creature', id: 'oldmoss', name: 'Old Moss', note: 'An ancient turtle who remembers the pond before the garden.' },
}

// Deterministic RNG so the swim is reproducible.
function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function makeInstanced(geo: THREE.BufferGeometry, mat: THREE.Material, spots: [number, number, number][], scale = 1) {
  const mesh = new THREE.InstancedMesh(geo, mat, spots.length)
  const dummy = new THREE.Object3D()
  spots.forEach((p, i) => {
    dummy.position.set(p[0], p[1], p[2])
    dummy.rotation.y = (i * 1.7) % (Math.PI * 2)
    dummy.scale.setScalar(scale)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  })
  mesh.instanceMatrix.needsUpdate = true
  mesh.castShadow = false
  return mesh
}

function CreatureShape({ kind, bodyMat, glowMat }: { kind: CreatureKind; bodyMat: THREE.Material; glowMat: THREE.Material }) {
  const s = CREATURE_TRAITS[kind].size
  switch (kind) {
    case 'bubblefish':
      return (
        <group scale={s}>
          <mesh material={bodyMat} scale={[0.5, 0.42, 0.6]}>
            <sphereGeometry args={[1, 14, 10]} />
          </mesh>
          <mesh material={bodyMat} position={[0, 0, 0.55]} rotation={[Math.PI / 2, 0, 0]} scale={[0.18, 0.18, 0.4]}>
            <coneGeometry args={[1, 1, 8]} />
          </mesh>
        </group>
      )
    case 'glowbell':
      return (
        <group scale={s}>
          <mesh material={glowMat}>
            <sphereGeometry args={[1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={glowMat} position={[0, -0.1, 0]}>
            <sphereGeometry args={[0.18, 8, 8]} />
          </mesh>
        </group>
      )
    case 'drift':
      return (
        <group scale={s}>
          <mesh material={bodyMat} scale={[0.16, 0.16, 1.1]}>
            <capsuleGeometry args={[1, 1, 4, 8]} />
          </mesh>
        </group>
      )
    case 'pebble':
      return (
        <group scale={s}>
          <mesh material={bodyMat} position={[0, 0.3, 0]} scale={[0.7, 0.5, 0.7]}>
            <sphereGeometry args={[1, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2]} />
          </mesh>
          <mesh material={bodyMat} position={[0, 0.1, 0.7]} scale={[0.18, 0.18, 0.5]}>
            <sphereGeometry args={[1, 8, 8]} />
          </mesh>
        </group>
      )
    case 'mallow':
      return (
        <group scale={s}>
          <mesh material={bodyMat} scale={[0.5, 0.5, 0.6]}>
            <sphereGeometry args={[1, 14, 10]} />
          </mesh>
          <mesh material={bodyMat} position={[-0.18, 0.1, 0.45]} scale={0.08}>
            <sphereGeometry args={[1, 8, 8]} />
          </mesh>
          <mesh material={bodyMat} position={[0.18, 0.1, 0.45]} scale={0.08}>
            <sphereGeometry args={[1, 8, 8]} />
          </mesh>
        </group>
      )
    case 'oldmoss':
      return (
        <group scale={s}>
          <mesh material={bodyMat} scale={[1, 0.45, 1.1]}>
            <sphereGeometry args={[1, 16, 12]} />
          </mesh>
          <mesh material={bodyMat} position={[0, 0, 1]} scale={0.35}>
            <sphereGeometry args={[1, 10, 8]} />
          </mesh>
          <mesh material={bodyMat} position={[-0.8, -0.1, 0.4]} scale={[0.3, 0.15, 0.5]}>
            <sphereGeometry args={[1, 8, 8]} />
          </mesh>
          <mesh material={bodyMat} position={[0.8, -0.1, 0.4]} scale={[0.3, 0.15, 0.5]}>
            <sphereGeometry args={[1, 8, 8]} />
          </mesh>
        </group>
      )
  }
}

export default function UnderwaterWorld() {
  const underwater = useBeyondStore((s) => s.environment === 'underwater')
  // Build the Hidden Blue lazily on the first dive: while Mochi is on land it
  // is invisible, so low-memory/WebGL 1 devices shouldn't pay its GPU cost at startup.
  const [built, setBuilt] = useState(false)
  useEffect(() => {
    if (underwater) setBuilt(true)
  }, [underwater])

  const creatures = useMemo<Creature[]>(() => {
    if (!built) return []
    const rng = mulberry32(0xbe7a)
    const kinds: CreatureKind[] = [
      'bubblefish', 'bubblefish', 'bubblefish', 'bubblefish',
      'glowbell', 'glowbell', 'glowbell',
      'drift', 'drift',
      'pebble', 'pebble',
      'mallow', 'mallow',
      'oldmoss',
    ]
    return kinds.map((kind) => {
      const x = POND[0] + (rng() - 0.5) * 22
      const z = POND[1] + (rng() - 0.5) * 22
      const y = SURFACE_Y - 3 - rng() * 26
      return createCreature(kind, x, y, z, Math.floor(rng() * 1e6))
    })
  }, [built])

  const groupRefs = useRef<(THREE.Group | null)[]>([])
  const bodyMats = useMemo(
    () => creatures.map((c) => new THREE.MeshLambertMaterial({ color: KIND_COLOR[c.kind] })),
    [creatures],
  )
  const glowMats = useMemo(
    () =>
      creatures.map((c) => {
        const m = new THREE.MeshLambertMaterial({ color: KIND_COLOR[c.kind], emissive: new THREE.Color(KIND_COLOR[c.kind]), emissiveIntensity: 0 })
        m.transparent = true
        m.opacity = 0.9
        return m
      }),
    [creatures],
  )

  const staticGeo = useMemo(() => {
    if (!built) return null
    const plantMat = new THREE.MeshLambertMaterial({ color: '#3FB58C' })
    const bloomMat = glowMaterial('#7CFFD6', 1.1)
    const crystalMat = glowMaterial('#7FE0FF', 1.2)
    const rockMat = new THREE.MeshLambertMaterial({ color: '#13313D' })

    const stems = makeInstanced(new THREE.CylinderGeometry(0.06, 0.14, 2.4, 6), plantMat, UNDERWATER_PLANTS.map((p) => [p[0], p[1] - 1.2, p[2]] as [number, number, number]))
    const blooms = makeInstanced(new THREE.IcosahedronGeometry(0.32, 0), bloomMat, UNDERWATER_PLANTS)
    const crystals = makeInstanced(new THREE.OctahedronGeometry(0.55, 0), crystalMat, UNDERWATER_CRYSTALS)
    const rocks = makeInstanced(new THREE.IcosahedronGeometry(2.4, 0), rockMat, [
      [36, -13, -6], [37.5, -15, -7.5], [34.5, -12, -4], [38, -16, -9], [35, -18, -11],
    ] as [number, number, number][])

    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(UNDERWATER_RADIUS + 6, 48),
      new THREE.MeshLambertMaterial({ color: '#0C3A48' }),
    )
    floor.rotation.x = -Math.PI / 2
    floor.position.set(POND[0], UNDERWATER_FLOOR, POND[1])

    const surface = new THREE.Mesh(
      new THREE.CircleGeometry(UNDERWATER_RADIUS + 4, 48),
      new THREE.MeshLambertMaterial({ color: '#BFEFFF', transparent: true, opacity: 0.22, side: THREE.DoubleSide }),
    )
    surface.rotation.x = -Math.PI / 2
    surface.position.set(POND[0], SURFACE_Y, POND[1])

    // An enclosing water shell so the sky and the land above read as a separate place.
    const shell = new THREE.Mesh(
      new THREE.SphereGeometry(UNDERWATER_RADIUS + 22, 32, 24),
      new THREE.MeshBasicMaterial({ color: '#0A3F56', side: THREE.BackSide, fog: false, depthWrite: false }),
    )
    shell.position.set(POND[0], -8, POND[1])
    shell.renderOrder = -1

    // A sunken teacup landmark.
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.1, 2.4, 20), new THREE.MeshLambertMaterial({ color: '#EFE6D2' }))
    const handle = new THREE.Mesh(new THREE.TorusGeometry(0.9, 0.18, 8, 16, Math.PI * 1.3), new THREE.MeshLambertMaterial({ color: '#EFE6D2' }))
    handle.position.set(1.5, 0, 0)
    handle.rotation.z = Math.PI / 2
    const saucer = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.3, 0.2, 24), new THREE.MeshLambertMaterial({ color: '#E2D6BC' }))
    saucer.position.y = -1.3
    const teacup = new THREE.Group()
    teacup.add(cup, handle, saucer)
    teacup.position.set(24, -9, -2)
    teacup.rotation.y = 0.6

    return { stems, blooms, crystals, rocks, floor, surface, shell, teacup }
  }, [built])

  const bubbles = useMemo(() => {
    if (!built) return null
    const N = 120
    const positions = new Float32Array(N * 3)
    const rng = mulberry32(99)
    for (let i = 0; i < N; i++) {
      positions[i * 3] = POND[0] + (rng() - 0.5) * UNDERWATER_RADIUS * 1.6
      positions[i * 3 + 1] = UNDERWATER_FLOOR + rng() * (SURFACE_Y - UNDERWATER_FLOOR)
      positions[i * 3 + 2] = POND[1] + (rng() - 0.5) * UNDERWATER_RADIUS * 1.6
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    const mat = new THREE.PointsMaterial({ size: 0.28, map: halo(), transparent: true, depthWrite: false, color: '#DFFAFF', sizeAttenuation: true, opacity: 0.8 })
    const pts = new THREE.Points(geo, mat)
    return { geo, mat, pts, N }
  }, [built])

  useFrame((_, raw) => {
    if (!underwater || !bubbles) return
    const dt = Math.min(raw, 1 / 20)
    const st = useBeyondStore.getState()
    const t01 = st.time01
    const bio = bioluminescence(t01)
    const rngState = Math.floor(performance.now() % 1e9)

    // Bubbles rise; wrap at the surface.
    const pos = bubbles.geo.attributes.position as THREE.BufferAttribute
    const arr = pos.array as Float32Array
    for (let i = 0; i < bubbles.N; i++) {
      arr[i * 3 + 1] += dt * (0.6 + (i % 5) * 0.12)
      if (arr[i * 3 + 1] > SURFACE_Y) {
        arr[i * 3] = POND[0] + (Math.sin(i * 12.9 + rngState) * 0.5) * UNDERWATER_RADIUS
        arr[i * 3 + 1] = UNDERWATER_FLOOR
        arr[i * 3 + 2] = POND[1] + (Math.cos(i * 7.3 + rngState) * 0.5) * UNDERWATER_RADIUS
      }
    }
    pos.needsUpdate = true

    // Creatures.
    for (let i = 0; i < creatures.length; i++) {
      const c = creatures[i]
      const d = Math.hypot(c.x - underwaterLive.x, c.y - underwaterLive.y, c.z - underwaterLive.z)
      stepCreature(c, {
        mochi: { x: underwaterLive.x, y: underwaterLive.y, z: underwaterLive.z, distance: d, present: underwaterLive.present },
        time01: t01,
        weather: st.weather,
        dt,
        rng: mulberry32((c.seed + Math.floor(performance.now() / 60)) >>> 0),
      })
      // Keep them in the pond-fed volume.
      const dx = c.x - POND[0]
      const dz = c.z - POND[1]
      const dd = Math.hypot(dx, dz)
      if (dd > UNDERWATER_RADIUS) {
        c.x = POND[0] + (dx / dd) * UNDERWATER_RADIUS
        c.z = POND[1] + (dz / dd) * UNDERWATER_RADIUS
      }
      c.y = Math.max(UNDERWATER_FLOOR + 1, Math.min(SURFACE_Y - 0.5, c.y))

      const g = groupRefs.current[i]
      if (g) {
        g.position.set(c.x, c.y, c.z)
        g.rotation.y = c.heading
      }
      const glow = glowMats[i]
      if (CREATURE_TRAITS[c.kind].glows) {
        glow.emissiveIntensity = 0.5 + 1.4 * bio * (c.mood === 'sleep' ? 0.4 : 1)
      }
      // First sighting of a creature near Mochi.
      if (d < 1.8) {
        st.discover({ ...CREATURE_DISCOVERY[c.kind], at: [Math.round(c.x), Math.round(c.y), Math.round(c.z)] })
      }
    }

    // Hidden places.
    for (const s of UNDERWATER_SECRETS) {
      const d = Math.hypot(underwaterLive.x - s.at[0], underwaterLive.y - s.at[1], underwaterLive.z - s.at[2])
      if (d < s.radius) st.discover(s.discovery)
    }
  })

  return (
    <group visible={underwater}>
      <ambientLight intensity={0.65} color="#bfe9ff" />
      <directionalLight position={[6, 30, 8]} intensity={0.55} color="#cdeeff" />
      {built && staticGeo && bubbles && (
        <>
          <primitive object={staticGeo.floor} />
          <primitive object={staticGeo.shell} />
          <primitive object={staticGeo.surface} />
          <primitive object={staticGeo.stems} />
          <primitive object={staticGeo.blooms} />
          <primitive object={staticGeo.crystals} />
          <primitive object={staticGeo.rocks} />
          <primitive object={staticGeo.teacup} />
          <primitive object={bubbles.pts} />
        </>
      )}
      {creatures.map((c, i) => (
        <group key={i} ref={(el) => { groupRefs.current[i] = el }}>
          <CreatureShape kind={c.kind} bodyMat={bodyMats[i]} glowMat={glowMats[i]} />
        </group>
      ))}
    </group>
  )
}
