import { useEffect, useMemo } from 'react'
import * as THREE from 'three'
import { useQualityStore } from '../quality/store'
import { islandClay } from './materials'
import { buildUnderwaterGeometries } from './underwater'

/**
 * Lightweight merged underwater environments across all five water bodies
 * (Lagoon sunken rowboat & pearl bed, Pond frog-hole nook, Crystal Creek
 * glowing shards, Sea Edge shells/starfish, Hidden Blue submerged passage).
 *
 * Uses only 3 draw calls total (landmarks, swaying flora, luminous accents).
 * On Low quality, primary landmarks and glowing accents stay fully visible so
 * underwater identity and gameplay remain intact.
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
    </group>
  )
}
