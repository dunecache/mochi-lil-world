import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, type RefObject } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { PerspectiveCamera } from '@react-three/drei'
import { useQualityStore } from '../quality/store'
import { markSafeMode } from '../quality/manager'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { NO_CONTACT_LAYER, setFill, setFlat, srgb } from '../lib/clay'
import { useDemoStore } from '../store/useDemoStore'
import { Berries } from './Berries'
import { Creatures } from './Creatures'
import { Effects } from './Effects'
import { Explorer } from './Explorer'
import { Boat, Butterflies, Clouds, Lights, Pollen, Puffs, Stars, Sunbeams } from './Life'
import { Outfits } from './Outfits'
import { PALETTE, cloudMaterial, glowMaterial, islandClay, pondMaterial, seaMaterial, skyMaterial } from './materials'
import { zoneById } from './layout'
import { regionsToLoad } from './regions'
import { live, useIslandStore } from './useIslandStore'
import { getWorld, type World } from './world'
import { StarWorld, Tactile } from './StarWorld'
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

function Island({ world, view, tuftDistance }: { world: World; view: View; tuftDistance: number }) {
  const m = view
  const furnitureRefs = useRef(new Map<string, THREE.Mesh>())
  const signRefs = useRef(new Map<number, THREE.Mesh>())
  // Region streaming (walk mode only): far sector chunks, far furniture lots
  // and far signs are skipped. In postcard/overview mode everything is shown,
  // since the camera is meant to see the whole island. Grass/clover are
  // thinner than a pixel from across the island, so they use the short
  // quality-driven distance; everything else uses the region load radius.
  const cullData = useMemo(() => {
    for (const { mesh } of world.flocks) mesh.computeBoundingSphere()
    const signs = world.signs.parts.map((g) => {
      g.computeBoundingSphere()
      return g.boundingSphere!
    })
    return { signs }
  }, [world])
  useFrame(({ camera }) => {
    const look = useIslandStore.getState().mode === 'look'
    for (const { kind, mesh } of world.flocks) {
      const s = mesh.boundingSphere!
      const limit = /^(grass|clover|dune)/.test(kind) ? tuftDistance : 115
      mesh.visible = look || camera.position.distanceTo(s.center) - s.radius < limit
    }
    for (const { zone } of world.furniture.solids) {
      const mesh = furnitureRefs.current.get(zone)
      if (!mesh) continue
      const at = zoneById[zone].view.look
      const d = Math.hypot(camera.position.x - at[0], camera.position.z - at[2])
      mesh.visible = look || d < 125
    }
    world.signs.parts.forEach((_g, i) => {
      const mesh = signRefs.current.get(i)
      if (!mesh) return
      mesh.visible = look || camera.position.distanceTo(cullData.signs[i].center) - cullData.signs[i].radius < 90
    })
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
      {world.signs.parts.map((g, i) => (
        <mesh
          key={i}
          geometry={g}
          material={m.signs}
          ref={(mesh) => {
            if (mesh) signRefs.current.set(i, mesh)
            else signRefs.current.delete(i)
          }}
        />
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
  useFrame(({ gl, clock }) => {
    const now = performance.now()
    const dtMs = last.current > 0 ? now - last.current : 16.7
    last.current = now
    const info = gl.info.render
    sampleFrame(dtMs, now, info.calls, info.triangles, regionsToLoad(live.x, live.z).length)
    void clock
  })
  return null
}

export default function IslandScene({ onLost }: { onLost?: () => void }) {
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
  return (
    <Canvas
      flat
      frameloop={paused ? 'never' : 'always'}
      dpr={[...profile.dpr]}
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
      <Layers />
      <Handle onLost={onLost} />
      <Sun phone={phone} sun={sun} hemi={hemi} shadowsOn={profile.shadows} shadowMapSize={profile.shadowMapSize} />
      <Climate view={view} sun={sun} hemi={hemi} />
      <QualityProbe />
      <Island world={world} view={view} tuftDistance={profile.tuftDistance} />
      <Lights world={world} phone={phone} />
      <Clouds material={view.cloud} />
      <Puffs splash={world.water.splash} />
      <Boat />
      <Stars />
      <Butterflies />
      {profile.pollen && <Pollen />}
      <Sunbeams />
      <Berries />
      <Creatures />
      <Outfits />
      <Effects />
      <StarWorld />
      <Tactile />
      <Suspense fallback={null}>
        <Explorer solids={world.solids} />
      </Suspense>
      {!phone && profile.bloom && (
        <EffectComposer multisampling={4}>
          <Bloom mipmapBlur luminanceThreshold={1.03} luminanceSmoothing={0.1} intensity={0.5} radius={0.6} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
