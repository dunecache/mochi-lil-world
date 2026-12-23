import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { srgb } from '../lib/clay'
import { useGameStore } from '../store'
import * as B from './builds'
import { Kit, ball } from './kit'
import { COTTAGE, DOCK, STAIR, STARS, footing, stairY, starsGround, zoneById, type ZoneId } from './layout'
import { air, cloudMaterial, glowMaterial, halo, islandClay } from './materials'
import { seeded } from './random'
import { COTTAGE_Y, LIGHTHOUSE_Y, type World } from './world'
import { LIGHTHOUSE } from './layout'

const TAU = Math.PI * 2

// ---------------------------------------------------------------------------
// Butterflies: flight and wing beats run on the GPU
// ---------------------------------------------------------------------------
export function Butterflies() {
  const mesh = useMemo(() => {
    const homes: [ZoneId, number][] = [['garden', 9], ['meadow', 16], ['cottage', 6], ['strawberry', 5], ['pond', 4], ['stars', 4]]
    const rng = seeded(5)
    const wing = new THREE.Shape()
    wing.moveTo(0, -0.1)
    wing.bezierCurveTo(0.2, 0.35, 0.75, 0.5, 0.72, 0.14)
    wing.bezierCurveTo(0.7, -0.02, 0.42, -0.06, 0.3, -0.07)
    wing.bezierCurveTo(0.66, -0.16, 0.55, -0.6, 0.28, -0.48)
    wing.bezierCurveTo(0.12, -0.4, 0.05, -0.24, 0, -0.1)
    const flat = new THREE.ShapeGeometry(wing, 5).rotateX(Math.PI / 2)
    const kit = new Kit()
      .add(flat, '#FFFFFF')
      .add(flat.clone().scale(-1, 1, 1), '#FFFFFF')
      .add(ball(0.05, 1), '#7A5144', { scale: [0.8, 0.8, 5.4] })
    const g = kit.build()
    const total = homes.reduce((n, [, c]) => n + c, 0)
    const home = new Float32Array(total * 4)
    const tint = new Float32Array(total * 3)
    let i = 0
    for (const [id, n] of homes)
      for (let k = 0; k < n; k++, i++) {
        const z = zoneById[id]
        const a = rng() * TAU
        const r = Math.sqrt(rng()) * z.radius * 0.75
        const [x, zz] = [z.at[0] + Math.cos(a) * r, z.at[1] + Math.sin(a) * r]
        const y = id === 'stars' ? starsGround(x, zz) : Math.max(footing(x, zz).y, 2.5)
        home.set([x, y + rng.range(1.6, 2.9), zz, rng() * 60], i * 4)
        srgb(rng.pick(['#F8A7B4', '#FFD978', '#C9AFF0', '#FFF4E2', '#A9D8F0', '#F7A98C'])).toArray(tint, i * 3)
      }
    g.setAttribute('aHome', new THREE.InstancedBufferAttribute(home, 4))
    g.setAttribute('aTint', new THREE.InstancedBufferAttribute(tint, 3))
    const m = new THREE.ShaderMaterial({
      side: THREE.DoubleSide,
      uniforms: { uTime: air.uTime },
      vertexShader: /* glsl */ `
        attribute vec4 aHome; attribute vec3 aTint; uniform float uTime; varying vec3 vC;
        vec3 fly( float t ) {
          return vec3( sin( t * 0.33 ) * 2.4 + sin( t * 0.91 + 2.0 ) * 0.9, sin( t * 1.9 ) * 0.28 + sin( t * 0.47 ) * 0.5, cos( t * 0.29 ) * 2.4 + cos( t * 0.83 + 1.0 ) * 0.9 );
        }
        void main() {
          float t = uTime + aHome.w;
          vec3 at = fly( t ); vec3 dir = fly( t + 0.12 ) - at;
          float yaw = atan( dir.x, dir.z );
          float beat = 0.35 + 0.95 * abs( sin( t * 7.5 ) ) * ( 0.75 + 0.25 * sin( t * 0.8 ) );
          vec3 p = position;
          float side = sign( p.x ); float w = abs( p.x );
          if ( w > 0.045 ) p = vec3( side * w * cos( beat ), w * sin( beat ), p.z );
          p *= 0.46;
          p = vec3( p.x * cos( yaw ) + p.z * sin( yaw ), p.y, -p.x * sin( yaw ) + p.z * cos( yaw ) );
          vC = color.r > 0.9 ? mix( aTint, aTint * 0.86, smoothstep( 0.3, 0.75, w ) ) : color;
          gl_Position = projectionMatrix * viewMatrix * vec4( aHome.xyz + at + p, 1.0 );
        }`,
      fragmentShader: `varying vec3 vC; void main() { gl_FragColor = vec4( vC, 1.0 ); \n#include <colorspace_fragment>\n }`,
      vertexColors: true,
    })
    const inst = new THREE.InstancedMesh(g, m, total)
    inst.frustumCulled = false
    return inst
  }, [])
  return <primitive object={mesh} />
}

