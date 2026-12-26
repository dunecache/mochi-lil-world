import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useGameStore } from '../store'
import { STAR_BY_ID, starCount, warmthFor } from '../game/stars'
import { seeded } from './random'
import * as B from './builds'
import * as F from './flora'
import { Kit, ball, box, peg, turned } from './kit'
import { COTTAGE, STARS, footing, onSand, terrain, zoneById, type XZ } from './layout'
import { air, glowMaterial, halo, islandClay } from './materials'
import { srgb } from '../lib/clay'
import {
  SANDCASTLE_AT,
  PUDDLES,
  STAR_HOVER,
  STAR_SPOTS,
  STAR_SPOT_BY_ID,
  nearestUncollectedSpot,
} from './starSpots'
import { deedProgressOf, resetStarLive, starLive, STAR_PICKUP_TIME } from './starLive'
import { MAX_RIPPLES, spawnRipple, tactileLive } from './tactileLive'
import { live, useIslandStore } from './useIslandStore'
import { COTTAGE_Y } from './world'

const TAU = Math.PI * 2
const { damp } = THREE.MathUtils

const sameStars = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((id) => b.includes(id))

function useStarsSync() {
  useEffect(() => {
    const start = useGameStore.getState().stars
    resetStarLive(start)
    return useGameStore.subscribe((state, prev) => {
      if (!sameStars(state.stars, prev.stars) && !sameStars(state.stars, starLive.run.stars)) {
        resetStarLive(state.stars)
      }
    })
  }, [])
}

// ---------------------------------------------------------------------------
// The six keepsake stars: markers in the world and the pick-up flight
// ---------------------------------------------------------------------------
function KeepsakeStars() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const marks = useRef<THREE.Points>(null)
  const sparkleMat = useRef<THREE.PointsMaterial>(null)
  const geometry = useMemo(() => B.star(), [])
  const material = useMemo(() => glowMaterial('#FFE08A', 1.38), [])
  const markGeo = useMemo(() => {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(STAR_SPOTS.length * 3), 3))
    return g
  }, [])
  const markMat = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: halo(),
        color: srgb('#FFE3A0'),
        size: 1.6,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [],
  )
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const pos = useRef(STAR_SPOTS.map(() => ({ x: 0, y: -999, z: 0 })))

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const now = air.uTime.value
    const stars = useGameStore.getState().stars
    const pickup = starLive.pickup
    if (pickup) {
      pickup.t += dt
      if (pickup.t >= STAR_PICKUP_TIME) {
        const id = pickup.id
        starLive.pickup = null
        useIslandStore.getState().showStarCard(id)
      }
    }
    const inst = mesh.current
    if (inst) {
      STAR_SPOTS.forEach((spot, i) => {
        const collected = stars.includes(spot.id)
        if (pickup && pickup.id === spot.id) {
          const t = Math.min(pickup.t / STAR_PICKUP_TIME, 1)
          const x0 = spot.at[0]
          const y0 = spot.y + STAR_HOVER
          const z0 = spot.at[1]
          const tx = live.x
          const ty = live.y + 0.9
          const tz = live.z
          const arc = Math.sin(Math.PI * t) * 1.2
          dummy.position.set(x0 + (tx - x0) * t, y0 + (ty - y0) * t + arc, z0 + (tz - z0) * t)
          dummy.rotation.set(0.25 * Math.sin(now * 9), now * 5 + i, 0.2)
          dummy.scale.setScalar(0.62 * (1 + 0.35 * t))
        } else if (collected) {
          dummy.position.set(spot.at[0], -999, spot.at[1])
          dummy.scale.setScalar(0.0001)
        } else {
          const bob = Math.sin(now * 1.5 + i * 1.4) * 0.18
          dummy.position.set(spot.at[0], spot.y + STAR_HOVER + bob, spot.at[1])
          dummy.rotation.set(0.18 * Math.sin(now * 1.1 + i), now * 1.1 + i * 1.2, 0.16 * Math.sin(now * 0.9 + i))
          dummy.scale.setScalar(0.62 * (1 + 0.06 * Math.sin(now * 2.3 + i * 2)))
        }
        dummy.updateMatrix()
        inst.setMatrixAt(i, dummy.matrix)
      })
      inst.instanceMatrix.needsUpdate = true
    }
    const points = marks.current
    if (points) {
      const attr = points.geometry.attributes.position as THREE.BufferAttribute
      STAR_SPOTS.forEach((spot, i) => {
        const hidden = stars.includes(spot.id) || (pickup && pickup.id === spot.id)
        const p = pos.current[i]
        p.x = spot.at[0]
        p.y = hidden ? -999 : spot.y + STAR_HOVER + 0.05 + Math.sin(now * 0.9 + i * 1.7) * 0.12
        p.z = spot.at[1]
        attr.setXYZ(i, p.x, p.y, p.z)
      })
      attr.needsUpdate = true
    }
    if (sparkleMat.current) sparkleMat.current.opacity = 0.42 + 0.16 * Math.sin(now * 2.1)
  })

  return (
    <>
      <instancedMesh ref={mesh} args={[geometry, material, STAR_SPOTS.length]} frustumCulled={false} renderOrder={5} />
      <points ref={marks} geometry={markGeo} material={markMat} frustumCulled={false} renderOrder={4} />
    </>
  )
}

