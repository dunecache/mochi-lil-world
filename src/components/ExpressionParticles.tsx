import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { createClay, NO_CONTACT_LAYER, srgb, type ClayMaterial } from '../lib/clay'
import { useDemoStore, type Expression } from '../store/useDemoStore'

type Kind = 'z' | 'plus' | 'bang' | 'star'

interface Particle {
  kind: Kind
  born: number
  life: number
  from: THREE.Vector3
  velocity: THREE.Vector3
  gravity: number
  size: number
  spin: number
  tilt: number
}

const POOL = 40
const CROWN = new THREE.Vector3(0, 1.75, 0.1)

const extrude = (shapes: THREE.Shape[], depth: number, bevel: number) => {
  const g = new THREE.ExtrudeGeometry(shapes, {
    depth,
    bevelEnabled: true,
    bevelSize: bevel,
    bevelThickness: bevel,
    bevelSegments: 4,
    curveSegments: 10,
  })
  g.center()
  return g
}

const poly = (pts: [number, number][]) => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)))

/** Chunky bevelled glyphs, all about 1 unit tall. */
function buildGlyphs(): Record<Kind, THREE.BufferGeometry> {
  const z = poly([
    [-0.34, 0.42], [0.34, 0.42], [0.34, 0.24], [-0.08, -0.24], [0.34, -0.24], [0.34, -0.42],
    [-0.34, -0.42], [-0.34, -0.24], [0.08, 0.24], [-0.34, 0.24],
  ])
  const a = 0.11
  const b = 0.38
  const plus = poly([[-a, b], [a, b], [a, a], [b, a], [b, -a], [a, -a], [a, -b], [-a, -b], [-a, -a], [-b, -a], [-b, a], [-a, a]])
  const stroke = poly([[-0.12, 0.44], [0.12, 0.44], [0.07, -0.1], [-0.07, -0.1]])
  const dot = new THREE.Shape()
  dot.absarc(0, -0.34, 0.1, 0, Math.PI * 2)
  const star = new THREE.Shape()
  star.moveTo(0, 0.5)
  for (let i = 0; i < 4; i++) {
    const end = Math.PI / 2 - ((i + 1) * Math.PI) / 2
    star.quadraticCurveTo(0, 0, Math.cos(end) * 0.5, Math.sin(end) * 0.5)
  }
  return {
    z: extrude([z], 0.12, 0.06),
    plus: extrude([plus], 0.12, 0.07),
    bang: extrude([stroke, dot], 0.12, 0.06),
    star: extrude([star], 0.04, 0.05),
  }
}

const COLOURS: Record<Kind, THREE.Color> = {
  z: srgb('#6A6477'),
  plus: srgb('#F58C9C'),
  bang: srgb('#F58C9C'),
  // Above 1.0 on purpose: the only thing in the scene bright enough to trigger bloom.
  star: srgb('#FFD884').multiplyScalar(1.25),
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)

