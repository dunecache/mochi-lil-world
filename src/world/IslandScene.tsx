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
 * Software renderers (SwiftShader / llvmpipe — headless browsers, previews, VMs,
 * machines with hardware acceleration off), very weak devices, and WebGL
 * 1-only environments choke on (or cannot run) the full-quality pipeline:
 * the 4096px VSM shadow map + multisampled Bloom can exhaust them and the
 * very first context is lost at startup ("Mochi's island couldn't start").
 * Detect them and use the light pipeline instead.
 */
const needsLightPipeline = () => {
  try {
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory
    if ((mem !== undefined && mem <= 2) || navigator.hardwareConcurrency <= 2) return true
  } catch {
    /* fall through to the renderer check */
  }
  try {
    const canvas = document.createElement('canvas')
    const gl2 = canvas.getContext('webgl2')
    const gl = gl2 || canvas.getContext('webgl')
    if (!gl) return false
    // WebGL 1-only environment: three r162 can render it, but the multisampled
    // Bloom composer and VSM shadows are WebGL 2 features — use the light
    // pipeline (PCFSoft, no composer, capped DPR).
    if (!gl2) {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      return true
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const renderer = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return /swiftshader|llvmpipe|softpipe|software|basic render|vmware|virgl/i.test(renderer)
  } catch {
    return false
  }
}

/** Low, warm sun. The island never moves, so its shadow map is drawn once and kept. */
function Sun({ phone, sun, hemi }: { phone: boolean; sun: RefObject<THREE.DirectionalLight | null>; hemi: RefObject<THREE.HemisphereLight | null> }) {
  const small = useThree((s) => s.size.width < 900)
  const mapSize: [number, number] = phone ? [1024, 1024] : small ? [2048, 2048] : [4096, 4096]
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
  // Software renderers / weak devices get the same light pipeline as phones.
  const light = phone || useMemo(needsLightPipeline, [])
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
      dpr={[light ? 0.75 : 1, sharp]}
      shadows={light ? { type: THREE.PCFSoftShadowMap } : { type: THREE.VSMShadowMap }}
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
      <Layers />
      <Handle onLost={onLost} />
      <Sun phone={light} sun={sun} hemi={hemi} />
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
        onFallback={() => setSharp(light ? 0.75 : 1)}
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