// ---------------------------------------------------------------------------
// Deed props in each place
// ---------------------------------------------------------------------------
function GardenBloom() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => F.daisy(['#FFF3E4', '#FFFDF7'], '#FFD063', 0.9, 9), [])
  const material = useMemo(() => islandClay({ foliage: true }), [])
  const spot = STAR_SPOT_BY_ID.garden
  const ring = useMemo(
    () =>
      Array.from({ length: 8 }, (_, i) => {
        const a = (i / 8) * TAU + 0.3
        const r = 1.25 + (i % 2) * 0.5
        const x = spot.at[0] + Math.cos(a) * r
        const z = spot.at[1] + Math.sin(a) * r
        return { x, y: footing(x, z).y, z, s: 0.72 + (i % 3) * 0.16, ry: i * 1.7 }
      }),
    [spot],
  )
  const open = useRef(0)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const inst = mesh.current
    if (!inst) return
    const stars = useGameStore.getState().stars
    const frac = Math.min(1, deedProgressOf('garden', stars) / STAR_BY_ID.garden.deed.need)
    open.current = damp(open.current, frac, 4.5, dt)
    ring.forEach((f, i) => {
      dummy.position.set(f.x, f.y - 0.02, f.z)
      dummy.rotation.set(0, f.ry, 0)
      dummy.scale.setScalar(Math.max(0.0001, f.s * open.current))
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[geometry, material, ring.length]} frustumCulled={false} />
}

function butterflyGeometry(tone: string) {
  const k = new Kit()
  const wing = new THREE.Shape()
  wing.moveTo(0, -0.05)
  wing.bezierCurveTo(0.14, 0.18, 0.31, 0.2, 0.3, 0.06)
  wing.bezierCurveTo(0.3, 0.02, 0.18, 0, 0.12, 0)
  wing.bezierCurveTo(0.27, -0.02, 0.24, -0.19, 0.12, -0.17)
  wing.bezierCurveTo(0.06, -0.16, 0.02, -0.08, 0, -0.05)
  const flat = new THREE.ShapeGeometry(wing, 4).rotateX(-Math.PI / 2)
  k.add(flat, tone)
  k.add(flat.clone().scale(-1, 1, 1), tone)
  k.add(ball(0.045, 1), '#7A5144', { scale: [0.8, 0.7, 3.4] })
  return k.build()
}

