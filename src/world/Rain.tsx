import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { useQualityStore } from '../quality/store'
import { envLive } from './envLive'
import { air } from './materials'
import { seeded } from './random'
import { live } from './useIslandStore'

const MAX = 1200

/** Gentle island rain: one Points draw, wrapped around Mochi so it never runs out. */
export function Rain() {
  const level = useQualityStore((s) => s.level)
  const mat = useRef<THREE.ShaderMaterial>(null)
  const points = useMemo(() => {
    const rng = seeded(31)
    const pos = new Float32Array(MAX * 3)
    const seed = new Float32Array(MAX)
    for (let i = 0; i < MAX; i++) {
      pos.set([(rng() - 0.5) * 56, rng.range(0, 28), (rng() - 0.5) * 56], i * 3)
      seed[i] = rng() * 100
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 1))
    return g
  }, [])
  useFrame(() => {
    const m = mat.current
    if (!m) return
    const env = envLive.state
    m.uniforms.uCenter.value.set(live.x, 0, live.z)
    m.uniforms.uIntensity.value = env.rain
    m.uniforms.uWind.value = env.wind
    const qualityShare = level === 'high' ? 1 : 0.55
    points.setDrawRange(0, Math.floor(MAX * qualityShare * env.rain))
  })
  if (level === 'low') return null
  return (
    <points geometry={points} frustumCulled={false}>
      <shaderMaterial
        ref={mat}
        transparent
        depthWrite={false}
        uniforms={{
          uTime: air.uTime,
          uCenter: { value: new THREE.Vector3() },
          uIntensity: { value: 0 },
          uWind: { value: 0.8 },
        }}
        vertexShader={/* glsl */ `
          attribute float aSeed;
          uniform float uTime, uIntensity, uWind;
          uniform vec3 uCenter;
          varying float vA;
          void main() {
            vec3 p = position;
            p.y = 28.0 - mod(28.0 - p.y + uTime * (17.0 + aSeed * 0.12), 28.0);
            p.x += sin( uTime * 0.7 + aSeed ) * 0.4 + (28.0 - p.y) * 0.045 * uWind;
            p.z += cos( uTime * 0.5 + aSeed * 1.3 ) * 0.4;
            vec3 world = uCenter + p;
            vec4 mv = viewMatrix * vec4( world, 1.0 );
            gl_Position = projectionMatrix * mv;
            float dist = -mv.z;
            gl_PointSize = clamp( 260.0 / dist, 1.0, 3.0 );
            vA = uIntensity * ( 1.0 - smoothstep( 18.0, 30.0, dist ) ) * smoothstep( 0.0, 2.0, uIntensity );
          }`}
        fragmentShader={/* glsl */ `
          varying float vA;
          void main() {
            vec2 c = gl_PointCoord - 0.5;
            float a = smoothstep( 0.5, 0.12, length( c * vec2( 2.6, 1.0 ) ) ) * vA * 0.55;
            if ( a < 0.004 ) discard;
            gl_FragColor = vec4( vec3( 0.82, 0.90, 0.97 ), a );
            #include <colorspace_fragment>
          }`}
      />
    </points>
  )
}
