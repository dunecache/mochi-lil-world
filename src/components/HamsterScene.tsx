import { Suspense, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { OrbitControls, OrthographicCamera, PerspectiveCamera } from '@react-three/drei'
import { Bloom, EffectComposer } from '@react-three/postprocessing'
import * as THREE from 'three'
import { FOV, TARGET_Y, VIEWS } from '../data/views'
import { liveCamera, useDemoStore } from '../store/useDemoStore'
import { ExpressionParticles } from './ExpressionParticles'
import { NO_CONTACT_LAYER } from '../lib/clay'
import { HamsterModel } from './HamsterModel'
import { ReferenceOverlay } from './ReferenceOverlay'
import { Stage } from './Stage'

THREE.ColorManagement.enabled = true

/** WebGL 1-only environments can't run the multisampled Bloom composer or VSM maps. */
const hasWebGL2 = () => {
  try {
    const canvas = document.createElement('canvas')
    const gl = canvas.getContext('webgl2')
    if (!gl) return false
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

const TARGET = new THREE.Vector3(0, TARGET_Y, 0)
const HALF_TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2))
/** Orthographic zoom is set by the frustum, so the camera just needs to sit clear of the meadow. */
const ORTHO_DISTANCE = 9

/** Screen space taken by the UI, so Mochi is centred in what is left. */
function insets(width: number, height: number) {
  if (width < 900) return { top: 92, bottom: Math.min(248, height * 0.36), left: 0, right: 0 }
  return { top: 36, bottom: 124, left: 236, right: 236 }
}

/** Extra headroom for the wizard hat, in world units. */
const HAT_ROOM = 0.8

/** World units per pixel that fit the character (with headroom for hops) in the free area. */
function fitScale(width: number, height: number, headroom: number) {
  const i = insets(width, height)
  return Math.max((3.05 + headroom) / Math.max(height - i.top - i.bottom, 120), 2.45 / Math.max(width - i.left - i.right, 160))
}

function CameraRig() {
  const persp = useRef<THREE.PerspectiveCamera>(null)
  const orthoCam = useRef<THREE.OrthographicCamera>(null)
  const size = useThree((s) => s.size)
  const get = useThree((s) => s.get)
  const ortho = useDemoStore((s) => s.ortho)
  const viewTick = useDemoStore((s) => s.viewTick)
  const headroom = useDemoStore((s) => (s.accessory === 'WizardHat' ? HAT_ROOM : 0))

  const fitDistance = (fitScale(size.width, size.height, headroom) * size.height) / 2 / HALF_TAN
  /** Canonical camera state. `distance` means "perspective distance" in both modes. */
  const pose = useRef({ azimuth: VIEWS['3/4'].azimuth + 0.9, elevation: 0.2, distance: fitDistance * 1.12 })
  const goal = useRef<{ azimuth: number; elevation: number; distance: number } | null>(null)
  /** How far the framing is raised, in world units. */
  const lift = useRef(0)

  // Dev-only handle for registration and colour checks.
  useEffect(() => {
    if (import.meta.env.DEV) Object.assign(window, { __three: get })
  }, [get])

  // Shift the frustum so the free area, not the window, is the centre of the shot.
  const frame = () => {
    const { width, height } = size
    const i = insets(width, height)
    const raise = (lift.current * height) / (2 * pose.current.distance * HALF_TAN)
    for (const cam of [persp.current, orthoCam.current]) {
      if (!cam) continue
      cam.layers.enable(NO_CONTACT_LAYER)
      cam.setViewOffset(width, height, (i.right - i.left) / 2, (i.bottom - i.top) / 2 - raise, width, height)
    }
  }

  const apply = () => {
    const { azimuth, elevation, distance } = pose.current
    const dir = new THREE.Vector3(
      Math.sin(azimuth) * Math.cos(elevation),
      Math.sin(elevation),
      Math.cos(azimuth) * Math.cos(elevation),
    )
    if (persp.current) {
      persp.current.position.copy(TARGET).addScaledVector(dir, distance)
      persp.current.lookAt(TARGET)
    }
    if (orthoCam.current) {
      orthoCam.current.position.copy(TARGET).addScaledVector(dir, ORTHO_DISTANCE)
      orthoCam.current.lookAt(TARGET)
      orthoCam.current.zoom = size.height / (2 * distance * HALF_TAN)
      orthoCam.current.updateProjectionMatrix()
    }
  }

  // Preset pressed, window resized, or first load: head for the sheet angle.
  useLayoutEffect(() => {
    const { view } = useDemoStore.getState()
    // With a free camera only the distance changes.
    const v = view ? VIEWS[view] : pose.current
    const turn = v.azimuth - pose.current.azimuth
    goal.current = {
      azimuth: pose.current.azimuth + Math.atan2(Math.sin(turn), Math.cos(turn)), // shortest way round
      elevation: v.elevation,
      distance: fitDistance,
    }
  }, [viewTick, fitDistance])

  useLayoutEffect(() => {
    frame()
    apply()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size.width, size.height, ortho])

  // The visitor takes over: drop any preset move in progress.
  const grab = () => {
    goal.current = null
    useDemoStore.getState().releaseView()
  }

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const p = pose.current
    const g = goal.current
    const cam = ortho ? orthoCam.current : persp.current
    if (!cam) return

    const raise = headroom / 2
    if (Math.abs(lift.current - raise) > 1e-3 || g) {
      lift.current = THREE.MathUtils.damp(lift.current, raise, 5.5, dt)
      frame()
    }

    if (g) {
      p.azimuth = THREE.MathUtils.damp(p.azimuth, g.azimuth, 5.5, dt)
      p.elevation = THREE.MathUtils.damp(p.elevation, g.elevation, 5.5, dt)
      p.distance = THREE.MathUtils.damp(p.distance, g.distance, 5.5, dt)
      if (Math.abs(p.azimuth - g.azimuth) + Math.abs(p.elevation - g.elevation) + Math.abs(p.distance - g.distance) < 1e-3) {
        Object.assign(p, g)
        goal.current = null
      }
      apply()
    } else {
      // OrbitControls has the camera: read its state back so mode switches and presets start from here.
      const d = cam.position.clone().sub(TARGET)
      p.azimuth = Math.atan2(d.x, d.z)
      p.elevation = Math.asin(THREE.MathUtils.clamp(d.y / d.length(), -1, 1))
      p.distance = ortho ? size.height / (2 * cam.zoom * HALF_TAN) : d.length()
    }
    liveCamera.publish(p.azimuth)
  })

  return (
    <>
      <PerspectiveCamera ref={persp} makeDefault={!ortho} fov={FOV} near={0.5} far={60} />
      <OrthographicCamera ref={orthoCam} makeDefault={ortho} near={0.1} far={60} />
      <OrbitControls
        key={ortho ? 'ortho' : 'persp'}
        target={TARGET}
        onStart={grab}
        enablePan={false}
        enableDamping
        dampingFactor={0.09}
        rotateSpeed={0.85}
        minPolarAngle={0.35}
        maxPolarAngle={Math.PI / 2 - 0.02} // never below the floor
        minDistance={fitDistance * 0.5}
        maxDistance={fitDistance * 1.6}
        minZoom={size.height / (2 * fitDistance * 1.6 * HALF_TAN)}
        maxZoom={size.height / (2 * fitDistance * 0.5 * HALF_TAN)}
      />
    </>
  )
}

