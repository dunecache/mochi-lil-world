import { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import { useQualityStore } from '../quality/store'
import { acquireWebGL2Context, markSafeMode } from '../quality/manager'
import { lazy } from 'react'

const BloomEffect = lazy(() => import('./BloomEffect'))
import * as THREE from 'three'
import { NO_CONTACT_LAYER, setFill, setFlat, srgb } from '../lib/clay'
import { useDemoStore } from '../store/useDemoStore'
import { Berries } from './Berries'
import { Flowers } from './Flowers'
import { Creatures } from './Creatures'
import { Effects } from './Effects'
import { Explorer } from './Explorer'
import { Boat, Butterflies, Clouds, Lights, Pollen, Puffs, Stars, Sunbeams } from './Life'
import { Outfits } from './Outfits'
import { NIGHT, stepEnvironment, sunPose, tintForRegion } from '../game/environment'
import { PALETTE, air, cloudMaterial, glowMaterial, islandClay, pondMaterial, seaMaterial, skyMaterial } from './materials'
import { envLive, reducedMotion as calmMotion } from './envLive'
import { Rain } from './Rain'
import { JournalProbe } from './JournalProbe'
import { zoneById } from './layout'
import { nextStreamState, regionAt, regionsToLoad, type StreamState } from './regions'
import { live, useIslandStore } from './useIslandStore'
import { getWorld, type World } from './world'
import { StarWorld, Tactile } from './StarWorld'
import { OceanWorld } from './OceanWorld'
import { UnderwaterWorld } from './UnderwaterWorld'
import { starCount } from '../game/stars'
import { atmosphereFor } from './lighting'
import { useGameStore } from '../store'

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
    shroomGlow: glowMaterial('#8FE8D4', 1.15),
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

/**
 * The Whispering Meadow windmill sails: one small mesh turning with the
 * live wind (Phase 6 sim). Calm/reduced-motion settings slow it to a drift.
 */
/**
 * The First Tree's rope swing: a gentle pendulum that breathes with the
 * live wind. Reduced-motion settings still it to a near-standstill.
 */
function HollowSwing({ world, material }: { world: World; material: THREE.Material }) {
  const ref = useRef<THREE.Mesh>(null)
  const calm = useMemo(() => calmMotion(), [])
  useFrame((state) => {
    const mesh = ref.current
    if (!mesh) return
    const t = state.clock.elapsedTime
    const amp = (0.02 + envLive.state.wind * 0.045) * (calm ? 0.2 : 1)
    mesh.rotation.x = Math.sin(t * 0.85) * amp + Math.sin(t * 0.53 + 1.7) * amp * 0.5
  })
  return (
    <group position={world.swingPivot} rotation-y={world.swingYaw}>
      <mesh ref={ref} geometry={world.hollowSwing} material={material} castShadow />
    </group>
  )
}

function WindmillRotor({ world, material }: { world: World; material: THREE.Material }) {
  const ref = useRef<THREE.Mesh>(null)
  const spin = useRef(0)
  const calm = useMemo(() => calmMotion(), [])
  useFrame((_, delta) => {
    const mesh = ref.current
    if (!mesh) return
    const dt = Math.min(delta, 0.05)
    spin.current -= dt * (0.35 + envLive.state.wind * 1.5) * (calm ? 0.12 : 1)
    mesh.rotation.z = spin.current
  })
  return (
    <group position={world.windmillHub} rotation-y={world.windmillYaw}>
      <mesh ref={ref} geometry={world.windmillRotor} material={material} castShadow />
    </group>
  )
}

function Island({ world, view, tuftDistance }: { world: World; view: View; tuftDistance: number }) {
  const m = view
  const furnitureRefs = useRef(new Map<string, THREE.Mesh>())
  const streamStates = useRef(new Map<string, StreamState>())
  // Region streaming (walk mode only): far sector chunks and far furniture
  // lots are skipped. In postcard/overview mode everything is shown,
  // since the camera is meant to see the whole island. Grass/clover are
  // thinner than a pixel from across the island, so they use the short
  // quality-driven distance; everything else uses the region load radius.
  useMemo(() => {
    for (const { mesh } of world.flocks) mesh.computeBoundingSphere()
  }, [world])
  useFrame(({ camera }) => {
    const look = useIslandStore.getState().mode === 'look'
    for (const { kind, mesh } of world.flocks) {
      const s = mesh.boundingSphere!
      const limit = /^(grass|clover|dune)/.test(kind) ? tuftDistance : 115
      mesh.visible = look || camera.position.distanceTo(s.center) - s.radius < limit
    }
    for (const { zone, geometry } of world.furniture.solids) {
      const mesh = furnitureRefs.current.get(zone)
      if (!mesh) continue
      const at = zoneById[zone].view.look
      const d = Math.hypot(camera.position.x - at[0], camera.position.z - at[2])
      // Hysteresis: loads inside 90, unloads beyond 125, steady between —
      // no popping when the camera hovers at the boundary.
      const prev = streamStates.current.get(zone) ?? 'loaded'
      const state = nextStreamState(prev, d)
      streamStates.current.set(zone, state)
      mesh.visible = look || state === 'loaded'
      // GPU disposal on unload: furniture geometries are unique per zone,
      // so releasing their GL buffers while far frees real GPU memory.
      // Three re-uploads automatically from the retained CPU attributes
      // when the zone loads again — no rebuild hitch. (Flock geometries
      // are shared across chunks and are never disposed.)
      if (state === 'far' && prev === 'loaded' && !look) geometry.dispose()
    }
  })
  return (
    <group>
      <mesh material={m.sky} frustumCulled={false} renderOrder={-1}>
        <sphereGeometry args={[400, 32, 20]} />
      </mesh>
      <mesh material={m.sea} rotation-x={-Math.PI / 2} position-y={0} renderOrder={2}>
        <circleGeometry args={[900, 64]} />
      </mesh>
      <mesh geometry={world.top} material={m.top} receiveShadow castShadow />
      <mesh geometry={world.edge} material={m.edge} receiveShadow />
      <mesh geometry={world.seabed} material={m.edge} receiveShadow />
      <mesh geometry={world.water.geometry} material={m.pond} renderOrder={2} />
      <mesh geometry={world.creekWater} material={m.pond} renderOrder={2} />
      <mesh geometry={world.hiddenWater} material={m.pond} renderOrder={2} />
      <WindmillRotor world={world} material={m.solid} />
      <mesh geometry={world.glowGrove.stems} material={m.plain} />
      <mesh geometry={world.glowGrove.caps} material={m.shroomGlow} />
      <HollowSwing world={world} material={m.plain} />
      {world.furniture.solids.map(({ zone, geometry }) => (
        <mesh
          key={zone}
          geometry={geometry}
          material={m.solid}
          castShadow
          receiveShadow
          ref={(mesh) => {
            if (mesh) furnitureRefs.current.set(zone, mesh)
            else furnitureRefs.current.delete(zone)
          }}
        />
      ))}
      <mesh geometry={world.furniture.glow} material={m.glow} />
      <mesh geometry={world.signs.merged} material={m.signs} />
      {world.flocks.map(({ mesh }) => (
        <primitive key={mesh.uuid} object={mesh} />
      ))}
      <primitive object={world.lampSolid} />
      <primitive object={world.lampGlow} />
    </group>
  )
}

/**
 * Smoothly warms the whole palette from morning through golden hour to dusk,
 * and drives the day/night cycle + weather clock on top of it: the sun
 * travels across the sky, night blends every sky/water colour toward the
 * night palette, and wind feeds the shared foliage uniform.
 */
function Climate({ view, sun, hemi }: { view: View; sun: RefObject<THREE.DirectionalLight | null>; hemi: RefObject<THREE.HemisphereLight | null> }) {
  const scene = useThree((s) => s.scene)
  const warm = useRef(0)
  const applied = useRef(-1)
  const appliedDay = useRef(-1)
  const appliedDepth = useRef(-1)
  const lastSun = useRef(new THREE.Vector3(1e9, 0, 0))
  const c = useMemo(() => new THREE.Color(), [])
  const c2 = useMemo(() => new THREE.Vector3(), [])
  const night = useMemo(
    () => ({
      top: new THREE.Color().setStyle(NIGHT.top, THREE.SRGBColorSpace),
      mid: new THREE.Color().setStyle(NIGHT.mid, THREE.SRGBColorSpace),
      low: new THREE.Color().setStyle(NIGHT.low, THREE.SRGBColorSpace),
      fog: new THREE.Color().setStyle(NIGHT.fog, THREE.SRGBColorSpace),
      sun: new THREE.Color().setStyle(NIGHT.sun, THREE.SRGBColorSpace),
    }),
    [],
  )
  const tintCurrent = useMemo(() => new THREE.Color('#FFFFFF'), [])
  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20)
    const env = envLive.state
    stepEnvironment(env, dt, Math.random, { reducedMotion: calmMotion() })
    air.uWind.value = env.wind
    const target = starCount(useGameStore.getState().stars)
    warm.current = THREE.MathUtils.damp(warm.current, target, 0.45, dt)
    const pose = sunPose(env.dayT)
    const depthSun = air.uDepthSun.value
    if (
      applied.current >= 0 &&
      Math.abs(warm.current - applied.current) < 0.002 &&
      Math.abs(env.dayT - appliedDay.current) < 0.0004 &&
      Math.abs(depthSun - appliedDepth.current) < 0.005
    ) return
    applied.current = warm.current
    appliedDay.current = env.dayT
    appliedDepth.current = depthSun
    const n = pose.nightness
    const blend = (uniform: THREE.Color, day: string, nightColor: THREE.Color, k: number) => {
      uniform.setStyle(day, THREE.SRGBColorSpace)
      if (k > 0.001) uniform.lerp(nightColor, k)
    }
    const a = atmosphereFor(warm.current)
    const sky = view.sky as THREE.ShaderMaterial
    blend(sky.uniforms.uTop.value, a.top, night.top, n)
    blend(sky.uniforms.uMid.value, a.mid, night.mid, n)
    blend(sky.uniforms.uLow.value, a.low, night.low, n)
    blend(sky.uniforms.uHaze.value, a.haze, night.fog, n)
    const sea = view.sea as THREE.ShaderMaterial
    blend(sea.uniforms.uDeep.value, a.deep, night.top, n * 0.7)
    blend(sea.uniforms.uMid.value, a.water, night.mid, n * 0.6)
    blend(sea.uniforms.uShallow.value, a.shallow, night.low, n * 0.5)
    blend(sea.uniforms.uHaze.value, a.haze, night.fog, n)
    const pond = view.pond as THREE.ShaderMaterial
    blend(pond.uniforms.uMid.value, a.pond, night.mid, n * 0.6)
    blend(pond.uniforms.uLight.value, a.pondLight, night.low, n * 0.5)
    blend(pond.uniforms.uHaze.value, a.haze, night.fog, n)
    const cloud = view.cloud as THREE.ShaderMaterial
    blend(cloud.uniforms.uSun.value, a.cloudSun, night.low, n * 0.8)
    blend(cloud.uniforms.uShade.value, a.cloudShade, night.mid, n * 0.8)
    blend(cloud.uniforms.uHaze.value, a.haze, night.fog, n)
    blend(air.aboveFog, a.fog, night.fog, n)
    // Region atmosphere: lend the current region's tint to fog and haze.
    const tintHex = tintForRegion(regionAt(live.x, live.z)?.id)
    if (tintHex) {
      tintCurrent.lerp(c.setStyle(tintHex, THREE.SRGBColorSpace), 0.08)
      air.aboveFog.lerp(tintCurrent, 0.18)
      sky.uniforms.uHaze.value.lerp(tintCurrent, 0.12)
    }
    if (scene.fog instanceof THREE.Fog && air.uUnderwater.value < 0.01) {
      scene.fog.color.copy(air.aboveFog)
    }
    c.setStyle(a.glow, THREE.SRGBColorSpace).multiplyScalar(1.22 + 0.28 * (warm.current / 6))
    view.glow.color.copy(c)
    c.setStyle(a.lamp, THREE.SRGBColorSpace).multiplyScalar(a.lampPower * (1 + n * 0.9))
    view.lampGlow.color.copy(c)
    if (sun.current) {
      blend(sun.current.color, a.sun, night.sun, n)
      const uw = air.uUnderwater.value
      const dayLight = Math.max(1 - n * 0.82, uw * 0.58)
      sun.current.intensity = a.sunIntensity * dayLight * depthSun
      const el = Math.max(pose.elevation, -0.18)
      const dir = c2.set(Math.cos(el) * Math.sin(pose.azimuth), Math.max(Math.sin(el), 0.06) + 0.35, Math.cos(el) * Math.cos(pose.azimuth))
      sun.current.position.copy(dir.multiplyScalar(75))
      // The shadow map is kept static between refreshes; re-render it only
      // once the sun has visibly moved.
      if (sun.current.castShadow && lastSun.current.distanceTo(sun.current.position) > 2) {
        lastSun.current.copy(sun.current.position)
        if (sun.current.shadow) sun.current.shadow.needsUpdate = true
      }
    }
    if (hemi.current) {
      hemi.current.color.setStyle(a.hemiSky, THREE.SRGBColorSpace)
      hemi.current.groundColor.setStyle(a.hemiGround, THREE.SRGBColorSpace)
      const uw = air.uUnderwater.value
      if (uw > 0.01) {
        hemi.current.color.lerp(air.uUnderwaterColor.value, uw * 0.38)
        hemi.current.groundColor.lerp(air.uUnderwaterColor.value, uw * 0.28)
      }
      hemi.current.intensity = a.hemiIntensity * Math.max(1 - n * 0.45, uw * 0.82) * (0.76 + 0.24 * depthSun)
    }
  })
  return null
}

