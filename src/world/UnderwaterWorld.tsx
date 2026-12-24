import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mochiAudio } from '../audio/mochi'
import { PEARL_PICK_RADIUS, PEARL_SPOTS } from '../game/pearls'
import { srgb } from '../lib/clay'
import { useGameStore } from '../store'
import { useJournalStore } from '../store/useJournalStore'
import { fx } from './fx'
import { air, halo, islandClay } from './materials'
import { seeded } from './random'
import { UNDERWATER_LANDMARK_BY_ID, buildUnderwaterGeometries } from './underwater'
import { input, live, useIslandStore } from './useIslandStore'
import { LAGOON_BASIN, waterFloorAt } from './water'

/** Scenic golden-aqua Slipstream Bubble Rings guiding Mochi from the Beach into all 5 ocean biomes. */
const SLIPSTREAM_RINGS: readonly { at: readonly [number, number, number]; yaw: number }[] = [
  { at: [35.0, -1.6, 55.0], yaw: 0.25 },
  { at: [28.0, -3.2, 74.0], yaw: 0.1 },
  { at: [4.0, -4.8, 96.0], yaw: -0.55 },
  { at: [-20.0, -6.5, 114.0], yaw: -0.2 },
  { at: [38.0, -8.5, 126.0], yaw: 0.35 },
  { at: [-8.0, -11.5, 154.0], yaw: -0.3 },
  { at: [18.0, -17.0, 190.0], yaw: 0.15 },
]

/**
 * Interactive glowing Bubble Current Rings: swim through any ring for a joyful
 * 3.2-second Slipstream Glide Boost, musical chime, and sparkling bubble burst.
 * Drawn as one lightweight InstancedMesh (1 draw call for all 7 rings).
 */