/** Pollen over the flowers, lilac motes round the starry island. */
export function Pollen() {
  const points = useMemo(() => {
    const rng = seeded(11)
    const n = 330
    const pos = new Float32Array(n * 3)
    const seed = new Float32Array(n)
    const tint = new Float32Array(n * 3)
    const zones: [ZoneId, string][] = [['meadow', '#FFF6CF'], ['meadow', '#FFFFFF'], ['garden', '#FFF9DD'], ['grove', '#EAFBE4'], ['strawberry', '#FFF3D0'], ['stars', '#EBD6FF'], ['cottage', '#FFF4D6']]
    for (let i = 0; i < n; i++) {
      const [id, c] = zones[i % zones.length]
      const z = zoneById[id]
      const a = rng() * TAU
      const r = Math.sqrt(rng()) * z.radius * 1.1
      const [x, zz] = [z.at[0] + Math.cos(a) * r, z.at[1] + Math.sin(a) * r]
      pos.set([x, id === 'stars' ? STARS.y + 0.4 : footing(x, zz).y + 0.3, zz], i * 3)
      seed[i] = rng() * 100
      srgb(c).toArray(tint, i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    g.setAttribute('aTint', new THREE.BufferAttribute(tint, 3))
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: { uTime: air.uTime, uScale: { value: 900 } },
      vertexShader: /* glsl */ `
        attribute float aSeed; attribute vec3 aTint; uniform float uTime, uScale; varying float vA; varying vec3 vC;
        void main() {
          float life = fract( aSeed * 0.37 + uTime * 0.035 );
          vec3 p = position + vec3( sin( uTime * 0.3 + aSeed ) * 1.2, life * 4.2, cos( uTime * 0.26 + aSeed * 1.7 ) * 1.2 );
          vA = sin( life * 3.14159 ) * ( 0.55 + 0.45 * sin( uTime * 1.6 + aSeed * 3.0 ) );
          vC = aTint;
          vec4 v = viewMatrix * vec4( p, 1.0 );
          gl_Position = projectionMatrix * v;
          gl_PointSize = clamp( uScale * 0.11 / -v.z, 0.0, 22.0 );
          vA *= 1.0 - smoothstep( 45.0, 80.0, -v.z );
        }`,
      fragmentShader: /* glsl */ `
        varying float vA; varying vec3 vC;
        void main() { float d = length( gl_PointCoord - 0.5 ); gl_FragColor = vec4( vC, vA * ( 1.0 - smoothstep( 0.18, 0.5, d ) ) );
          #include <colorspace_fragment>
        }`,
    })
    const p = new THREE.Points(g, m)
    p.frustumCulled = false
    return p
  }, [])
  useFrame(({ size, viewport }) => {
    ;(points.material as THREE.ShaderMaterial).uniforms.uScale.value = size.height * viewport.dpr
  })
  return <primitive object={points} />
}

// ---------------------------------------------------------------------------
// Clouds, smoke, splash, boat, stars
// ---------------------------------------------------------------------------
export function Clouds({ material }: { material?: THREE.Material } = {}) {
  const ref = useRef<THREE.Group>(null)
  const meshes = useMemo(() => {
    const rng = seeded(33)
    const mat = material ?? cloudMaterial()
    const all = Array.from({ length: 34 }, (_, i) => ({ v: i % 3, a: (i / 34) * TAU + rng.range(-0.12, 0.12), r: rng.range(150, 230), y: i % 2 ? rng.range(9, 30) : rng.range(34, 78), s: rng.range(5.5, 11) }))
    return [0, 1, 2].map((v) => {
      const mine = all.filter((c) => c.v === v)
      const mesh = new THREE.InstancedMesh(B.cloud(v + 1), mat, mine.length)
      const m = new THREE.Matrix4()
      mine.forEach((c, i) =>
        mesh.setMatrixAt(i, m.compose(new THREE.Vector3(Math.cos(c.a) * c.r, c.y, Math.sin(c.a) * c.r), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -c.a + Math.PI / 2, 0)), new THREE.Vector3(c.s, c.s * 0.92, c.s))),
      )
      mesh.frustumCulled = false
      return mesh
    })
  }, [])
  useFrame(({ camera }) => {
    if (!ref.current) return
    ref.current.rotation.y = air.uTime.value * 0.0035
    // Keep the ring of clouds behind the island, even when a narrow window needs a far camera.
    ref.current.scale.setScalar(Math.max(1, Math.hypot(camera.position.x, camera.position.z) / 125))
  })
  return (
    <group ref={ref}>
      {meshes.map((m, i) => (
        <primitive key={i} object={m} />
      ))}
    </group>
  )
}