/** Low-end touch devices need a much lighter renderer: no MSAA bloom, PCF instead of VSM. */
const isPhone = () => window.matchMedia('(max-width: 900px), (pointer: coarse)').matches

/** Low, warm sun. The island never moves, so its shadow map is drawn once and kept. */
function Sun({ phone, sun, hemi, shadowsOn, shadowMapSize }: { phone: boolean; sun: RefObject<THREE.DirectionalLight | null>; hemi: RefObject<THREE.HemisphereLight | null>; shadowsOn: boolean; shadowMapSize: number }) {
  const mapSize: [number, number] = [shadowMapSize, shadowMapSize]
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
        castShadow={shadowsOn}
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
    let reloading = false
    const lost = (ev: Event) => {
      ev.preventDefault()
      onLost?.()
    }
    // A restored context cannot be trusted to have its GPU resources back in
    // R3F; reload cleanly instead of presenting a broken scene as recovered.
    const restored = () => {
      if (reloading) return
      reloading = true
      // Reload into lightweight mode: whatever killed the context the first
      // time is likely still true, and a plain reload could loop on it.
      markSafeMode(globalThis)
      const url = new URL(window.location.href)
      url.searchParams.set('safe', '1')
      window.setTimeout(() => window.location.assign(url.toString()), 300)
    }
    el.addEventListener('webglcontextlost', lost)
    el.addEventListener('webglcontextrestored', restored)
    return () => {
      el.removeEventListener('webglcontextlost', lost)
      el.removeEventListener('webglcontextrestored', restored)
    }
  }, [gl, onLost])
  return null
}

