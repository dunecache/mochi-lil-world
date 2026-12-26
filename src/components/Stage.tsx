import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { PARTS, STUDIO_CREAM } from '../data/palette'
import { createClay, getFlat, NO_CONTACT_LAYER, srgb } from '../lib/clay'
import { selectFocus, useDemoStore } from '../store/useDemoStore'

const { damp } = THREE.MathUtils

const MUSHROOM = `${import.meta.env.BASE_URL}models/mushroom.glb`
const TREE = `${import.meta.env.BASE_URL}models/tree.glb`
const STRAWBERRY = `${import.meta.env.BASE_URL}models/strawberry.glb`
const HOUSE = `${import.meta.env.BASE_URL}models/house.glb`

/** Seamless cream floor. The background is the exact studio hex, so the floor only carries shadow. */
function Floor() {
  const shadow = useRef<THREE.ShadowMaterial>(null)
  const contact = useRef<THREE.Group>(null)
  // The effect composer switches autoClear off for the whole renderer, which would make
  // ContactShadows paint over its previous frame for ever. Turn it back on before it runs.
  useFrame(({ gl }) => {
    gl.autoClear = true
  }, -1)
  useFrame(() => {
    const lit = 1 - getFlat()
    if (shadow.current) shadow.current.opacity = 0.15 * lit
    if (contact.current) contact.current.visible = lit > 0.5
  })
  return (
    <group>
      <mesh rotation-x={-Math.PI / 2} position-y={0.004} receiveShadow raycast={() => null}>
        <planeGeometry args={[30, 30]} />
        <shadowMaterial ref={shadow} color="#7A4A2E" opacity={0.15} transparent />
      </mesh>
      <group ref={contact}>
        {/* The blur pass draws a quad at y = 0, so `near` has to reach just below the raised plane. */}
        <ContactShadows position={[0, 0.006, 0]} scale={4.2} near={-0.02} far={0.5} blur={2.2} opacity={0.55} resolution={512} color="#3A2114" />
      </group>
    </group>
  )
}

const FLOWER_SPOTS: [number, number, number][] = [
  [-1.75, 0.4, 0], [-2.3, -0.7, 1], [1.95, -0.2, 1], [2.5, 0.7, 0], [-1.3, -1.8, 1], [1.2, -2.1, 0], [0.3, -2.6, 1],
  [-2.9, 0.9, 1], [-0.9, 2.0, 0], [1.5, 1.9, 1], [2.9, -1.5, 0], [-3.3, -1.7, 0], [0.4, 2.8, 1], [-2.1, 2.1, 0],
]
const TUFT_COUNT = 90

