import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerformanceMonitor, PerspectiveCamera } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { NO_CONTACT_LAYER, setFill, setFlat, srgb } from '../lib/clay'
import { useDemoStore } from '../store/useDemoStore'
import { Berries } from './Berries'
import { Effects } from './Effects'
import { Explorer } from './Explorer'
import { Boat, Butterflies, Clouds, Lights, Pollen, Puffs, Stars, Sunbeams } from './Life'
import { Outfits } from './Outfits'
import { PALETTE, cloudMaterial, glowMaterial, islandClay, pondMaterial, seaMaterial, skyMaterial } from './materials'
import { useIslandStore } from './useIslandStore'
import { getWorld, type World } from './world'
import { StarWorld, Tactile } from './StarWorld'
import { starCount } from '../game/stars'
import { atmosphereFor } from './lighting'
import { useGameStore } from '../store'
import BeyondController from './beyond/BeyondController'
import UnderwaterWorld from './beyond/UnderwaterWorld'
import { useBeyondStore } from './beyond/store'
import { glCaps } from './glcaps'

/** The land world is hidden entirely while Mochi is diving, so the Hidden Blue stands alone. */
function LandGroup({ children }: { children: ReactNode }) {
  const ref = useRef<THREE.Group>(null)
  const underwater = useBeyondStore((s) => s.environment === 'underwater')
  useEffect(() => {
    if (ref.current) ref.current.visible = !underwater
  }, [underwater])
  return <group ref={ref}>{children}</group>
}

function createView(world: World) {
  const solid = islandClay({ side: THREE.DoubleSide })
  const plain = islandClay()
  const foliage = islandClay({ foliage: true })
  const view = {
    solid,
    plain,
    foliage,
    top: islandClay({ map: world.painted.texture, yields: false }),
    edge: islandClay({ yields: false }),
    glow: glowMaterial('#FFCF7D', 1.22),
    lampGlow: glowMaterial('#FFD488', 1.25),
    sea: seaMaterial(),
    pond: pondMaterial(),
    sky: skyMaterial(),
    cloud: cloudMaterial(0.4),
    signs: new THREE.MeshLambertMaterial({ map: world.signs.texture, transparent: true, polygonOffset: true, polygonOffsetFactor: -1 }),
  }
  for (const { kind, mesh } of world.flocks) mesh.material = kind === 'cloudStep' ? view.cloud : mesh.userData.foliage ? foliage : plain
  world.lampSolid.material = plain
  world.lampGlow.material = view.lampGlow
  return view
}

type View = ReturnType<typeof createView>