function MeadowButterflies() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => butterflyGeometry('#F8A7B4'), [])
  const material = useMemo(() => islandClay({ foliage: true }), [])
  const spot = STAR_SPOT_BY_ID.meadow
  const homes = useMemo(
    () =>
      Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * TAU + 0.6
        const r = 0.85 + (i % 2) * 0.65
        const x = spot.at[0] + Math.cos(a) * r
        const z = spot.at[1] + Math.sin(a) * r
        return { x, y: footing(x, z).y, z, phase: i * 1.4 }
      }),
    [spot],
  )
  const landed = useRef(homes.map(() => 0))
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const inst = mesh.current
    if (!inst) return
    const now = air.uTime.value
    const stars = useGameStore.getState().stars
    const frac = Math.min(1, deedProgressOf('meadow', stars) / STAR_BY_ID.meadow.deed.need)
    homes.forEach((h, i) => {
      const target = frac * homes.length > i ? 1 : 0
      landed.current[i] = damp(landed.current[i], target, 5, dt)
      const s = Math.max(0.0001, landed.current[i] * 0.9)
      dummy.position.set(h.x + Math.sin(now * 1.2 + h.phase) * 0.12, h.y + 0.52 + Math.sin(now * 2.1 + h.phase) * 0.08, h.z)
      dummy.rotation.set(0.12 * Math.sin(now * 1.4 + h.phase), Math.sin(now * 0.6 + h.phase) * 0.7, 0.15 * Math.sin(now * 3 + h.phase))
      dummy.scale.setScalar(s)
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[geometry, material, homes.length]} frustumCulled={false} />
}

function GroveGlow() {
  const sprite = useRef<THREE.Sprite>(null)
  const material = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: halo(),
        color: srgb('#FFD37A'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [],
  )
  const spot = STAR_SPOT_BY_ID.grove
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const now = air.uTime.value
    const stars = useGameStore.getState().stars
    const frac = Math.min(1, deedProgressOf('grove', stars) / STAR_BY_ID.grove.deed.need)
    const pulse = starLive.pulse.grove ?? 0
    starLive.pulse.grove = Math.max(0, pulse - dt * 3)
    if (!sprite.current) return
    material.opacity = Math.min(0.75, 0.06 + 0.28 * frac + 0.32 * pulse) * (0.88 + 0.12 * Math.sin(now * 2.4))
    sprite.current.scale.setScalar(2.1 + 1.7 * frac + 1.2 * pulse)
    sprite.current.position.y = spot.y + 1.55 + Math.sin(now * 1.1) * 0.08
  })
  return <sprite ref={sprite} position={[spot.at[0], spot.y + 1.55, spot.at[1]]} material={material} />
}

