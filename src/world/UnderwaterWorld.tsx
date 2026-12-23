import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { mochiAudio } from '../audio/mochi'
import { PEARL_PICK_RADIUS, PEARL_SPOTS } from '../game/pearls'
import { srgb } from '../lib/clay'
import { useQualityStore } from '../quality/store'
import { useGameStore } from '../store'
import { useJournalStore } from '../store/useJournalStore'
import { fx } from './fx'
import { air, halo, islandClay } from './materials'
import { buildUnderwaterGeometries } from './underwater'
import { live, useIslandStore } from './useIslandStore'
import { waterFloorAt } from './water'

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
        const py = p.y + Math.sin(t * 2.1 + i * 1.4) * 0.08
        dummy.position.set(p.at[0], py, p.at[1])
        dummy.rotation.set(0, t * 0.9 + i, 0)
        dummy.scale.setScalar(1 + Math.sin(t * 3 + i) * 0.06)

        if (walking) {
          const dist = Math.hypot(live.x - p.at[0], live.y + 0.35 - py, live.z - p.at[1])
          if (dist < PEARL_PICK_RADIUS && useGameStore.getState().collectItem(p.id)) {
            useJournalStore.getState().discover(p.id)
            fx.emit({ kind: 'sparkle', x: p.at[0], y: py + 0.15, z: p.at[1], count: 14, power: 1.0 })
            fx.emit({ kind: 'bubble', x: p.at[0], y: py, z: p.at[1], count: 6, power: 1.1 })
            mochiAudio.play('pickup')
            dummy.position.set(0, -999, 0)
            dummy.scale.setScalar(0.0001)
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
          <sprite key={p.id} position={[p.at[0], p.y, p.at[1]]} scale={[1.15, 1.15, 1]} material={glowMat} />
        ),
      )}
    </group>
  )
}

/**
 * Lightweight merged underwater environments across all five water bodies
 * (Lagoon sunken rowboat & pearl bed, Pond frog-hole nook, Crystal Creek
 * glowing shards, Sea Edge shells/starfish, Hidden Blue submerged passage)
 * plus the five collectible underwater pearls.
 */
export function UnderwaterWorld() {
  const level = useQualityStore((s) => s.level)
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
      {level !== 'low' && <mesh geometry={geo.flora} material={mat.floraMat} />}
      <mesh geometry={geo.glow} material={mat.glowMat} />
      <UnderwaterPearls />
    </group>
  )
}