function SlipstreamRings() {
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const cooldownRef = useRef<Float32Array>(new Float32Array(SLIPSTREAM_RINGS.length))
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const geo = useMemo(() => new THREE.TorusGeometry(1.75, 0.13, 8, 22), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: srgb('#9CF7FF'),
        transparent: true,
        opacity: 0.72,
        fog: true,
      }),
    [],
  )

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
    }
  }, [geo, mat])

  useFrame(({ camera }, rawDt) => {
    const mesh = meshRef.current
    if (!mesh) return
    const dt = Math.min(rawDt, 0.1)
    const t = air.uTime.value
    const walking = useIslandStore.getState().mode === 'walk'
    const cx = camera.position.x
    const cz = camera.position.z
    let active = 0

    for (let i = 0; i < SLIPSTREAM_RINGS.length; i++) {
      const cd = cooldownRef.current[i]
      if (cd > 0) cooldownRef.current[i] = Math.max(0, cd - dt)
      const [rx, ry, rz] = SLIPSTREAM_RINGS[i].at
      const dxC = rx - cx
      const dzC = rz - cz
      if (dxC * dxC + dzC * dzC > 130 * 130) continue

      const pulse = cd > 0 ? 1.18 + Math.sin(t * 14) * 0.06 : 1 + Math.sin(t * 2.4 + i * 1.1) * 0.05
      dummy.position.set(rx, ry + Math.sin(t * 1.5 + i) * 0.16, rz)
      dummy.rotation.set(0, SLIPSTREAM_RINGS[i].yaw, t * 0.55 + i)
      dummy.scale.setScalar(pulse)
      dummy.updateMatrix()
      mesh.setMatrixAt(active++, dummy.matrix)

      if (walking && cd <= 0) {
        const dx = live.x - rx
        const dy = live.y + 0.35 - ry
        const dz = live.z - rz
        if (dx * dx + dy * dy + dz * dz < 2.35 * 2.35) {
          cooldownRef.current[i] = 4.5
          input.boostUntil = performance.now() + 3200
          fx.emit({ kind: 'sparkle', x: rx, y: ry, z: rz, count: 16, power: 1.15 })
          fx.emit({ kind: 'bubble', x: rx, y: ry, z: rz, count: 10, power: 1.1 })
          mochiAudio.play('pickup', Math.max(0, -ry) * 0.45)
        }
      }
    }
    mesh.count = active
    mesh.visible = active > 0
    if (active > 0) mesh.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={meshRef} name="slipstream-rings" args={[geo, mat, SLIPSTREAM_RINGS.length]} frustumCulled={false} />
}

/**
 * Five luminous underwater pearls that bob softly at each underwater landmark.
 * Swimming close collects them into `SaveData.collectedIds` and the Journal.
 */
function UnderwaterPearls() {
  const collectedIds = useGameStore((s) => s.collectedIds)
  const meshRef = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const positions = useMemo(
    () =>
      PEARL_SPOTS.map((p) => ({
        ...p,
        y: waterFloorAt(p.at[0], p.at[1]) + p.hover,
      })),
    [],
  )
  const geo = useMemo(() => new THREE.IcosahedronGeometry(0.19, 1), [])
  const mat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: srgb('#FFF7EC'),
        fog: true,
      }),
    [],
  )
  const glowMat = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: halo(),
        color: srgb('#D8F7FF'),
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    [],
  )

  useEffect(() => {
    return () => {
      geo.dispose()
      mat.dispose()
      glowMat.dispose()
    }
  }, [geo, mat, glowMat])

  useFrame(() => {
    const mesh = meshRef.current
    if (!mesh) return
    const t = air.uTime.value
    const walking = useIslandStore.getState().mode === 'walk'
    const collected = useGameStore.getState().collectedIds

    for (let i = 0; i < positions.length; i++) {
      const p = positions[i]
      if (collected.includes(p.id)) {
        dummy.position.set(0, -999, 0)
        dummy.scale.setScalar(0.0001)
      } else {
        const horiz = Math.hypot(live.x - p.at[0], live.z - p.at[1])
        if (horiz > 125) {
          dummy.position.set(0, -999, 0)
          dummy.scale.setScalar(0.0001)
        } else {
          const py = p.y + Math.sin(t * 2.1 + i * 1.4) * 0.08
          dummy.position.set(p.at[0], py, p.at[1])
          dummy.rotation.set(0, t * 0.9 + i, 0)
          dummy.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.06)

          if (walking && horiz < PEARL_PICK_RADIUS + 1.2) {
            const dist = Math.hypot(live.x - p.at[0], live.y + 0.35 - py, live.z - p.at[1])
            if (dist < PEARL_PICK_RADIUS && useGameStore.getState().collectItem(p.id)) {
              useJournalStore.getState().discover(p.id)
              fx.emit({ kind: 'sparkle', x: p.at[0], y: py + 0.15, z: p.at[1], count: 14, power: 1.0 })
              fx.emit({ kind: 'bubble', x: p.at[0], y: py, z: p.at[1], count: 6, power: 1.1 })
              mochiAudio.play('pickup', Math.max(0, -py))
              dummy.position.set(0, -999, 0)
              dummy.scale.setScalar(0.0001)
            }
          }
        }
      }
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
  })

  return (
    <group name="underwater-pearls">
      <instancedMesh ref={meshRef} args={[geo, mat, positions.length]} frustumCulled={false} />
      {positions.map((p) =>
        collectedIds.includes(p.id) ? null : (
          <sprite
            key={p.id}
            position={[p.at[0], p.y, p.at[1]]}
            scale={p.y < -6 ? [1.65, 1.65, 1] : [1.15, 1.15, 1]}
            material={glowMat}
          />
        ),
      )}
    </group>
  )
}

/**
 * Lightweight sunlit shafts descending into the Lagoon, Hidden Blue, Sunlit
 * Reef, and Kelp Forest shallows plus gentle drifting underwater motes that
 * shift softly toward bioluminescent cyan-lavender in deeper ocean biomes.
 * Hidden on Low quality to keep mobile fill-rate light while Medium/High enjoy
 * extra underwater depth cues.
 */