function PondSkips() {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const geometry = useMemo(() => new THREE.CylinderGeometry(0.17, 0.17, 0.045, 10), [])
  const material = useMemo(() => new THREE.MeshLambertMaterial({ color: srgb('#C9C2B4') }), [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const inst = mesh.current
    if (!inst) return
    for (let i = starLive.skips.length - 1; i >= 0; i--) {
      const s = starLive.skips[i]
      s.t += dt
      const dur = 0.62
      if (s.t >= dur) {
        if (!s.landed) {
          s.landed = true
          spawnRipple(s.to[0], s.to[1], s.to[2], 1.5, 1.35)
        }
        starLive.skips.splice(i, 1)
      }
    }
    const count = 4
    for (let i = 0; i < count; i++) {
      const s = starLive.skips[i]
      if (s) {
        const t = Math.min(s.t / 0.62, 1)
        const arc = Math.sin(Math.PI * t) * 1.25
        dummy.position.set(s.from[0] + (s.to[0] - s.from[0]) * t, s.from[1] + (s.to[1] - s.from[1]) * t + arc, s.from[2] + (s.to[2] - s.from[2]) * t)
        dummy.rotation.set(0.3 + s.t * 10, s.t * 12, 0.2)
        dummy.scale.setScalar(0.95)
      } else {
        dummy.position.set(0, -999, 0)
        dummy.scale.setScalar(0.0001)
      }
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })
  return <instancedMesh ref={mesh} args={[geometry, material, 4]} frustumCulled={false} />
}

function sandcastleGeometry() {
  const k = new Kit()
  const sand: [string, string] = ['#E6C18A', '#F7E1B8']
  const light: [string, string] = ['#EAC894', '#FBE8C4']
  k.add(turned([[0, 0], [0.62, 0.02], [0.56, 0.34], [0.48, 0.42], [0, 0.44]], 16, 2), sand)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU
    k.add(box(0.18, 0.14, 0.16, 0.03), sand, { at: [Math.cos(a) * 0.4, 0.47, Math.sin(a) * 0.4], rot: [0, -a, 0] })
  }
  for (const [x, z] of [[-0.42, -0.22], [0.42, -0.22], [-0.42, 0.3], [0.42, 0.3]] as const) {
    k.add(turned([[0, 0], [0.2, 0.02], [0.17, 0.5], [0.22, 0.55], [0, 0.62]], 12, 2), sand, { at: [x, 0, z] })
    k.add(ball(0.07, 1), light, { at: [x, 0.66, z], scale: [1, 0.8, 1] })
  }
  k.add(turned([[0, 0], [0.24, 0.02], [0.2, 0.75], [0.26, 0.82], [0, 1.05]], 12, 2), light, { at: [0, 0.02, 0] })
  k.add(peg(0.025, 0.5, 5), '#C08A5C', { at: [0, 1.05, 0] })
  k.add(box(0.3, 0.18, 0.03, 0.02), '#F28C92', { at: [0.16, 1.36, 0] })
  return k.build()
}

function BeachCastle() {
  const mesh = useRef<THREE.Mesh>(null)
  const geometry = useMemo(sandcastleGeometry, [])
  const material = useMemo(() => islandClay({ yields: false }), [])
  const y = footing(SANDCASTLE_AT[0], SANDCASTLE_AT[1]).y
  const rise = useRef(0)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const stars = useGameStore.getState().stars
    const frac = Math.min(1, deedProgressOf('beach', stars) / STAR_BY_ID.beach.deed.need)
    rise.current = damp(rise.current, frac, 4, dt)
    if (!mesh.current) return
    const s = Math.max(0.0001, 0.86 * rise.current)
    mesh.current.visible = rise.current > 0.01
    mesh.current.scale.set(s, s * (0.75 + 0.25 * rise.current), s)
  })
  return <mesh ref={mesh} geometry={geometry} material={material} position={[SANDCASTLE_AT[0], y - 0.02, SANDCASTLE_AT[1]]} rotation-y={0.4} visible={false} />
}