export function ExpressionParticles() {
  const glyphs = useMemo(buildGlyphs, [])
  const materials = useMemo(
    () => Array.from({ length: POOL }, () => createClay({ transparent: true, wrap: 0.8, emissive: '#000000' })),
    [],
  )
  const meshes = useRef<(THREE.Mesh | null)[]>([])
  const pool = useRef<(Particle | null)[]>(Array(POOL).fill(null))
  const cursor = useRef(0)
  const time = useRef(0)
  const emitter = useRef({ next: 0, count: 0, last: 'Neutral' as Expression, lastTick: 0 })

  useEffect(
    () => () => {
      Object.values(glyphs).forEach((g) => g.dispose())
      materials.forEach((m) => m.dispose())
    },
    [glyphs, materials],
  )

  const spawn = (p: Particle) => {
    const i = cursor.current
    cursor.current = (i + 1) % POOL
    pool.current[i] = p
    const mesh = meshes.current[i]
    const mat = materials[i] as ClayMaterial
    if (!mesh) return
    mesh.geometry = glyphs[p.kind]
    mat.color.copy(COLOURS[p.kind])
    mat.emissive.copy(COLOURS[p.kind]).multiplyScalar(p.kind === 'star' ? 0.55 : 0.12)
  }

  const burst = (now: number, count: number, reach: number) => {
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + rand(-0.15, 0.15)
      const dir = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.75 + 0.4, rand(-0.1, 0.45)).normalize()
      spawn({
        kind: i % 3 === 0 ? 'plus' : 'star',
        born: now + rand(0, 0.08),
        life: rand(0.8, 1.25),
        from: CROWN.clone().addScaledVector(dir, 0.85),
        velocity: dir.multiplyScalar(rand(1.1, 1.8) * reach),
        gravity: 0.8,
        size: i % 3 === 0 ? rand(0.12, 0.17) : rand(0.16, 0.27),
        spin: rand(-2.5, 2.5),
        tilt: rand(-0.4, 0.4),
      })
    }
  }

  useFrame(({ camera }, delta) => {
    // Own clock with a capped step, so a stalled or backgrounded tab never skips a burst.
    const now = (time.current += Math.min(delta, 1 / 20))
    const { expression, expressionTick } = useDemoStore.getState()
    const e = emitter.current

    if (expressionTick !== e.lastTick) {
      e.lastTick = expressionTick
      e.last = expression
      e.next = now + (expression === 'Sleepy' ? 0.5 : 0.35)
      e.count = 0
      if (expression === 'Happy') burst(now + 0.12, 11, 0.85)
      if (expression === 'Excited') burst(now + 0.12, 18, 1.15)
    }

    if (now > e.next) {
      const n = e.count++
      if (expression === 'Sleepy') {
        // Three sizes in rotation, drifting up and to the right as on the sheet.
        const step = n % 3
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
        const near = new THREE.Vector3(0, 0, 0.6).applyQuaternion(camera.quaternion) // clear of the hat brim
        spawn({
          kind: 'z', born: now, life: 2.9,
          from: new THREE.Vector3(0, 1.94, 0).addScaledVector(right, 0.76).add(near),
          velocity: right.clone().multiplyScalar(0.07).add(new THREE.Vector3(0, 0.19, 0)),
          gravity: 0, size: 0.125 + step * 0.03, spin: 0, tilt: -0.12 + step * 0.1,
        })
        e.next = now + 1
      } else if (expression === 'Excited' || expression === 'Happy') {
        const side = n % 2 ? 1 : -1
        const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion)
        const loud = expression === 'Excited'
        spawn({
          kind: loud && n % 3 === 0 ? 'bang' : 'plus', born: now, life: 1.7,
          from: new THREE.Vector3(0, rand(2.0, 2.3), 0.1).addScaledVector(right, side * rand(0.72, 0.98)),
          velocity: right.clone().multiplyScalar(side * 0.12).add(new THREE.Vector3(0, 0.34, 0)),
          gravity: 0, size: loud ? rand(0.17, 0.23) : rand(0.11, 0.15), spin: 0, tilt: side * -0.22 + rand(-0.15, 0.15),
        })
        e.next = now + (loud ? 0.42 : 0.95)
      } else e.next = Infinity
    }

    pool.current.forEach((p, i) => {
      const mesh = meshes.current[i]
      if (!mesh) return
      const age = p ? (now - p.born) / p.life : 1
      mesh.visible = !!p && age >= 0 && age < 1
      if (!p || !mesh.visible) return
      const t = age * p.life
      mesh.position.copy(p.from).addScaledVector(p.velocity, p.gravity ? (1 - Math.exp(-2.2 * t)) / 2.2 : t)
      mesh.position.y -= 0.5 * p.gravity * t * t
      if (p.kind === 'z') mesh.position.x += Math.sin(t * 2.4) * 0.035
      mesh.quaternion.copy(camera.quaternion)
      mesh.rotateZ(p.tilt + p.spin * t + (p.kind === 'z' ? Math.sin(t * 1.8) * 0.12 : 0))
      mesh.rotateY(Math.sin(t * 2 + i) * 0.35)
      const pop = Math.min(age / 0.14, 1)
      const grow = p.kind === 'z' ? 0.7 + 0.5 * age : 1 - Math.max(age - 0.6, 0) * (p.gravity ? 2.2 : 0.4)
      mesh.scale.setScalar(p.size * grow * (1 + 0.6 * Math.sin(pop * Math.PI)) * pop)
      materials[i].opacity = Math.min(1, (1 - age) / 0.4)
    })
  })

  return (
    <group>
      {materials.map((mat, i) => (
        <mesh
          key={i}
          ref={(m) => {
            meshes.current[i] = m
            m?.layers.set(NO_CONTACT_LAYER)
          }}
          material={mat}
          geometry={glyphs.star}
          visible={false}
          raycast={() => null}
        />
      ))}
    </group>
  )
}
