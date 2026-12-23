import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useQualityStore } from '../quality/store'
import { air, islandClay } from './materials'
import { OCEAN_BIOMES, nextOceanBiomeState, type OceanBiomeId } from './ocean'
import {
  buildKelpFrondGeometry,
  buildOceanBiomeChunk,
  disposeOceanBiomeChunk,
  type KelpInstanceSpec,
  type OceanBiomeChunk,
} from './oceanMeshes'
import type { StreamState } from './regions'
import { useIslandStore } from './useIslandStore'

function InstancedKelp({
  kelp,
  geo,
  material,
  lowQuality,
}: {
  kelp: readonly KelpInstanceSpec[]
  geo: THREE.BufferGeometry
  material: THREE.Material
  lowQuality: boolean
}) {
  const ref = useRef<THREE.InstancedMesh>(null)
  const count = lowQuality ? Math.max(1, Math.ceil(kelp.length * 0.55)) : kelp.length

  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    const dummy = new THREE.Object3D()
    for (let i = 0; i < kelp.length; i++) {
      const k = kelp[i]
      dummy.position.set(k.x, k.y, k.z)
      dummy.rotation.set(k.leanX, k.yaw, k.leanZ)
      dummy.scale.set(1.2, k.height, 1.2)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    mesh.count = count
    mesh.instanceMatrix.needsUpdate = true
  }, [kelp, count])

  if (kelp.length === 0) return null
  return <instancedMesh ref={ref} args={[geo, material, kelp.length]} frustumCulled={false} />
}

/**
 * Streams the five distinct underwater ocean biomes around the camera with
 * hysteresis (`OCEAN_STREAM_RADII`), lazily building each chunk when the
 * player approaches and disposing its GPU buffers when far away.
 */
export function OceanWorld() {
  const level = useQualityStore((s) => s.level)
  const lowQuality = level === 'low'

  const shared = useMemo(() => {
    const seabedMat = islandClay({ yields: false, side: THREE.DoubleSide })
    const landmarkMat = islandClay({ yields: false })
    const floraMat = islandClay({ foliage: true, yields: false })
    const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: true })
    const kelpGeo = buildKelpFrondGeometry()
    return { seabedMat, landmarkMat, floraMat, glowMat, kelpGeo }
  }, [])

  const statesRef = useRef<Record<OceanBiomeId, StreamState>>({
    'sunlit-reef': 'far',
    'kelp-forest': 'far',
    'blue-canyon': 'far',
    'luminous-caverns': 'far',
    'forgotten-depths': 'far',
  })
  const chunksRef = useRef<Map<OceanBiomeId, OceanBiomeChunk>>(new Map())
  const [loadedChunks, setLoadedChunks] = useState<OceanBiomeChunk[]>([])
  const tickRef = useRef(0)

  useEffect(() => {
    const chunks = chunksRef.current
    return () => {
      for (const chunk of chunks.values()) disposeOceanBiomeChunk(chunk)
      chunks.clear()
      shared.seabedMat.dispose()
      shared.landmarkMat.dispose()
      shared.floraMat.dispose()
      shared.glowMat.dispose()
      shared.kelpGeo.dispose()
    }
  }, [shared])

  useFrame(({ camera }) => {
    // Gently brighten bioluminescent crystals and sanctuary orbs at depth.
    const biolum = air.uBiolum.value
    const pulse = 0.94 + 0.08 * Math.sin(air.uTime.value * 1.4)
    shared.glowMat.color.setScalar((0.88 + biolum * 0.42) * pulse)

    // Evaluate biome streaming at ~4 Hz so frame loop stays allocation-free.
    if (++tickRef.current < 15) return
    tickRef.current = 0

    // Overview postcards keep distant deep ocean unloaded so island startup stays lean.
    const look = useIslandStore.getState().mode === 'look'
    const cx = camera.position.x
    const cz = camera.position.z
    let changed = false

    for (const biome of OCEAN_BIOMES) {
      const prev = statesRef.current[biome.id]
      const next: StreamState = look && biome.id !== 'sunlit-reef'
        ? 'far'
        : nextOceanBiomeState(prev, biome, cx, cz)
      if (next !== prev) {
        statesRef.current[biome.id] = next
        changed = true
        if (next === 'loaded' && !chunksRef.current.has(biome.id)) {
          chunksRef.current.set(biome.id, buildOceanBiomeChunk(biome.id))
        } else if (next === 'far') {
          const old = chunksRef.current.get(biome.id)
          if (old) {
            disposeOceanBiomeChunk(old)
            chunksRef.current.delete(biome.id)
          }
        }
      }
    }

    if (changed) {
      setLoadedChunks([...chunksRef.current.values()])
    }
  })

  return (
    <group name="ocean-biomes">
      {loadedChunks.map((chunk) => (
        <group key={chunk.biomeId} name={`ocean-${chunk.biomeId}`}>
          <mesh geometry={chunk.seabed} material={shared.seabedMat} receiveShadow />
          <mesh geometry={chunk.landmarks} material={shared.landmarkMat} receiveShadow />
          {!lowQuality && chunk.flora && <mesh geometry={chunk.flora} material={shared.floraMat} />}
          {chunk.glow && <mesh geometry={chunk.glow} material={shared.glowMat} />}
          {chunk.kelp.length > 0 && (
            <InstancedKelp
              kelp={chunk.kelp}
              geo={shared.kelpGeo}
              material={shared.floraMat}
              lowQuality={lowQuality}
            />
          )}
        </group>
      ))}
    </group>
  )
}