function Island({ world, view }: { world: World; view: View }) {
  const m = view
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

/** Smoothly warms the whole palette from morning through golden hour to dusk. */
function Climate({ view, sun, hemi }: { view: View; sun: RefObject<THREE.DirectionalLight | null>; hemi: RefObject<THREE.HemisphereLight | null> }) {
  const scene = useThree((s) => s.scene)
  const warm = useRef(0)
  const applied = useRef(-1)
  const c = useMemo(() => new THREE.Color(), [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20)
    const target = starCount(useGameStore.getState().stars)
    warm.current = THREE.MathUtils.damp(warm.current, target, 0.45, dt)
    if (applied.current >= 0 && Math.abs(warm.current - applied.current) < 0.002) return
    applied.current = warm.current
    const a = atmosphereFor(warm.current)
    const sky = view.sky as THREE.ShaderMaterial
    sky.uniforms.uTop.value.setStyle(a.top, THREE.SRGBColorSpace)
    sky.uniforms.uMid.value.setStyle(a.mid, THREE.SRGBColorSpace)
    sky.uniforms.uLow.value.setStyle(a.low, THREE.SRGBColorSpace)
    sky.uniforms.uHaze.value.setStyle(a.haze, THREE.SRGBColorSpace)
    const sea = view.sea as THREE.ShaderMaterial
    sea.uniforms.uDeep.value.setStyle(a.deep, THREE.SRGBColorSpace)
    sea.uniforms.uMid.value.setStyle(a.water, THREE.SRGBColorSpace)
    sea.uniforms.uShallow.value.setStyle(a.shallow, THREE.SRGBColorSpace)
    sea.uniforms.uHaze.value.setStyle(a.haze, THREE.SRGBColorSpace)
    const pond = view.pond as THREE.ShaderMaterial
    pond.uniforms.uMid.value.setStyle(a.pond, THREE.SRGBColorSpace)
    pond.uniforms.uLight.value.setStyle(a.pondLight, THREE.SRGBColorSpace)
    pond.uniforms.uHaze.value.setStyle(a.haze, THREE.SRGBColorSpace)
    const cloud = view.cloud as THREE.ShaderMaterial
    cloud.uniforms.uSun.value.setStyle(a.cloudSun, THREE.SRGBColorSpace)
    cloud.uniforms.uShade.value.setStyle(a.cloudShade, THREE.SRGBColorSpace)
    cloud.uniforms.uHaze.value.setStyle(a.haze, THREE.SRGBColorSpace)
    if (scene.fog instanceof THREE.Fog) scene.fog.color.setStyle(a.fog, THREE.SRGBColorSpace)
    c.setStyle(a.glow, THREE.SRGBColorSpace).multiplyScalar(1.22 + 0.28 * (warm.current / 6))
    view.glow.color.copy(c)
    c.setStyle(a.lamp, THREE.SRGBColorSpace).multiplyScalar(a.lampPower)
    view.lampGlow.color.copy(c)
    if (sun.current) {
      sun.current.color.setStyle(a.sun, THREE.SRGBColorSpace)
      sun.current.intensity = a.sunIntensity
    }
    if (hemi.current) {
      hemi.current.color.setStyle(a.hemiSky, THREE.SRGBColorSpace)
      hemi.current.groundColor.setStyle(a.hemiGround, THREE.SRGBColorSpace)
      hemi.current.intensity = a.hemiIntensity
    }
  })
  return null
}

/** Low-end touch devices need a much lighter renderer: no MSAA bloom, PCF instead of VSM. */
const isPhone = () => window.matchMedia('(max-width: 900px), (pointer: coarse)').matches

/**
 * The light pipeline (no Bloom composer, PCFSoft shadows, capped DPR) is for
 * environments that choke on — or cannot run — the full-quality one:
 * software renderers (SwiftShader / llvmpipe — headless browsers, previews,
 * VMs, hardware acceleration off), very weak devices (<=2 GB RAM or <=2
 * cores), and WebGL 1-only setups. GL facts come from the shared one-time
 * probe in glcaps.ts so context-starved previews aren't over-probed.
 */
const isWeakDevice = () => {
  try {
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    return (mem !== undefined && mem <= 2) || navigator.hardwareConcurrency <= 2
  } catch {
    return false
  }
}

/** Low, warm sun. The island never moves, so its shadow map is drawn once and kept. */
function Sun({
  phone,
  light,
  sun,
  hemi,
}: {
  phone: boolean
  light: boolean
  sun: RefObject<THREE.DirectionalLight | null>
  hemi: RefObject<THREE.HemisphereLight | null>
}) {
  const small = useThree((s) => s.size.width < 900)
  // The shadow map is drawn once and kept, so light-pipeline desktops (WebGL 1 /
  // software) can afford 2048 — 1024 PCFSoft goes visibly blocky.
  const mapSize: [number, number] = phone ? [1024, 1024] : light || small ? [2048, 2048] : [4096, 4096]
  useEffect(() => {
    const s = sun.current?.shadow
    if (!s) return
    s.autoUpdate = false
    s.needsUpdate = true
  }, [sun])
  return (
    <>
      <hemisphereLight ref={hemi} args={['#EAF3FF', '#F6E2C4', 1.86]} />
      <directionalLight
        ref={sun}
        position={[-46, 62, 50]}
        color="#FFF0D0"
        intensity={1.85}
        castShadow
        shadow-mapSize={mapSize}
        shadow-radius={phone || light ? 2 : 5}
        shadow-blurSamples={phone || light ? 8 : 14}
        shadow-bias={-0.0004}
        shadow-normalBias={0.06}
        shadow-intensity={0.52}
      >
        <orthographicCamera attach="shadow-camera" args={[-66, 66, 60, -60, 10, 190]} />
      </directionalLight>
    </>
  )
}