/** Puffs that swell and vanish: chimney smoke and foam under the waterfall. */
export function Puffs({ splash }: { splash: readonly [number, number, number] }) {
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(new Kit().add(ball(1, 2), '#FFFFFF').build(), cloudMaterial(0), 16)
    m.frustumCulled = false
    return m
  }, [])
  const m4 = useMemo(() => new THREE.Matrix4(), [])
  useFrame(() => {
    const t = air.uTime.value
    for (let i = 0; i < 16; i++) {
      if (i < 7) {
        const life = (t * 0.11 + i / 7) % 1
        const s = (0.16 + 0.42 * life) * Math.min(life * 9, 1) * Math.min((1 - life) * 4, 1)
        m4.makeScale(s, s * 0.9, s).setPosition(COTTAGE[0] + 1.7 + life * 1.5 + Math.sin(t * 0.7 + i) * 0.12, COTTAGE_Y + 6.75 + life * 4.2, COTTAGE[1] - 1.1 + Math.cos(i * 2) * 0.1 - life * 0.5)
      } else {
        const k = i - 7
        const s = 0.42 + 0.14 * Math.sin(t * 2.6 + k * 2.1)
        m4.makeScale(s, s * 0.72, s).setPosition(splash[0] + Math.cos(k * 0.72) * (0.35 + (k % 3) * 0.3), splash[1] + 0.02, splash[2] + (k / 8 - 0.5) * 2.5)
      }
      mesh.setMatrixAt(i, m4)
    }
    mesh.instanceMatrix.needsUpdate = true
  })
  return <primitive object={mesh} />
}

export function Boat() {
  const ref = useRef<THREE.Group>(null)
  const geometry = useMemo(() => B.boat(), [])
  const material = useMemo(() => islandClay({ side: THREE.DoubleSide }), [])
  useFrame(() => {
    const t = air.uTime.value
    if (!ref.current) return
    ref.current.position.y = -0.02 + Math.sin(t * 0.9) * 0.07
    ref.current.rotation.set(Math.sin(t * 0.8 + 1) * 0.035, 2.5, Math.sin(t * 0.65) * 0.05)
  })
  return (
    <group ref={ref} position={[DOCK.to[0] + 2.6, 0, DOCK.to[1] - 2.6]} scale={1.25}>
      <mesh geometry={geometry} material={material} />
    </group>
  )
}

export function Stars() {
  const material = useMemo(() => glowMaterial('#FFDF85', 1.22), [])
  const list = useMemo(() => {
    const ring = Array.from({ length: 9 }, (_, i) => {
      const a = (i / 9) * TAU + 0.3
      return { at: new THREE.Vector3(STARS.x + Math.cos(a) * (7.6 + (i % 3) * 1.1), STARS.y + 3 + ((i * 5) % 7) * 0.62, STARS.z + Math.sin(a) * (7.6 + (i % 2) * 1.4)), s: 0.3 + (i % 3) * 0.13, k: i }
    })
    const guide = [0.16, 0.34, 0.52, 0.7, 0.86].map((t, i) => {
      const p = STAIR.points[Math.round(t * (STAIR.points.length - 1))]
      return { at: new THREE.Vector3(p[0] + (i % 2 ? 1.7 : -1.7), stairY(t) + 1.7, p[1] + (i % 2 ? -1.2 : 1.2)), s: 0.22, k: i + 20 }
    })
    return [...ring, ...guide]
  }, [])
  const mesh = useMemo(() => {
    const m = new THREE.InstancedMesh(B.star(), material, list.length)
    m.frustumCulled = false
    return m
  }, [material, list])
  const o = useMemo(() => new THREE.Object3D(), [])
  useFrame(({ camera }) => {
    const t = air.uTime.value
    list.forEach(({ at, s, k }, i) => {
      o.position.set(at.x, at.y + Math.sin(t * 0.8 + k * 1.3) * 0.22, at.z)
      // Always show their faces, rocking gently.
      o.lookAt(camera.position)
      o.rotateY(0.45 * Math.sin(t * 0.5 + k * 2))
      o.rotateZ(0.16 * Math.sin(t * 0.7 + k))
      o.scale.setScalar(s * (1 + 0.07 * Math.sin(t * 2.1 + k * 2)))
      o.updateMatrix()
      mesh.setMatrixAt(i, o.matrix)
    })
    mesh.instanceMatrix.needsUpdate = true
  })
  return (
    <>
      <primitive object={mesh} />
      {list.map(({ at, s }, i) => (
        <Glow key={i} at={[at.x, at.y, at.z]} size={s * 6.5} colour="#FFE3A0" strength={0.42} />
      ))}
    </>
  )
}