/** Stylised hill: sky, grass and pond in the sheet's environment colours. */
function Meadow() {
  const group = useRef<THREE.Group>(null)
  const { grass, tuft, water, petal, white, centre, stem, cloud, all } = useMemo(() => {
    const m = {
      grass: createClay({ hex: PARTS.grass.hex, wrap: 0.8 }),
      tuft: createClay({ hex: PARTS.grass.hex, wrap: 1, side: THREE.DoubleSide }),
      water: createClay({ hex: PARTS.water.hex, roughness: 0.35, wrap: 0.9 }),
      petal: createClay({ hex: '#F9C3CB', wrap: 0.9 }),
      white: createClay({ hex: '#FFF6EC', wrap: 0.9 }),
      centre: createClay({ hex: '#F6CC72', wrap: 0.9 }),
      stem: createClay({ hex: '#A6D488', wrap: 0.9 }),
      cloud: createClay({ hex: '#FFFFFF', wrap: 1, emissive: '#FFFFFF', emissiveIntensity: 0.12 }),
    }
    m.grass.name = 'Grass'
    m.tuft.name = 'Grass'
    m.water.name = 'Water'
    return { ...m, all: Object.values(m) }
  }, [])

  const ground = useMemo(() => {
    // Flat where Mochi stands, rolling away towards the rim.
    const g = new THREE.RingGeometry(0.001, 16, 96, 48)
    g.rotateX(-Math.PI / 2)
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const z = p.getZ(i)
      const r = Math.hypot(x, z)
      const away = THREE.MathUtils.smoothstep(r, 3.4, 8)
      p.setY(i, away * (Math.sin(x * 0.55 + 1) * 0.35 + Math.cos(z * 0.6) * 0.3) - Math.max(r - 6, 0) ** 1.6 * 0.09 - 0.002)
    }
    g.computeVertexNormals()
    return g
  }, [])

  const tufts = useRef<THREE.InstancedMesh>(null)
  const blade = useMemo(() => {
    const g = new THREE.ConeGeometry(0.028, 0.17, 5)
    g.translate(0, 0.08, 0)
    return g
  }, [])
  const setTufts = (m: THREE.InstancedMesh | null) => {
    tufts.current = m
    if (!m) return
    const o = new THREE.Object3D()
    for (let i = 0; i < TUFT_COUNT; i++) {
      // Golden-angle scatter, three blades to a tuft.
      const k = Math.floor(i / 3)
      const a = k * 2.39996
      const r = 1.25 + 0.42 * Math.sqrt(k) + (k % 4) * 0.06
      o.position.set(Math.cos(a) * r + ((i % 3) - 1) * 0.045, 0, Math.sin(a) * r)
      o.rotation.set(0.1, a, ((i % 3) - 1) * 0.42)
      o.scale.setScalar(0.75 + ((i * 7) % 5) * 0.12)
      o.updateMatrix()
      m.setMatrixAt(i, o.matrix)
    }
    m.instanceMatrix.needsUpdate = true
  }

  const petals = useMemo(() => Array.from({ length: 5 }, (_, i) => (i / 5) * Math.PI * 2), [])
  const amount = useRef(0)

  useEffect(() => {
    group.current?.traverse((o) => o.layers.set(NO_CONTACT_LAYER))
  }, [])

  useFrame(({ clock }, dt) => {
    const state = useDemoStore.getState()
    const focus = selectFocus(state)
    amount.current = damp(amount.current, state.stage === 'meadow' ? 1 : 0, 7, Math.min(dt, 0.05))
    const v = amount.current
    if (group.current) {
      group.current.visible = v > 0.01
      group.current.scale.set(Math.max(v, 0.001), Math.max(v, 0.001), Math.max(v, 0.001))
      const clouds = group.current.getObjectByName('clouds')
      if (clouds) clouds.rotation.y = clock.elapsedTime * 0.008
    }
    for (const m of all) {
      const lit = !focus || (PARTS[focus].materials as readonly string[]).includes(m.name)
      m.userData.fade.value = damp(m.userData.fade.value, lit ? 0 : 0.85, 12, dt)
    }
  })

  return (
    <group ref={group} visible={false}>
      <mesh geometry={ground} material={grass} />
      <instancedMesh ref={setTufts} args={[blade, tuft, TUFT_COUNT]} />
      <mesh material={water} rotation-x={-Math.PI / 2} position={[2.7, 0.012, -2.9]} scale={[1.5, 0.95, 1]}>
        <circleGeometry args={[1, 56]} />
      </mesh>
      <mesh material={white} rotation-x={-Math.PI / 2} position={[2.7, 0.008, -2.9]} scale={[1.58, 1.02, 1]}>
        <circleGeometry args={[1, 56]} />
      </mesh>
      {FLOWER_SPOTS.map(([x, z, tone], i) => (
        <group key={i} position={[x, 0, z]} rotation={[0, i * 1.3, 0]} scale={0.85 + (i % 3) * 0.16}>
          <mesh material={stem} position-y={0.12}>
            <cylinderGeometry args={[0.012, 0.016, 0.26, 6]} />
          </mesh>
          <group position-y={0.27} rotation-x={0.55}>
            {petals.map((a) => (
              <mesh key={a} material={tone ? petal : white} position={[Math.cos(a) * 0.068, 0, Math.sin(a) * 0.068]} scale={[1, 0.42, 1]}>
                <sphereGeometry args={[0.056, 14, 10]} />
              </mesh>
            ))}
            <mesh material={centre} position-y={0.014} scale={[1, 0.6, 1]}>
              <sphereGeometry args={[0.036, 14, 10]} />
            </mesh>
          </group>
        </group>
      ))}
      <group name="clouds">
        {[0.4, 1.5, 2.5, 3.6, 4.7, 5.6].map((a, i) => (
          <group key={a} position={[Math.sin(a) * 12, 2.7 + (i % 3) * 0.8, Math.cos(a) * 12]} rotation-y={a} scale={0.8 + (i % 2) * 0.35}>
            {[[-1, 0, 0.55], [-0.3, 0.28, 0.78], [0.5, 0.14, 0.68], [1.15, -0.05, 0.45]].map(([x, y, r]) => (
              <mesh key={x} material={cloud} position={[x, y, 0]} scale={[r, r * 0.8, r * 0.6]}>
                <sphereGeometry args={[1, 24, 16]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </group>
  )
}

const CREAM = srgb(STUDIO_CREAM)
const SKY = srgb(PARTS.sky.hex)
const GHOST = srgb('#F1E6D6')

function Backdrop() {
  const scene = useThree((s) => s.scene)
  const colour = useMemo(() => CREAM.clone(), [])
  const goal = useMemo(() => new THREE.Color(), [])
  useFrame((_, dt) => {
    const state = useDemoStore.getState()
    const focus = selectFocus(state)
    const meadow = state.stage === 'meadow'
    goal.copy(meadow ? SKY : CREAM)
    if (meadow && focus && focus !== 'sky') goal.lerp(GHOST, 0.7)
    const k = 1 - Math.exp(-7 * Math.min(dt, 0.05))
    // Land exactly on the target so the studio cream is the real hex, not an asymptote.
    if (Math.abs(colour.r - goal.r) + Math.abs(colour.g - goal.g) + Math.abs(colour.b - goal.b) < 0.002) colour.copy(goal)
    else colour.lerp(goal, k)
    scene.background = colour
  })
  return null
}

export function Stage() {
  const mushroom = useGLTF(MUSHROOM)
  const tree = useGLTF(TREE)
  const strawberry = useGLTF(STRAWBERRY)
  const house = useGLTF(HOUSE)
  return (
    <>
      <Backdrop />
      <Meadow />
      <Floor />
      <primitive object={mushroom.scene} position={[3, 0, 2]} rotation={[0, 0.5, 0]} scale={0.6} />
      <primitive object={tree.scene} position={[-3, 0, 2]} rotation={[0, 0.5, 0]} scale={0.7} />
      <primitive object={strawberry.scene} position={[3, 0, -2]} rotation={[0, 0.5, 0]} scale={0.6} />
      <primitive object={house.scene} position={[-3, 0, -2]} rotation={[0, 0.5, 0]} scale={0.7} />
    </>
  )
}