/** Expression particles (hearts, z's, sparks) live on the no-contact layer. */
function Layers() {
  const camera = useThree((s) => s.camera)
  useLayoutEffect(() => {
    camera.layers.enable(NO_CONTACT_LAYER)
  }, [camera])
  return null
}

function Handle({ onLost }: { onLost?: () => void }) {
  const get = useThree((s) => s.get)
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __three: get })
  }, [get])
  useEffect(() => {
    const el = gl.domElement
    // A lost context is often transient (tab backgrounded, GPU reset, preview iframe).
    // Don't fail instantly — wait to see whether three restores it first.
    let timer: ReturnType<typeof setTimeout> | undefined
    const lost = (ev: Event) => {
      ev.preventDefault()
      timer = setTimeout(() => onLost?.(), 4000)
    }
    const restored = () => {
      if (timer) clearTimeout(timer)
    }
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', restored)
    return () => {
      if (timer) clearTimeout(timer)
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', restored)
    }
  }, [gl, onLost])
  return null
}

export default function IslandScene({ onLost }: { onLost?: () => void }) {
  const world = getWorld()
  const view = useMemo(() => createView(world), [world])
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const phone = useMemo(isPhone, [])
  const caps = useMemo(() => glCaps(), [])
  const weak = useMemo(() => isWeakDevice(), [])
  // Phones, software renderers, weak devices and WebGL 1-only setups share the light pipeline.
  // ?static / ?obscura: render on demand only (keeps the helper's CPU budget);
  // ?lite: force the light pipeline (useful for headless diagnostics).
  const urlParams = useMemo(() => new URLSearchParams(window.location.search), [])
  const demandFrames = urlParams.has('static') || urlParams.has('obscura')
  const forceLite = urlParams.has('lite')
  const light = phone || caps.webgl1Only || caps.software || weak || forceLite
  // Subset software WebGL 1 stacks (Obscura preview helper et al.) may not carry
  // shadow-map samplers at all — rendering with shadows off beats rendering black.
  const shadowless = caps.webgl1Only && caps.software
  // Sharp by default; steps down on machines that cannot keep up.
  const [sharp, setSharp] = useState(light ? 1.15 : 1.75)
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
      frameloop={demandFrames ? 'demand' : 'always'}
      dpr={[light ? 0.6 : 1, sharp]}
      shadows={shadowless ? false : light ? { type: THREE.PCFSoftShadowMap } : { type: THREE.VSMShadowMap }}
      gl={{
        // No MSAA composer in the light pipeline — drawing-buffer AA there
        // (WebGL 1 / software renderers) avoids severe aliasing shimmer.
        antialias: caps.webgl1Only || caps.software,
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
      <Layers />
      <Handle onLost={onLost} />
      <Sun phone={phone} light={light} sun={sun} hemi={hemi} />
      <Climate view={view} sun={sun} hemi={hemi} />
      <LandGroup>
        <Island world={world} view={view} />
        <Lights world={world} phone={light} />
        <Clouds material={view.cloud} />
        <Puffs splash={world.water.splash} />
        <Boat />
        <Stars />
        <Butterflies />
        <Pollen />
        <Sunbeams />
        <Berries />
        <Outfits />
        <StarWorld />
        <Tactile />
        <Suspense fallback={null}>
          <Explorer solids={world.solids} />
        </Suspense>
      </LandGroup>
      <Effects />
      <BeyondController />
      <UnderwaterWorld />
      <PerformanceMonitor
        flipflops={3}
        onChange={({ factor }) => setSharp(light ? Math.min(1.15, 0.7 + 0.45 * factor) : 1 + 0.75 * factor)}
        onFallback={() => setSharp(light ? 0.6 : 1)}
        factor={1}
      />
      {!light && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1.03} luminanceSmoothing={0.1} intensity={0.5} radius={0.6} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