function DeedLanterns() {
  const orbMesh = useRef<THREE.InstancedMesh>(null)
  const orbGeo = useMemo(() => turned([[0, 0], [0.17, 0.02], [0.16, 0.26], [0, 0.28]], 12, 2), [])
  const orbMat = useMemo(() => glowMaterial('#FFD27A', 1.55), [])
  const postGeo = useMemo(() => {
    const k = new Kit()
    const spot = STAR_SPOT_BY_ID.stars
    for (const [ox, oz] of [[-1.6, 0.6], [1.5, 0.4], [0.1, 1.7]] as const) {
      const x = spot.at[0] + ox
      const z = spot.at[1] + oz
      const y = footing(x, z).y
      k.add(peg(0.055, 1.32, 6), ['#C08A5C', '#DDAA79'], { at: [x, y - 0.02, z] })
      k.add(ball(0.11, 1), '#F2B878', { at: [x, y + 0.03, z], scale: [1, 0.7, 1] })
      k.add(turned([[0, 0], [0.17, 0.03], [0.12, 0.1], [0, 0.12]], 10, 2), '#F0908A', { at: [x, y + 1.27, z] })
    }
    return k.build()
  }, [])
  const postMat = useMemo(() => islandClay({ yields: false }), [])
  const lit = useRef([0, 0, 0])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const inst = orbMesh.current
    if (!inst) return
    const stars = useGameStore.getState().stars
    const frac = Math.min(1, deedProgressOf('stars', stars) / STAR_BY_ID.stars.deed.need)
    const spot = STAR_SPOT_BY_ID.stars
    const offsets: XZ[] = [[-1.6, 0.6], [1.5, 0.4], [0.1, 1.7]]
    const count = Math.round(frac * 3)
    for (let i = 0; i < 3; i++) {
      lit.current[i] = damp(lit.current[i], i < count ? 1 : 0, 6, dt)
      const x = spot.at[0] + offsets[i][0]
      const z = spot.at[1] + offsets[i][1]
      const y = footing(x, z).y + 1.4
      dummy.position.set(x, y, z)
      dummy.rotation.set(0, 0, 0)
      dummy.scale.setScalar(Math.max(0.0001, lit.current[i] * (1 + 0.08 * Math.sin(air.uTime.value * 3 + i))))
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    }
    inst.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <mesh geometry={postGeo} material={postMat} />
      <instancedMesh ref={orbMesh} args={[orbGeo, orbMat, 3]} frustumCulled={false} />
    </>
  )
}

// ---------------------------------------------------------------------------
// World warms: bonus blooms, fireflies, open door
// ---------------------------------------------------------------------------
interface BloomSpot {
  x: number
  y: number
  z: number
  s: number
  ry: number
  threshold: number
}

function makeBloomSpots(): { white: BloomSpot[]; pink: BloomSpot[] } {
  const rng = seeded(909)
  const zones = ['garden', 'meadow', 'cottage', 'strawberry', 'grove'] as const
  const white: BloomSpot[] = []
  const pink: BloomSpot[] = []
  const taken: { x: number; z: number }[] = []
  for (let i = 0; i < 48; i++) {
    let placed: BloomSpot | null = null
    for (let tries = 0; tries < 40 && !placed; tries++) {
      const z = zoneById[zones[i % zones.length]]
      const a = rng() * TAU
      const r = Math.sqrt(rng()) * (z.radius + 1.5)
      const x = z.at[0] + Math.cos(a) * r
      const zz = z.at[1] + Math.sin(a) * r
      if (!footing(x, zz).ok || onSand(x, zz, 0.5)) continue
      if (taken.some((t) => Math.hypot(t.x - x, t.z - zz) < 1.2)) continue
      placed = { x, y: terrain(x, zz) - 0.02, z: zz, s: rng.range(0.72, 1.15), ry: rng() * TAU, threshold: 1 + Math.floor(i / 8) }
      taken.push({ x, z: zz })
    }
    if (!placed || placed.threshold > 6) continue
    ;(i % 2 ? pink : white).push(placed)
  }
  return { white, pink }
}

function BonusBloomMesh({ spots, geometry }: { spots: BloomSpot[]; geometry: THREE.BufferGeometry }) {
  const mesh = useRef<THREE.InstancedMesh>(null)
  const material = useMemo(() => islandClay({ foliage: true }), [])
  const scales = useRef(spots.map(() => 0))
  const dummy = useMemo(() => new THREE.Object3D(), [])
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const inst = mesh.current
    if (!inst) return
    const have = starCount(useGameStore.getState().stars)
    spots.forEach((s, i) => {
      const target = have >= s.threshold ? s.s : 0
      scales.current[i] = damp(scales.current[i], target, 3.5, dt)
      dummy.position.set(s.x, s.y, s.z)
      dummy.rotation.set(0, s.ry, 0)
      dummy.scale.setScalar(Math.max(0.0001, scales.current[i]))
      dummy.updateMatrix()
      inst.setMatrixAt(i, dummy.matrix)
    })
    inst.instanceMatrix.needsUpdate = true
  })
  if (!spots.length) return null
  return <instancedMesh ref={mesh} args={[geometry, material, spots.length]} frustumCulled={false} />
}

