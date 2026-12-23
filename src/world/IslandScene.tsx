import { Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor, PerspectiveCamera } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { setFill, setFlat, srgb } from '../lib/clay'
import { useDemoStore } from '../store/useDemoStore'
import { Berries } from './Berries'
import { Effects } from './Effects'
import { Explorer } from './Explorer'
import { Boat, Butterflies, Clouds, Lights, Pollen, Puffs, Stars, Sunbeams } from './Life'
import { Outfits } from './Outfits'
import { PALETTE, cloudMaterial, glowMaterial, islandClay, pondMaterial, seaMaterial, skyMaterial } from './materials'
import { useIslandStore } from './useIslandStore'
import { getWorld, type World } from './world'

function Island({ world }: { world: World }) {
  const m = useMemo(() => {
    const solid = islandClay({ side: THREE.DoubleSide })
    const plain = islandClay()
    const foliage = islandClay({ foliage: true })
    const fluff = cloudMaterial(0.2)
    for (const { kind, mesh } of world.flocks) mesh.material = kind === 'cloudStep' ? fluff : mesh.userData.foliage ? foliage : plain
    world.lampSolid.material = plain
    world.lampGlow.material = glowMaterial('#FFD488', 1.2)
    return {
      solid,
      top: islandClay({ map: world.painted.texture, yields: false }),
      edge: islandClay({ yields: false }),
      glow: glowMaterial('#FFCF7D', 1.22),
      sea: seaMaterial(),
      pond: pondMaterial(),
      sky: skyMaterial(),
      signs: new THREE.MeshLambertMaterial({ map: world.signs.texture, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }),
    }
  }, [world])
  // Grass and clover are thinner than a pixel from across the island, so only the near patches are drawn.
  const tufts = useMemo(() => {
    const list = world.flocks.filter(({ kind }) => /^(grass|clover|dune)/.test(kind)).map(({ mesh }) => mesh)
    for (const mesh of list) mesh.computeBoundingSphere()
    return list
  }, [world])
  useFrame(({ camera }) => {
    for (const mesh of tufts) {
      const s = mesh.boundingSphere!
      mesh.visible = camera.position.distanceTo(s.center) - s.radius < 70
    }
  })
  return (
    <group>
      <mesh material={m.sky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[400, 32, 20]} />
      </mesh>
      <mesh material={m.sea} rotation-x={-Math.PI / 2} position-y={0}>
        <circleGeometry args={[900, 64]} />
      </mesh>
      <mesh geometry={world.top} material={m.top} receiveShadow castShadow />
      <mesh geometry={world.edge} material={m.edge} receiveShadow />
      <mesh geometry={world.water.geometry} material={m.pond} />
      {world.furniture.solids.map((g) => (
        <mesh key={g.uuid} geometry={g} material={m.solid} castShadow receiveShadow />
      ))}
      <mesh geometry={world.furniture.glow} material={m.glow} />
      {world.signs.parts.map((g, i) => (
        <mesh key={i} geometry={g} material={m.signs} />
      ))}
      {world.flocks.map(({ mesh }) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={world.lampSolid} />
      <primitive object={world.lampGlow} />
    </group>
  )
}

/** Low-end touch devices need a much lighter renderer: no MSAA bloom, PCF instead of VSM. */
const isPhone = () => window.matchMedia('(max-width: 900px), (pointer: coarse)').matches

/** Low, warm sun. The island never moves, so its shadow map is drawn once and kept. */
function Sun({ phone }: { phone: boolean }) {
  const light = useRef<THREE.DirectionalLight>(null)
  const small = useThree((s) => s.size.width < 900)
  const mapSize: [number, number] = phone ? [1024, 1024] : small ? [2048, 2048] : [4096, 4096]
  useEffect(() => {
    const s = light.current?.shadow
    if (!s) return
    s.autoUpdate = false
    s.needsUpdate = true
  }, [])
  return (
    <>
      <hemisphereLight args={['#EAF3FF', '#F6E2C4', 1.86]} />
      <directionalLight
        ref={light}
        position={[-46, 62, 50]}
        color="#FFF0D0"
        intensity={1.85}
        castShadow
        shadow-mapSize={mapSize}
        shadow-radius={phone ? 2 : 5}
        shadow-blurSamples={phone ? 8 : 14}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
        shadow-intensity={0.52}
      >
        <orthographicCamera attach="shadow-camera" args={[-66, 66, 60, -60, 10, 190]} />
      </directionalLight>
    </>
  )
}

function Handle({ onLost }: { onLost?: () => void }) {
  const get = useThree((s) => s.get)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __three: get })
  }, [get])
  useEffect(() => {
    const el = gl.domElement
    const lost = (ev: Event) => {
      ev.preventDefault()
      onLost?.()
    }
    el.addEventListener('webglcontextlost', lost)
    return () => el.removeEventListener('webglcontextlost', lost)
  }, [gl, onLost])
  return null
}

export default function IslandScene({ onLost }: { onLost?: () => void }) {
  const world = getWorld()
  const phone = useMemo(isPhone, [])
  // Sharp by default; steps down on machines that cannot keep up.
  const [sharp, setSharp] = useState(phone ? 1.15 : 1.75)
  useEffect(() => {
    // Leave the character sheet's inspection modes behind.
    setFlat(0)
    setFill(0.24)
    useDemoStore.setState({ renderMode: 'shaded', pinnedPart: null, hoveredPart: null, expression: 'Neutral' })
    useIslandStore.getState().setReady()
    return () => setFill(0)
  }, [])
  return (
    <Canvas
      flat
      dpr={[phone ? 0.75 : 1, sharp]}
      shadows={phone ? { type: THREE.PCFSoftShadowMap } : { type: THREE.VSMShadowMap }}
      gl={{
        antialias: false,
        // 'high-performance' can fail to bind a context on some Adreno GPUs (Chrome Android).
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
        toneMapping: THREE.NoToneMapping,
        outputColorSpace: THREE.SRGBColorSpace,
      }}
      className="!fixed inset-0 touch-none"
      aria-label="Mochi's Little World, a small island in 3D. Drag to look around, scroll to zoom."
    >
      <fog attach="fog" args={[srgb(PALETTE.haze), 95, 360]} />
      <PerspectiveCamera makeDefault fov={36} near={0.3} far={900} />
      <Handle onLost={onLost} />
      <Sun phone={phone} />
      <Island world={world} />
      <Lights world={world} phone={phone} />
      <Clouds />
      <Puffs splash={world.water.splash} />
      <Boat />
      <Stars />
      <Butterflies />
      <Pollen />
      <Sunbeams />
      <Berries />
      <Outfits />
      <Effects />
      <Suspense fallback={null}>
        <Explorer solids={world.solids} />
      </Suspense>
      <PerformanceMonitor
        flipflops={3}
        onChange={({ factor }) => setSharp(phone ? Math.min(1.15, 0.7 + 0.45 * factor) : 1 + 0.75 * factor)}
        onFallback={() => setSharp(phone ? 0.75 : 1)}
        factor={1}
      />
      {!phone && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1.03} luminanceSmoothing={0.1} intensity={0.5} radius={0.6} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
