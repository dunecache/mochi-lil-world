import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { srgb } from '../lib/clay'
import { useGameStore } from '../store'
import { footing, smooth } from './layout'
import { ball, Kit } from './kit'
import { air, islandClay } from './materials'
import { fx } from './fx'
import { live } from './useIslandStore'

const TAU = Math.PI * 2
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))

function wing(mirror: boolean, tone: string) {
  const shape = new THREE.Shape()
  shape.moveTo(0, -0.1)
  shape.bezierCurveTo(0.2, 0.35, 0.75, 0.5, 0.72, 0.14)
  shape.bezierCurveTo(0.7, -0.02, 0.42, -0.06, 0.3, -0.07)
  shape.bezierCurveTo(0.66, -0.16, 0.55, -0.6, 0.28, -0.48)
  shape.bezierCurveTo(0.12, -0.4, 0.05, -0.24, 0, -0.1)
  const flat = new THREE.ShapeGeometry(shape, 5).rotateX(Math.PI / 2)
  if (mirror) flat.scale(-1, 1, 1)
  const k = new Kit().add(flat, tone)
  k.add(ball(0.13, 1), '#FFF4D8', { at: [mirror ? -0.34 : 0.34, 0.015, 0.08], scale: [1, 0.16, 1] })
  return k.build()
}

interface Perch {
  group: THREE.Group | null
  l: THREE.Mesh | null
  r: THREE.Mesh | null
}

/** With the flower crown on, two butterflies drift over and settle on Mochi's head. */
function CrownButterflies({ active }: { active: boolean }) {
  const material = useMemo(() => islandClay({ foliage: true, yields: false }), [])
  const wingsR = useMemo(() => [wing(false, '#FFE08A'), wing(false, '#F9B6C8')], [])
  const wingsL = useMemo(() => [wing(true, '#FFE08A'), wing(true, '#F9B6C8')], [])
  const body = useMemo(() => new Kit().add(ball(0.07, 1), '#74503F', { scale: [0.85, 0.85, 4.8] }).build(), [])
  const refs = useRef<Perch[]>([{ group: null, l: null, r: null }, { group: null, l: null, r: null }])
  const state = useRef([
    { x: 0, y: 0, z: 0, yaw: 0, init: false },
    { x: 0, y: 0, z: 0, yaw: 0, init: false },
  ])

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const t = air.uTime.value
    for (let i = 0; i < 2; i++) {
      const r = refs.current[i]
      const st = state.current[i]
      if (!r.group) continue
      r.group.visible = active
      if (!active) {
        st.init = false
        continue
      }
      const period = 11.4 + i * 1.5
      const cycle = (((t + i * 4.3) % period) + period) % period
      const land = smooth(6.9, 8.1, cycle) * (1 - smooth(10.2, 11.0, cycle))
      const ang = t * (1.5 + i * 0.32) + i * 2.6
      const orbitR = 1.05 + 0.22 * Math.sin(t * 0.8 + i)
      const ox = live.x + Math.cos(ang) * orbitR
      const oz = live.z + Math.sin(ang) * orbitR
      const oy = live.y + 1.3 + Math.sin(t * 2.1 + i * 1.7) * 0.2
      // Perch on top of the crown, slightly left and right of the head.
      const h = live.heading
      const side = i ? 0.17 : -0.15
      const px = live.x + Math.cos(h) * side + Math.sin(h) * 0.06
      const pz = live.z - Math.sin(h) * side + Math.cos(h) * 0.06
      const py = live.y + 1.02 + Math.sin(t * 2.2 + i) * 0.012
      const x = ox + (px - ox) * land
      const y = oy + (py - oy) * land
      const z = oz + (pz - oz) * land
      if (!st.init) {
        st.x = x
        st.y = y
        st.z = z
        st.yaw = Math.atan2(live.x - x, live.z - z)
        st.init = true
      }
      const k = 1 - Math.exp(-dt * (land > 0.4 ? 8 : 3.1))
      const nx = st.x + (x - st.x) * k
      const ny = st.y + (y - st.y) * k
      const nz = st.z + (z - st.z) * k
      const dx = nx - st.x
      const dz = nz - st.z
      const want = Math.hypot(dx, dz) > 0.0008 ? Math.atan2(dx, dz) : Math.atan2(live.x - nx, live.z - nz)
      st.yaw += turn(st.yaw, want) * Math.min(dt * (land > 0.5 ? 7 : 3.4), 1)
      st.x = nx
      st.y = ny
      st.z = nz
      r.group.position.set(st.x, st.y, st.z)
      r.group.rotation.set((1 - land) * Math.sin(t * 3 + i) * 0.12, st.yaw, 0, 'YXZ')
      const flap = land > 0.82 ? 0.2 + 0.12 * Math.sin(t * 2.2 + i) : 0.36 + 0.6 * Math.abs(Math.sin(t * 11 + i * 1.8))
      if (r.r) r.r.rotation.z = flap
      if (r.l) r.l.rotation.z = -flap
    }
  })

  return (
    <>
      {[0, 1].map((i) => (
        <group
          key={i}
          visible={false}
          scale={0.72}
          ref={(g) => {
            refs.current[i].group = g
          }}
        >
          <mesh geometry={body} material={material} />
          <mesh
            geometry={wingsR[i]}
            material={material}
            ref={(m) => {
              refs.current[i].r = m
            }}
          />
          <mesh
            geometry={wingsL[i]}
            material={material}
            ref={(m) => {
              refs.current[i].l = m
            }}
          />
        </group>
      ))}
    </>
  )
}