function BonusBlooms() {
  const spots = useMemo(makeBloomSpots, [])
  const white = useMemo(() => F.daisy(['#FFF3E4', '#FFFDF7'], '#FFD063', 0.9, 9), [])
  const pink = useMemo(() => F.daisy(['#F48FA2', '#FBB9C2'], '#FFE39A', 1.0, 7, 1.1), [])
  return (
    <>
      <BonusBloomMesh spots={spots.white} geometry={white} />
      <BonusBloomMesh spots={spots.pink} geometry={pink} />
    </>
  )
}

function Fireflies() {
  const points = useRef<THREE.Points>(null)
  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: halo(),
        color: srgb('#FFE39A'),
        size: 0.28,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [],
  )
  const { geo, base } = useMemo(() => {
    const rng = seeded(1313)
    const n = 70
    const base = new Float32Array(n * 3)
    const zones = ['garden', 'meadow', 'cottage', 'grove', 'pond', 'beach', 'stars', 'strawberry'] as const
    for (let i = 0; i < n; i++) {
      const id = zones[i % zones.length]
      const z = zoneById[id]
      const a = rng() * TAU
      const r = Math.sqrt(rng()) * z.radius * 0.9
      const x = z.at[0] + Math.cos(a) * r
      const zz = z.at[1] + Math.sin(a) * r
      const y = (id === 'stars' ? STARS.y : Math.max(terrain(x, zz), 0.3)) + rng.range(0.6, 2.5)
      base.set([x, y, zz], i * 3)
    }
    const geo = new THREE.BufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3))
    return { geo, base }
  }, [])
  const seed = useMemo(() => Array.from({ length: 70 }, (_, i) => i * 1.73), [])
  const opacity = useRef(0)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const now = air.uTime.value
    const have = starCount(useGameStore.getState().stars)
    const target = have >= 6 ? 0.82 : 0
    opacity.current = damp(opacity.current, target, have >= 6 ? 1.6 : 3, dt)
    if (points.current) points.current.visible = opacity.current > 0.01
    material.opacity = opacity.current * (0.82 + 0.18 * Math.sin(now * 1.7))
    if (opacity.current <= 0.01) return
    const attr = geo.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < 70; i++) {
      const p = seed[i]
      attr.setXYZ(
        i,
        base[i * 3] + Math.sin(now * 0.42 + p) * 0.75,
        base[i * 3 + 1] + Math.sin(now * 0.9 + p * 1.3) * 0.32,
        base[i * 3 + 2] + Math.cos(now * 0.37 + p * 1.7) * 0.75,
      )
    }
    attr.needsUpdate = true
  })
  return <points ref={points} geometry={geo} material={material} visible={false} frustumCulled={false} renderOrder={4} />
}

function DoorGlow() {
  const sprite = useRef<THREE.Sprite>(null)
  const material = useMemo(
    () =>
      new THREE.SpriteMaterial({
        map: halo(),
        color: srgb('#FFD08A'),
        transparent: true,
        opacity: 0,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
    [],
  )
  const open = useRef(0)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const stars = useGameStore.getState().stars
    const starsW = warmthFor(stars)
    const softness = useGameStore.getState().softness
    const unlocked = starsW.doorUnlocked && softness > 60
    open.current = damp(open.current, unlocked ? 1 : 0, 2.4, dt)
    material.opacity = open.current * (0.62 + 0.12 * Math.sin(air.uTime.value * 2.2))
    if (sprite.current) sprite.current.visible = open.current > 0.01
  })
  const front = COTTAGE[1] + 2.7
  return <sprite ref={sprite} position={[0, COTTAGE_Y + 1.35, front + 0.75]} scale={3.4} material={material} />
}