/**
 * Three-point studio setup on a turntable: the rig follows the camera's azimuth, so every
 * sheet angle is lit the same way. Intensities were solved from per-light renders so that
 * lit fur reads #F2B878 on screen with no tone mapping.
 */
function StudioLights() {
  const rig = useRef<THREE.Group>(null)
  useFrame(() => {
    if (rig.current) rig.current.rotation.y = liveCamera.azimuth
  })
  return (
    <>
      <hemisphereLight args={['#ADB6B1', '#FFE7BE', 1.82]} />
      <group ref={rig}>
        {/* key: warm, high and slightly left, on the side of the large catchlight */}
        <directionalLight
          name="key"
          position={[-1.9, 6.2, 4.4]}
          intensity={1.58}
          color="#FFFDFA"
          castShadow
          shadow-mapSize={[512, 512]}
          shadow-radius={11}
          shadow-blurSamples={20}
          shadow-bias={-0.0005}
          shadow-normalBias={0.03}
          shadow-intensity={0.5}
        >
          <orthographicCamera attach="shadow-camera" args={[-2.4, 2.4, 2.9, -2.4, 0.5, 14]} />
        </directionalLight>
        {/* fill: near the lens, opens up the muzzle and tummy */}
        <directionalLight name="fill" position={[2.2, 1.0, 6]} intensity={1.01} color="#EFF2FF" />
        {/* rim: soft edge from behind */}
        <directionalLight name="rim" position={[1.6, 3.4, -5]} intensity={0.8} color="#FFFAF2" />
      </group>
    </>
  )
}

export function HamsterScene() {
  const webgl2 = useMemo(() => hasWebGL2(), [])
  return (
    <Canvas
      flat
      dpr={webgl2 ? [1, 2] : [1, 1.5]}
      // Variance maps give the wide studio penumbra; WebGL 1 gets PCFSoft instead.
      shadows={{ type: webgl2 ? THREE.VSMShadowMap : THREE.PCFSoftShadowMap }}
      gl={{ antialias: true, preserveDrawingBuffer: true, toneMapping: THREE.NoToneMapping, outputColorSpace: THREE.SRGBColorSpace }}
      className="!fixed inset-0 touch-none"
      aria-label="3D model of Mochi the hamster. Drag to orbit, scroll to zoom."
    >
      <CameraRig />
      <StudioLights />
      <Stage />
      <Suspense fallback={null}>
        <HamsterModel />
        <ExpressionParticles />
        <ReferenceOverlay />
      </Suspense>
      {webgl2 && (
        <EffectComposer multisampling={4}>
          {/* Threshold sits above 1.0, so only the over-bright sparkles glow and palette colours pass through untouched. */}
          <Bloom mipmapBlur luminanceThreshold={1.02} luminanceSmoothing={0.08} intensity={0.55} radius={0.6} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