function UnderwaterAtmosphere() {
  const shallowMoteColor = useMemo(() => srgb('#D9FAFF'), [])
  const deepMoteColor = useMemo(() => srgb('#B4D8FF'), [])
  const shafts = useMemo(() => {
    const passage = UNDERWATER_LANDMARK_BY_ID['hidden-passage'].at
    const spots: readonly [number, number, number, number, number][] = [
      [LAGOON_BASIN[0] - 2.2, -1.45, LAGOON_BASIN[1] - 1.5, 1.35, 3.2],
      [LAGOON_BASIN[0] + 2.4, -1.45, LAGOON_BASIN[1] + 1.8, 1.2, 3.1],
      [27.8, -0.95, 44.2, 1.05, 2.2],
      [passage[0], 1.45, passage[1], 0.95, 2.1],
      // Sunlit Coral Reef & Whispering Kelp Forest ocean sunbeams
      [26.0, -2.7, 84.0, 2.2, 5.4],
      [14.0, -2.4, 77.0, 1.8, 4.8],
      [-24.0, -4.1, 114.0, 2.4, 8.2],
    ]
    const geo = new THREE.CylinderGeometry(0.45, 1.0, 1, 10, 1, true)
    const mat = new THREE.MeshBasicMaterial({
      color: srgb('#C8F6FF'),
      transparent: true,
      opacity: 0.11,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
    return { spots, geo, mat }
  }, [])

  const motes = useMemo(() => {
    const rng = seeded(808)
    const count = 48
    const pos = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) {
      pos[i * 3] = (rng() - 0.5) * 14
      pos[i * 3 + 1] = (rng() - 0.5) * 3.5
      pos[i * 3 + 2] = (rng() - 0.5) * 14
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    const mat = new THREE.PointsMaterial({
      map: halo(),
      color: srgb('#D9FAFF'),
      size: 0.24,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    })
    return { geo, mat }
  }, [])

  const motesRef = useRef<THREE.Points>(null)

  useEffect(() => {
    return () => {
      shafts.geo.dispose()
      shafts.mat.dispose()
      motes.geo.dispose()
      motes.mat.dispose()
    }
  }, [shafts, motes])

  useFrame(() => {
    const uw = air.uUnderwater.value
    const t = air.uTime.value
    const sunFade = Math.max(0.08, air.uDepthSun.value)
    const biolum = air.uBiolum.value
    shafts.mat.opacity = (0.055 + uw * 0.1) * sunFade * (0.85 + 0.15 * Math.sin(t * 0.9))
    motes.mat.opacity = uw * (0.54 + biolum * 0.22)
    motes.mat.color.copy(shallowMoteColor).lerp(deepMoteColor, biolum)
    if (motesRef.current) {
      motesRef.current.visible = uw > 0.04
      motesRef.current.position.set(live.x, live.y + Math.sin(t * 0.5) * 0.15, live.z)
      motesRef.current.rotation.y = t * 0.05
    }
  })

  return (
    <group name="underwater-atmosphere">
      {shafts.spots.map(([x, y, z, r, h], i) => (
        <mesh
          key={i}
          geometry={shafts.geo}
          material={shafts.mat}
          position={[x, y, z]}
          scale={[r, h, r]}
          rotation={[0.14, i * 0.7, -0.1]}
          renderOrder={1}
        />
      ))}
      <points ref={motesRef} geometry={motes.geo} material={motes.mat} frustumCulled={false} />
    </group>
  )
}

/**
 * Lightweight merged underwater environments across all five water bodies
 * (Lagoon sunken rowboat & pearl bed, Pond frog-hole nook, Crystal Creek
 * glowing shards, Sea Edge shells/starfish, Hidden Blue submerged passage)
 * plus the five collectible underwater pearls and gentle underwater sunbeams.
 */
export function UnderwaterWorld() {
  const geo = useMemo(() => buildUnderwaterGeometries(), [])
  const mat = useMemo(() => {
    const landmarkMat = islandClay({ yields: false })
    const floraMat = islandClay({ foliage: true, yields: false })
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })
    return { landmarkMat, floraMat, glowMat }
  }, [])

  useEffect(() => {
    return () => {
      geo.landmarks.dispose()
      geo.flora.dispose()
      geo.glow.dispose()
      mat.landmarkMat.dispose()
      mat.floraMat.dispose()
      mat.glowMat.dispose()
    }
  }, [geo, mat])

  return (
    <group name="underwater-environments">
      <mesh geometry={geo.landmarks} material={mat.landmarkMat} receiveShadow />
      <mesh geometry={geo.flora} material={mat.floraMat} />
      <mesh geometry={geo.glow} material={mat.glowMat} />
      <UnderwaterAtmosphere />
      <SlipstreamRings />
      <UnderwaterPearls />
    </group>
  )
}