// ---------------------------------------------------------------------------
// Guide butterfly: drifts toward the nearest wonder still missing its star
// ---------------------------------------------------------------------------
function GuideButterfly() {
  const group = useRef<THREE.Group>(null)
  const wingL = useRef<THREE.Group>(null)
  const wingR = useRef<THREE.Group>(null)
  const wingGeo = useMemo(() => ball(1, 2), [])
  const wingMat = useMemo(
    () => new THREE.MeshLambertMaterial({ color: srgb('#FFE9A8'), emissive: srgb('#8A6414'), emissiveIntensity: 0.4, side: THREE.DoubleSide }),
    [],
  )
  const bodyMat = useMemo(() => new THREE.MeshLambertMaterial({ color: srgb('#7A5144'), emissive: srgb('#3A2518'), emissiveIntensity: 0.3 }), [])
  const init = useRef(false)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const now = air.uTime.value
    const g = group.current
    if (!g) return
    const ui = useIslandStore.getState()
    const show = ui.mode === 'walk' && !ui.starCard && !ui.starBookOpen
    g.visible = show
    if (!show) return
    const stars = useGameStore.getState().stars
    const target = nearestUncollectedSpot(live.x, live.z, stars)
    let tx: number
    let tz: number
    if (target) {
      const dx = target.at[0] - live.x
      const dz = target.at[1] - live.z
      const d = Math.hypot(dx, dz) || 1
      if (d < 4.5) {
        tx = target.at[0] + Math.cos(now * 0.8) * 1.7
        tz = target.at[1] + Math.sin(now * 0.8) * 1.7
      } else {
        const lead = Math.min(Math.max(d * 0.72, 2.0), 4.2)
        tx = live.x + (dx / d) * lead + Math.sin(now * 1.1) * 0.85 + Math.cos(now * 0.67) * 0.35
        tz = live.z + (dz / d) * lead + Math.cos(now * 0.93) * 0.85
      }
    } else {
      tx = live.x + Math.cos(now * 0.55) * 2.3
      tz = live.z + Math.sin(now * 0.55) * 2.3
    }
    const f = footing(tx, tz)
    const ty = (f.ok ? f.y : live.y) + 1.7 + Math.sin(now * 2.1) * 0.26
    if (!init.current) {
      init.current = true
      g.position.set(tx, ty, tz)
    }
    const px = g.position.x
    const pz = g.position.z
    g.position.x = damp(g.position.x, tx, 2.1, dt)
    g.position.y = damp(g.position.y, ty, 2.6, dt)
    g.position.z = damp(g.position.z, tz, 2.1, dt)
    const yaw = Math.atan2(g.position.x - px, g.position.z - pz)
    if (Math.hypot(g.position.x - px, g.position.z - pz) > 0.0005) g.rotation.y = yaw
    const flap = Math.sin(now * 17) * 0.55 + 0.15
    if (wingL.current) wingL.current.rotation.z = flap
    if (wingR.current) wingR.current.rotation.z = -flap
  })
  return (
    <group ref={group} visible={false} scale={0.9}>
      <mesh geometry={wingGeo} material={bodyMat} scale={[0.035, 0.035, 0.13]} />
      <group ref={wingL}>
        <mesh geometry={wingGeo} material={wingMat} position={[0.15, 0.02, 0]} scale={[0.16, 0.025, 0.11]} />
      </group>
      <group ref={wingR}>
        <mesh geometry={wingGeo} material={wingMat} position={[-0.15, 0.02, 0]} scale={[0.16, 0.025, 0.11]} />
      </group>
    </group>
  )
}

