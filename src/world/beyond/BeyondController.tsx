import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useBeyondStore } from './store'
import { input, live } from '../useIslandStore'
import { ENVIRONMENTS } from './environments'
import { createUnderwaterState, stepUnderwater, clampUnderwater } from './movement'
import { underwaterLive } from './live'
import { POND, UNDERWATER_RADIUS, UNDERWATER_FLOOR, SURFACE_Y } from './secrets'

/** Mochi in a transparent bubble helmet — the same hamster, a second tiny world. */
function MochiSub() {
  const mats = useMemo(() => {
    const clay = new THREE.MeshLambertMaterial({ color: '#F3E2C7' })
    const snout = new THREE.MeshLambertMaterial({ color: '#F4B9B0' })
    const eye = new THREE.MeshLambertMaterial({ color: '#3A2A22' })
    const helmet = new THREE.MeshBasicMaterial({ color: '#BFEFFF', transparent: true, opacity: 0.16, depthWrite: false })
    return { clay, snout, eye, helmet }
  }, [])
  return (
    <group scale={0.5}>
      <mesh material={mats.clay} position={[0, -0.1, 0]} scale={[0.5, 0.45, 0.55]}>
        <sphereGeometry args={[1, 16, 12]} />
      </mesh>
      <mesh material={mats.clay} position={[0, 0.34, 0.32]} scale={[0.34, 0.32, 0.32]}>
        <sphereGeometry args={[1, 16, 12]} />
      </mesh>
      <mesh material={mats.clay} position={[-0.18, 0.56, 0.26]} scale={0.14}>
        <sphereGeometry args={[1, 10, 8]} />
      </mesh>
      <mesh material={mats.clay} position={[0.18, 0.56, 0.26]} scale={0.14}>
        <sphereGeometry args={[1, 10, 8]} />
      </mesh>
      <mesh material={mats.snout} position={[0, 0.28, 0.6]} scale={0.12}>
        <sphereGeometry args={[1, 10, 8]} />
      </mesh>
      <mesh material={mats.eye} position={[-0.12, 0.4, 0.58]} scale={0.05}>
        <sphereGeometry args={[1, 8, 8]} />
      </mesh>
      <mesh material={mats.eye} position={[0.12, 0.4, 0.58]} scale={0.05}>
        <sphereGeometry args={[1, 8, 8]} />
      </mesh>
      <mesh material={mats.helmet} renderOrder={2}>
        <sphereGeometry args={[0.95, 20, 16]} />
      </mesh>
    </group>
  )
}

export default function BeyondController() {
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  const mochiRef = useRef<THREE.Group>(null)
  const state = useRef(createUnderwaterState(POND[0], SURFACE_Y - 0.5, POND[1]))
  const wasUnderwater = useRef(true)
  const diveNonce = useBeyondStore((s) => s.diveNonce)

  // Re-seed Mochi at the pond surface on every dive.
  useEffect(() => {
    state.current = createUnderwaterState(POND[0], SURFACE_Y - 0.5, POND[1])
  }, [diveNonce])

  // Dive / resurface on F, when standing at the pond.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'KeyF') return
      if (document.querySelector('[role="dialog"]')) return
      const env = useBeyondStore.getState().environment
      if (env === 'underwater') {
        useBeyondStore.getState().surface()
      } else if (env === 'garden') {
        const d = Math.hypot(live.x - POND[0], live.z - POND[1])
        if (d < 8) useBeyondStore.getState().dive()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20)
    const env = useBeyondStore.getState().environment
    const m = mochiRef.current

    if (env !== 'underwater') {
      if (!wasUnderwater.current) {
        if (scene.fog instanceof THREE.Fog) {
          scene.fog.near = 95
          scene.fog.far = 360
          scene.fog.color.set('#E6F3EE')
        }
        scene.background = null
        wasUnderwater.current = true
      }
      if (m) m.visible = false
      underwaterLive.present = false
      return
    }

    wasUnderwater.current = false
    if (m) m.visible = true
    underwaterLive.present = true

    const k = input.keys
    const ix = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0)
    const iz = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0)
    const iy = (k.has('Space') ? 1 : 0) - (k.has('ShiftLeft') || k.has('ShiftRight') ? 1 : 0)

    const profile = ENVIRONMENTS.underwater.movement
    stepUnderwater(state.current, { ix, iz, iy, dt }, profile)
    clampUnderwater(state.current, POND[0], POND[1], UNDERWATER_RADIUS, UNDERWATER_FLOOR)

    // Touched the surface — pop back into the garden.
    if (state.current.y > SURFACE_Y - 0.15) {
      useBeyondStore.getState().surface()
      return
    }

    const s = state.current
    if (m) {
      m.position.set(s.x, s.y, s.z)
      m.rotation.set(-s.pitch * 0.6, s.heading, 0)
    }
    underwaterLive.x = s.x
    underwaterLive.y = s.y
    underwaterLive.z = s.z
    underwaterLive.heading = s.heading
    underwaterLive.pitch = s.pitch
    underwaterLive.depth = Math.max(0, SURFACE_Y - s.y)
    underwaterLive.listeners.forEach((fn) => fn())

    // Fully 3D follow camera: floats behind and above, eased.
    const back = 6.2
    const up = 2.4
    const cx = s.x - Math.sin(s.heading) * back
    const cz = s.z - Math.cos(s.heading) * back
    const cy = s.y + up + s.pitch * 1.4
    const lerp = 1 - Math.exp(-dt * 4)
    camera.position.x += (cx - camera.position.x) * lerp
    camera.position.y += (cy - camera.position.y) * lerp
    camera.position.z += (cz - camera.position.z) * lerp
    camera.lookAt(s.x, s.y + 0.4, s.z)
    const persp = camera as THREE.PerspectiveCamera
    persp.fov = ENVIRONMENTS.underwater.camera.fov
    persp.updateProjectionMatrix()

    // Underwater atmosphere: blue haze, no horizon.
    if (scene.fog instanceof THREE.Fog) {
      scene.fog.color.set('#0C4A63')
      scene.fog.near = 5
      scene.fog.far = 58
    } else {
      scene.fog = new THREE.Fog('#0C4A63', 5, 58)
    }
    scene.background = new THREE.Color('#0C4258')
  })

  return (
    <group>
      <group ref={mochiRef} visible={false}>
        <MochiSub />
      </group>
    </group>
  )
}