export function Glow({ at, size, colour, strength = 0.5 }: { at: readonly [number, number, number]; size: number; colour: string; strength?: number }) {
  const material = useMemo(() => new THREE.SpriteMaterial({ map: halo(), color: srgb(colour), opacity: strength, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }), [colour, strength])
  return <sprite position={[at[0], at[1], at[2]]} scale={size} material={material} userData={{ baseOpacity: strength }} />
}

/** Every warm light on the island; brightens gently as keepsake stars are found. */
export function Lights({ world, phone = false }: { world: World; phone?: boolean }) {
  const front = COTTAGE[1] + 3
  const group = useRef<THREE.Group>(null)
  const warm = useRef(1)
  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20)
    const stars = useGameStore.getState().stars.length
    warm.current = THREE.MathUtils.damp(warm.current, 1 + (stars / 6) * 0.9, 1.2, dt)
    const g = group.current
    if (!g) return
    g.traverse((o) => {
      const base = o.userData.baseOpacity as number | undefined
      if (o instanceof THREE.Sprite && base !== undefined) {
        ;(o.material as THREE.SpriteMaterial).opacity = Math.min(1, base * warm.current)
      }
      const baseI = o.userData.baseIntensity as number | undefined
      if (o instanceof THREE.PointLight && baseI !== undefined) o.intensity = baseI * warm.current
    })
  })
  return (
    <group ref={group}>
      {[-1.87, 1.87].map((x) => (
        <Glow key={x} at={[x, COTTAGE_Y + 1.95, front]} size={3.4} colour="#FFC36B" strength={0.5} />
      ))}
      <Glow at={[0, COTTAGE_Y + 4.12, front]} size={2.2} colour="#FFC36B" strength={0.45} />
      <Glow at={[LIGHTHOUSE[0], LIGHTHOUSE_Y + 9.3, LIGHTHOUSE[1]]} size={7} colour="#FFD98A" strength={0.55} />
      {world.plan.lamps.map((l, i) => (
        <Glow key={i} at={[l.x + Math.cos(l.ry) * 0.5, l.y + 1.66, l.z - Math.sin(l.ry) * 0.5]} size={1.7} colour="#FFD08A" strength={0.42} />
      ))}
      <Glow at={[STARS.x + 1.2, STARS.y + 5, STARS.z - 1.6]} size={11} colour="#D9B8FF" strength={0.22} />
      {!phone && <pointLight position={[0, COTTAGE_Y + 1.8, front + 1]} color="#FFC57A" intensity={5} distance={6} decay={1.6} userData={{ baseIntensity: 5 }} />}
      {!phone && <pointLight position={[STARS.x, STARS.y + 4, STARS.z + 1]} color="#D3B2FF" intensity={3.2} distance={9} decay={1.4} userData={{ baseIntensity: 3.2 }} />}
    </group>
  )
}

/** Soft shafts of light between the mushrooms. */
export function Sunbeams() {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: { uTime: air.uTime, uTint: { value: srgb('#FFF6D2') } },
        vertexShader: `varying vec2 vUv; varying vec3 vN, vV; varying float vS; void main() { vUv = uv; vec4 w = modelMatrix * vec4( position, 1.0 ); vS = modelMatrix[3].x; vN = normalize( mat3( modelMatrix ) * normal ); vV = normalize( cameraPosition - w.xyz ); gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: /* glsl */ `
          varying vec2 vUv; varying vec3 vN, vV; varying float vS; uniform float uTime; uniform vec3 uTint;
          void main() {
            float soft = pow( abs( dot( normalize( vN ), normalize( vV ) ) ), 2.2 );
            float a = soft * smoothstep( 0.0, 0.35, vUv.y ) * ( 1.0 - smoothstep( 0.55, 1.0, vUv.y ) ) * ( 0.75 + 0.25 * sin( uTime * 0.5 + vS ) );
            gl_FragColor = vec4( uTint, a * 0.17 );
            #include <colorspace_fragment>
          }`,
      }),
    [],
  )
  const [gx, gz] = zoneById.grove.at
  return (
    <group>
      {([[-3.4, 1.8, 1.1], [1.6, -2.4, 1.35], [4.2, 2.6, 0.9], [-0.6, 4, 0.8], [-1.8, -5, 1]] as const).map(([x, z, w], i) => (
        <mesh key={i} position={[gx + x - 1.8, 8.2, gz + z + 2]} rotation={[0.4, 0, 0.35]} scale={[w, 1, w]} material={material}>
          <cylinderGeometry args={[0.75, 1.5, 11.5, 20, 1, true]} />
        </mesh>
      ))}
    </group>
  )
}