/** Feeds frame times + renderer counters to the quality governor (no React state per frame). */
function QualityProbe() {
  const sampleFrame = useQualityStore((s) => s.sampleFrame)
  const last = useRef(0)
  const regions = useRef(0)
  const frames = useRef(0)
  useFrame(({ gl }) => {
    const now = performance.now()
    const dtMs = last.current > 0 ? now - last.current : 16.7
    last.current = now
    // regionsToLoad allocates; the published stats only refresh twice a
    // second, so recompute the count about once a second, not per frame.
    if (++frames.current >= 60) {
      frames.current = 0
      regions.current = regionsToLoad(live.x, live.z).length
    }
    const info = gl.info.render
    sampleFrame(dtMs, now, info.calls, info.triangles, regions.current)
  })
  return null
}

export default function IslandScene({ onLost, onStarted }: { onLost?: () => void; onStarted?: () => void }) {
  const world = getWorld()
  const view = useMemo(() => createView(world), [world])
  const sun = useRef<THREE.DirectionalLight>(null)
  const hemi = useRef<THREE.HemisphereLight>(null)
  const phone = useMemo(isPhone, [])
  const profile = useQualityStore((s) => s.profile)
  const paused = useIslandStore((s) => s.paused)
  useEffect(() => {
    // Leave the character sheet's inspection modes behind.
    setFlat(0)
    setFill(0.24)
    useDemoStore.setState({ renderMode: 'shaded', pinnedPart: null, hoveredPart: null, expression: 'Neutral' })
    useIslandStore.getState().setReady()
    return () => setFill(0)
  }, [])
  const createRenderer = useCallback((defaults: { canvas: unknown }) => {
    const canvas = defaults.canvas as HTMLCanvasElement
    const context = acquireWebGL2Context(canvas)
    const renderer = new THREE.WebGLRenderer({
      canvas,
      context,
      alpha: false,
      depth: true,
      stencil: false,
      antialias: false,
      // 'high-performance' can fail to bind a context on some Adreno GPUs (Chrome Android).
      powerPreference: 'default',
      failIfMajorPerformanceCaveat: false,
    })
    renderer.toneMapping = THREE.NoToneMapping
    renderer.outputColorSpace = THREE.SRGBColorSpace
    onStarted?.()
    return renderer
  }, [onStarted])
  return (
    <Canvas
      flat
      frameloop={paused ? 'never' : 'always'}
      dpr={[...profile.dpr]}
      shadows={phone ? { type: THREE.PCFSoftShadowMap } : { type: THREE.VSMShadowMap }}
      gl={createRenderer}
      className="!fixed inset-0 touch-none"
      aria-label="Mochi's Little World, a small island in 3D. Drag to look around, scroll to zoom."
    >
      <fog attach="fog" args={[srgb(PALETTE.haze), 95, 360]} />
      <PerspectiveCamera makeDefault fov={36} near={0.3} far={900} />
      <Layers />
      <Handle onLost={onLost} />
      <Sun phone={phone} sun={sun} hemi={hemi} shadowsOn={profile.shadows} shadowMapSize={profile.shadowMapSize} />
      <Climate view={view} sun={sun} hemi={hemi} />
      <QualityProbe />
      <JournalProbe />
      <Island world={world} view={view} tuftDistance={profile.tuftDistance} />
      <UnderwaterWorld />
      <OceanWorld />
      <Lights world={world} phone={phone} />
      <Clouds material={view.cloud} />
      <Puffs splash={world.water.splash} />
      <Boat />
      <Stars />
      <Butterflies />
      {profile.pollen && <Pollen />}
      <Sunbeams />
      <Berries />
      <Flowers />
      <Rain />
      <Creatures />
      <Outfits />
      <Effects />
      <StarWorld />
      <Tactile />
      <Suspense fallback={null}>
        <Explorer solids={world.solids} />
      </Suspense>
      {!phone && profile.bloom && (
        <Suspense fallback={null}>
          <BloomEffect />
        </Suspense>
      )}
    </Canvas>
  )
}