const SECRET_SPOTS: readonly [number, number, string][] = [
  [-7.6, -8.4, '#FFE7A0'],
  [6.9, -9.9, '#BDEBD8'],
  [-34.4, 11.2, '#FFE7A0'],
  [1.6, -37.4, '#FFC7D4'],
  [-27.8, -29.4, '#D9C2FF'],
  [35.4, -14.2, '#BDEBD8'],
  [43.6, 14.4, '#FFE7A0'],
  [25.4, 34.2, '#D9C2FF'],
  [-37, -51.4, '#D9C2FF'],
  [-41.6, -48.6, '#FFE7A0'],
  [-12.4, 25.8, '#BDEBD8'],
  [31.8, 12.6, '#FFC7D4'],
]

/** Secret sparkles the glasses reveal around the island. */
function SecretSparkles({ active }: { active: boolean }) {
  const points = useMemo(() => {
    const n = SECRET_SPOTS.length
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    const tint = new Float32Array(n * 3)
    SECRET_SPOTS.forEach(([x, z, hex], i) => {
      pos.set([x, footing(x, z).y + 1.25 + (i % 3) * 0.28, z], i * 3)
      seed[i] = i * 1.73 + 0.4
      srgb(hex).toArray(tint, i * 3)
    })
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: air.uTime, uScale: { value: 900 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; attribute vec3 aTint; uniform float uTime, uScale; varying float vA; varying vec3 vC;
        void main() {
          vec3 p = position + vec3( sin( uTime * 0.7 + aSeed ) * 0.22, sin( uTime * 1.15 + aSeed * 2.0 ) * 0.16, cos( uTime * 0.6 + aSeed * 1.3 ) * 0.22 );
          vec4 mv = viewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * mv;
          float t = sin( uTime * 2.1 + aSeed * 3.1 );
          vA = 0.34 + 0.66 * smoothstep( -0.15, 1.0, t );
          vC = aTint * ( 1.35 + 0.55 * t );
          gl_PointSize = clamp( uScale * 0.2 / -mv.z, 0.0, 64.0 );
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main() {
          float d = length( gl_PointCoord - 0.5 );
          float core = 1.0 - smoothstep( 0.0, 0.2, d );
          float halo = 1.0 - smoothstep( 0.08, 0.5, d );
          gl_FragColor = vec4( vC * ( 0.8 + 0.9 * core ), vA * ( core + halo * 0.55 ) );
          #include <colorspace_fragment>
        }`,
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    p.visible = active
    return p
  }, [])
  useFrame(({ size, viewport }) => {
    points.visible = active
    ;(points.material as THREE.ShaderMaterial).uniforms.uScale.value = size.height * viewport.dpr
  })
  return <primitive object={points} />
}

/** Wizard hat magic: twinkles around Mochi's head and the hamster ball. */
function WizardTwinkles({ active }: { active: boolean }) {
  const headClock = useRef(0)
  const ballClock = useRef(0)
  useFrame((_, rawDelta) => {
    if (!active) return
    const dt = Math.min(rawDelta, 1 / 20)
    headClock.current += dt
    if (headClock.current > 0.16) {
      headClock.current = 0
      const a = Math.random() * TAU
      const r = 0.18 + Math.random() * 0.34
      fx.emit({
        kind: 'sparkle',
        x: live.x + Math.cos(a) * r,
        y: live.y + 0.92 + Math.random() * 0.3,
        z: live.z + Math.sin(a) * r,
        color: Math.random() < 0.55 ? '#FFE7A0' : '#E3C7FF',
      })
    }
    ballClock.current += dt
    if (ballClock.current > 0.22) {
      ballClock.current = 0
      fx.emit({
        kind: 'sparkle',
        x: live.bx + (Math.random() - 0.5) * 1.1,
        y: live.by + (Math.random() - 0.15) * 1.2,
        z: live.bz + (Math.random() - 0.5) * 1.1,
        color: Math.random() < 0.55 ? '#FFE7A0' : '#D9C4FF',
      })
    }
  })
  return null
}

/** Outfits act like toys: each worn accessory changes what the island does around Mochi. */
export function Outfits() {
  const equipped = useGameStore((s) => s.equipped)
  const crown = equipped.includes('flower_crown')
  const glasses = equipped.includes('glasses')
  const hat = equipped.includes('wizard_hat')
  return (
    <>
      <CrownButterflies active={crown} />
      <SecretSparkles active={glasses} />
      <WizardTwinkles active={hat} />
    </>
  )
}
