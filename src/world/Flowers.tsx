import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { advanceFlowerField } from '../game/flowers'
import {
  FLOWER_KINDS,
  FLOWER_SPOTS,
  flowers,
  flowerY,
  type FlowerKind,
} from './flowers'
import { flowerGeometry } from './flowerModels'
import { fx } from './fx'
import { islandClay } from './materials'

const { damp } = THREE.MathUtils

/** Three blooms per clump, so a pickable patch reads as a little posy. */
const CLUSTER: readonly (readonly [number, number, number])[] = [
  [0, 0, 0.95],
  [0.17, -0.11, 0.82],
  [-0.15, 0.13, 0.8],
]

const GROUPS = FLOWER_KINDS.map((kind) => ({
  kind,
  spots: FLOWER_SPOTS.flatMap((spot, i) => (spot.kind === kind ? [{ spot, i }] : [])),
})).filter((g) => g.spots.length > 0)

/** Pickable wildflowers: clumps bob gently while ripe, vanish when picked, and regrow later. */
export function Flowers() {
  const refs = useRef<Partial<Record<FlowerKind, THREE.InstancedMesh | null>>>({})
  const geometries = useMemo(
    () =>
      Object.fromEntries(FLOWER_KINDS.map((kind) => [kind, flowerGeometry(kind)])) as Record<
        FlowerKind,
        THREE.BufferGeometry
      >,
    [],
  )
  const material = useMemo(() => islandClay({ foliage: true, yields: false }), [])
  const grow = useRef(FLOWER_SPOTS.map(() => 1))
  const time = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const t = (time.current += dt)
    for (const i of advanceFlowerField(flowers, Math.max(rawDelta, 0))) {
      const s = FLOWER_SPOTS[i]
      const y = flowerY(s.x, s.z)
      fx.emit({ kind: 'petal', x: s.x, y: y + 0.5, z: s.z, count: 3, power: 0.75 })
      fx.emit({ kind: 'sparkle', x: s.x, y: y + 0.35, z: s.z, count: 3, power: 0.8 })
    }
    for (const { kind, spots } of GROUPS) {
      const inst = refs.current[kind]
      if (!inst) continue
      spots.forEach(({ spot, i }, mi) => {
        const ripe = flowers.ripe[i]
        const g = (grow.current[i] = damp(grow.current[i], ripe ? 1 : 0, ripe ? 6 : 16, dt))
        CLUSTER.forEach(([ox, oz, s], ci) => {
          const idx = mi * CLUSTER.length + ci
          const pop = Math.max(0.0001, 0.95 * g * (1 + 0.18 * Math.sin(Math.min(g, 1) * Math.PI)) * s)
          const swayX = Math.sin(t * 1.5 + i * 1.7 + ci) * 0.035 * g
          const swayZ = Math.cos(t * 1.2 + i * 1.1 + ci * 0.8) * 0.03 * g
          dummy.position.set(spot.x + ox, flowerY(spot.x, spot.z), spot.z + oz)
          dummy.rotation.set(swayX, t * 0.22 + i * 1.3 + ci * 2.1, swayZ)
          dummy.scale.setScalar(pop)
          dummy.updateMatrix()
          inst.setMatrixAt(idx, dummy.matrix)
        })
      })
      inst.instanceMatrix.needsUpdate = true
    }
  })

  return (
    <>
      {GROUPS.map(({ kind, spots }) => (
        <instancedMesh
          key={kind}
          ref={(inst) => {
            refs.current[kind] = inst
          }}
          args={[geometries[kind], material, spots.length * CLUSTER.length]}
          frustumCulled={false}
          receiveShadow
        />
      ))}
    </>
  )
}