// ---------------------------------------------------------------------------
// Small path life: puddles, splashes, sand footprints
// ---------------------------------------------------------------------------
export function Tactile() {
  const rippleMesh = useRef<THREE.InstancedMesh>(null)
  const footMesh = useRef<THREE.InstancedMesh>(null)
  const rippleGeo = useMemo(() => new THREE.RingGeometry(0.76, 1, 24).rotateX(-Math.PI / 2), [])
  const rippleMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: srgb('#FFFFFF'),
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [],
  )
  const footGeo = useMemo(() => new THREE.CircleGeometry(0.11, 8).rotateX(-Math.PI / 2), [])
  const footMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: srgb('#B08A5C'),
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
    [],
  )
  const puddles = useMemo(() => {
    const mesh = new THREE.InstancedMesh(
      new THREE.CircleGeometry(1, 22).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({
        color: srgb('#8FD3E6'),
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      }),
      PUDDLES.length,
    )
    const o = new THREE.Object3D()
    PUDDLES.forEach((p, i) => {
      o.position.set(p.x, p.y, p.z)
      o.rotation.set(0, p.ry, 0)
      o.scale.set(p.r, 1, p.r * 0.68)
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.frustumCulled = false
    mesh.renderOrder = 1
    return mesh
  }, [])
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const hadRipples = useRef(false)
  const hadFeet = useRef(false)
  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const ripples = tactileLive.ripples
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].age += dt
      if (ripples[i].age >= ripples[i].life) ripples.splice(i, 1)
    }
    const rmesh = rippleMesh.current
    if (rmesh) {
      if (ripples.length || hadRipples.current) {
        for (let i = 0; i < MAX_RIPPLES; i++) {
          const r = ripples[i]
          if (r) {
            const t = r.age / r.life
            const fade = Math.max(0.05, 1 - t * 0.82)
            const s = r.size * (0.28 + 1.65 * t)
            dummy.position.set(r.x, r.y, r.z)
            dummy.rotation.set(0, 0, 0)
            dummy.scale.set(s, 1, s * (0.85 + 0.15 * fade))
          } else {
            dummy.position.set(0, -999, 0)
            dummy.scale.setScalar(0.0001)
          }
          dummy.updateMatrix()
          rmesh.setMatrixAt(i, dummy.matrix)
        }
        rmesh.instanceMatrix.needsUpdate = true
        hadRipples.current = ripples.length > 0
      }
    }
    const feet = tactileLive.footprints
    for (let i = feet.length - 1; i >= 0; i--) {
      feet[i].age += dt
      if (feet[i].age >= feet[i].life) feet.splice(i, 1)
    }
    const fmesh = footMesh.current
    if (fmesh) {
      if (feet.length || hadFeet.current) {
        for (let i = 0; i < 36; i++) {
          const p = feet[i]
          if (p) {
            const left = p.life - p.age
            const fade = Math.min(1, left / 1.5)
            dummy.position.set(p.x, p.y, p.z)
            dummy.rotation.set(0, p.heading, 0)
            dummy.scale.set(0.86 * fade, 1, 1.35 * fade)
          } else {
            dummy.position.set(0, -999, 0)
            dummy.scale.setScalar(0.0001)
            dummy.rotation.set(0, 0, 0)
          }
          dummy.updateMatrix()
          fmesh.setMatrixAt(i, dummy.matrix)
        }
        fmesh.instanceMatrix.needsUpdate = true
        hadFeet.current = feet.length > 0
      }
    }
  })
  return (
    <>
      <primitive object={puddles} />
      <instancedMesh ref={rippleMesh} args={[rippleGeo, rippleMat, MAX_RIPPLES]} frustumCulled={false} renderOrder={3} />
      <instancedMesh ref={footMesh} args={[footGeo, footMat, 36]} frustumCulled={false} renderOrder={2} />
    </>
  )
}

export function StarWorld() {
  useStarsSync()
  return (
    <>
      <KeepsakeStars />
      <GardenBloom />
      <MeadowButterflies />
      <GroveGlow />
      <PondSkips />
      <BeachCastle />
      <DeedLanterns />
      <BonusBlooms />
      <Fireflies />
      <DoorGlow />
      <GuideButterfly />
    </>
  )
}
