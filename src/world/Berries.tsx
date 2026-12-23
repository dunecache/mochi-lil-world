import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { advanceBerryField } from '../game/berries'
import { BERRY_SPOTS, berries, berryY } from './berries'
import { strawberry } from './flora'
import { fx } from './fx'
import { islandClay } from './materials'

const { damp } = THREE.MathUtils

/** The ten pickable strawberries: ripe ones bob and turn above the beds, picked ones vanish until they regrow. */
export function Berries() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => strawberry(), [])
  const material = useMemo(() => islandClay({ foliage: true, yields: false }), [])
  const grow = useRef(BERRY_SPOTS.map(() => 1))
  const time = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const t = (time.current += dt)
    for (const i of advanceBerryField(berries, Math.max(rawDelta, 0))) {
      const s = BERRY_SPOTS[i]
      fx.emit({ kind: 'sparkle', x: s.x, y: berryY(s.x, s.z) + 0.25, z: s.z, count: 4 })
    }
    const inst = mesh.current
    if (!inst) return
    BERRY_SPOTS.forEach((spot, i) => {
      const ripe = berries.ripe[i]
      const g = (grow.current[i] = damp(grow.current[i], ripe ? 1 : 0, ripe ? 6.5 : 17, dt))
      const size = Math.max(0.0001, 0.92 * g * (1 + 0.16 * Math.sin(Math.min(g, 1) * Math.PI)))
      dummy.position.set(spot.x, berryY(spot.x, spot.z) + Math.sin(t * 1.75 + i * 1.3) * 0.11 * g, spot.z)
      dummy.rotation.set(0.05 * Math.sin(t * 1.1 + i), t * 0.85 + i * 1.7, 0)
      dummy.scale.setScalar(size)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
  })

  return <instancedMesh ref={mesh} args={[geometry, material, BERRY_SPOTS.length]} frustumCulled={false} receiveShadow />
}
