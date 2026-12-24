import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { heartShape, puffy } from './kit'
import { fx } from './fx'

const BITS = 144
const HEARTS = 24
const TAU = Math.PI * 2

interface Bit {
  alive: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  gravity: number
  drag: number
  twinkle: boolean
  phase: number
  color: THREE.Color
}

interface Heart {
  alive: boolean
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  age: number
  life: number
  size: number
  rot: number
  spin: number
  phase: number
  color: THREE.Color
}

const rand = (a: number, b: number) => a + Math.random() * (b - a)
const berryTones = ['#EE5F67', '#F4737A', '#FFE3A0', '#8ED07F', '#F8A7B3']
const crumbTones = ['#E9B877', '#C98A58', '#FFF1D6', '#EE5F67']
const magicTones = ['#FFF1B8', '#FFD978', '#D9C4FF', '#FFC7D4']
const heartTones = ['#F598A5', '#F7B0B9', '#FFD3D8']
const unlockTones = ['#FFD978', '#F598A5', '#D9C4FF', '#BDEBD8', '#FFF1B8']
const petalTones = ['#F9B6C8', '#FFF4E2', '#FFD978', '#F48FA2', '#D9C6F6']
const splashTones = ['#C6EFE8', '#FFFFFF', '#9FD8E8', '#E6F3EE']
const bubbleTones = ['#E3F9FD', '#FFFFFF', '#BBEFF7', '#D6F5FA']

const pick = (tones: readonly string[]) => new THREE.Color(tones[(Math.random() * tones.length) | 0])

/** Little clay bits and floating hearts for pickups, munching, reactions and magic. */
export function Effects() {
  const bits = useRef<(Bit | null)[]>(Array(BITS).fill(null))
  const hearts = useRef<(Heart | null)[]>(Array(HEARTS).fill(null))
  const bitCursor = useRef(0)
  const heartCursor = useRef(0)
  const bitCount = useRef(0)
  const heartCount = useRef(0)
  const bitMesh = useRef<THREE.InstancedMesh>(null)
  const heartMesh = useRef<THREE.InstancedMesh>(null)
  const dummy = useMemo(() => new THREE.Object3D(), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const qz = useMemo(() => new THREE.Quaternion(), [])
  const zAxis = useMemo(() => new THREE.Vector3(0, 0, 1), [])
  const white = useMemo(() => new THREE.Color('#FFFFFF'), [])

  const bitGeometry = useMemo(() => new THREE.IcosahedronGeometry(1, 0), [])
  const heartGeometry = useMemo(() => puffy(heartShape(1), 0.34, 0.12), [])
  const bitMaterial = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), [])
  const heartMaterial = useMemo(() => new THREE.MeshBasicMaterial({ toneMapped: false }), [])

  const spawnBit = (props: Omit<Bit, 'alive' | 'color'> & { color: THREE.Color }) => {
    const i = bitCursor.current
    bitCursor.current = (i + 1) % BITS
    if (!bits.current[i]?.alive) bitCount.current += 1
    bits.current[i] = { ...props, alive: true }
    bitMesh.current?.setColorAt(i, props.color)
    if (bitMesh.current?.instanceColor) bitMesh.current.instanceColor.needsUpdate = true
  }

  const spawnHeart = (props: Omit<Heart, 'alive' | 'color'> & { color: THREE.Color }) => {
    const i = heartCursor.current
    heartCursor.current = (i + 1) % HEARTS
    if (!hearts.current[i]?.alive) heartCount.current += 1
    hearts.current[i] = { ...props, alive: true }
    heartMesh.current?.setColorAt(i, props.color)
    if (heartMesh.current?.instanceColor) heartMesh.current.instanceColor.needsUpdate = true
  }

  const handle = (burst: (typeof fx.queue)[number]) => {
    const power = burst.power ?? 1
    const { x, y, z } = burst
    if (burst.kind === 'heart') {
      const count = burst.count ?? 4
      for (let i = 0; i < count; i++) {
        const a = (i / count) * TAU + rand(-0.4, 0.4)
        spawnHeart({
          x: x + rand(-0.3, 0.3),
          y: y + rand(0, 0.25),
          z: z + rand(-0.3, 0.3),
          vx: Math.cos(a) * rand(0.18, 0.5),
          vy: rand(0.6, 1.05) * power,
          vz: Math.sin(a) * rand(0.12, 0.34),
          age: 0,
          life: rand(1.15, 1.65),
          size: rand(0.11, 0.19) * power,
          rot: rand(-0.4, 0.4),
          spin: rand(-1.2, 1.2),
          phase: rand(0, TAU),
          color: pick(burst.color ? [burst.color] : heartTones),
        })
      }
      return
    }
    const count = burst.count ?? (burst.kind === 'berry' ? 10 : burst.kind === 'crumb' ? 5 : burst.kind === 'unlock' ? 18 : burst.kind === 'petal' ? 4 : burst.kind === 'splash' ? 7 : burst.kind === 'bubble' ? 3 : 1)
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU)
      if (burst.kind === 'berry') {
        const speed = rand(0.8, 2.0) * power
        spawnBit({
          x: x + rand(-0.12, 0.12), y: y + rand(-0.08, 0.12), z: z + rand(-0.12, 0.12),
          vx: Math.cos(a) * speed, vy: rand(1.3, 2.9) * power, vz: Math.sin(a) * speed,
          age: 0, life: rand(0.55, 0.95), size: rand(0.055, 0.115) * power,
          gravity: 5.4, drag: 1.5, twinkle: false, phase: 0,
          color: pick(burst.color ? [burst.color] : berryTones),
        })
      } else if (burst.kind === 'crumb') {
        const speed = rand(0.55, 1.45) * power
        spawnBit({
          x: x + rand(-0.1, 0.1), y: y + rand(-0.05, 0.08), z: z + rand(-0.1, 0.1),
          vx: Math.cos(a) * speed, vy: rand(0.9, 1.85) * power, vz: Math.sin(a) * speed,
          age: 0, life: rand(0.45, 0.78), size: rand(0.038, 0.075) * power,
          gravity: 5.8, drag: 1.1, twinkle: false, phase: 0,
          color: pick(burst.color ? [burst.color] : crumbTones),
        })
      } else if (burst.kind === 'unlock') {
        const speed = rand(0.8, 2.1) * power
        spawnBit({
          x, y: y + rand(-0.1, 0.15), z,
          vx: Math.cos(a) * speed, vy: rand(1.3, 3.3) * power, vz: Math.sin(a) * speed,
          age: 0, life: rand(0.95, 1.55), size: rand(0.06, 0.12) * power,
          gravity: 2.1, drag: 1.2, twinkle: true, phase: rand(0, TAU),
          color: pick(burst.color ? [burst.color] : unlockTones),
        })
      } else if (burst.kind === 'petal') {
        const speed = rand(0.35, 1.0) * power
        spawnBit({
          x: x + rand(-0.18, 0.18), y: y + rand(0, 0.18), z: z + rand(-0.18, 0.18),
          vx: Math.cos(a) * speed * 0.65, vy: rand(0.4, 1.0) * power, vz: Math.sin(a) * speed * 0.65,
          age: 0, life: rand(1.1, 1.9), size: rand(0.045, 0.08) * power,
          gravity: 0.7, drag: 2.2, twinkle: false, phase: rand(0, TAU),
          color: pick(burst.color ? [burst.color] : petalTones),
        })
      } else if (burst.kind === 'splash') {
        const speed = rand(0.5, 1.4) * power
        spawnBit({
          x: x + rand(-0.15, 0.15), y: y + rand(0, 0.08), z: z + rand(-0.15, 0.15),
          vx: Math.cos(a) * speed * 0.7, vy: rand(0.75, 1.75) * power, vz: Math.sin(a) * speed * 0.7,
          age: 0, life: rand(0.35, 0.65), size: rand(0.035, 0.07) * power,
          gravity: 6, drag: 1.2, twinkle: false, phase: 0,
          color: pick(burst.color ? [burst.color] : splashTones),
        })
      } else if (burst.kind === 'bubble') {
        const speed = rand(0.08, 0.28) * power
        spawnBit({
          x: x + rand(-0.18, 0.18), y: y + rand(-0.08, 0.14), z: z + rand(-0.18, 0.18),
          vx: Math.cos(a) * speed, vy: rand(0.45, 0.92) * power, vz: Math.sin(a) * speed,
          age: 0, life: rand(0.55, 1.05), size: rand(0.032, 0.068) * power,
          gravity: -0.75, drag: 1.6, twinkle: true, phase: rand(0, TAU),
          color: pick(burst.color ? [burst.color] : bubbleTones),
        })
      } else {
        spawnBit({
          x: x + rand(-0.28, 0.28), y: y + rand(-0.22, 0.28), z: z + rand(-0.28, 0.28),
          vx: rand(-0.22, 0.22), vy: rand(0.1, 0.42), vz: rand(-0.22, 0.22),
          age: 0, life: rand(0.6, 1.05), size: rand(0.035, 0.07) * power,
          gravity: 0, drag: 0.5, twinkle: true, phase: rand(0, TAU),
          color: pick(burst.color ? [burst.color] : magicTones),
        })
      }
    }
  }

  useFrame(({ camera }, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    if (fx.queue.length) {
      for (const burst of fx.queue) handle(burst)
      fx.queue.length = 0
    }

    // bits
    if (bitMesh.current && bitCount.current > 0) {
      const mesh = bitMesh.current
      for (let i = 0; i < BITS; i++) {
        const p = bits.current[i]
        if (!p) {
          dummy.position.set(0, 0, 0)
          dummy.rotation.set(0, 0, 0)
          dummy.scale.setScalar(0)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          continue
        }
        p.age += dt
        if (p.age >= p.life) {
          bits.current[i] = null
          bitCount.current -= 1
          dummy.scale.setScalar(0)
          dummy.position.set(0, 0, 0)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          continue
        }
        const damp = Math.exp(-p.drag * dt)
        p.vx *= damp
        p.vz *= damp
        p.vy -= p.gravity * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        const t = p.age / p.life
        const pop = Math.min(p.age / 0.08, 1)
        const fade = 1 - Math.max((t - 0.62) / 0.38, 0)
        const twinkle = p.twinkle ? 0.62 + 0.38 * Math.sin(p.age * 22 + p.phase) : 1
        dummy.position.set(p.x, p.y, p.z)
        dummy.rotation.set(0, 0, 0)
        dummy.scale.setScalar(Math.max(p.size * pop * fade * twinkle, 0.0001))
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }

    // hearts
    if (heartMesh.current && heartCount.current > 0) {
      const mesh = heartMesh.current
      for (let i = 0; i < HEARTS; i++) {
        const p = hearts.current[i]
        if (!p) {
          dummy.scale.setScalar(0)
          dummy.position.set(0, 0, 0)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          continue
        }
        p.age += dt
        if (p.age >= p.life) {
          hearts.current[i] = null
          heartCount.current -= 1
          dummy.scale.setScalar(0)
          dummy.position.set(0, 0, 0)
          dummy.updateMatrix()
          mesh.setMatrixAt(i, dummy.matrix)
          continue
        }
        const damp = Math.exp(-0.9 * dt)
        p.vx *= damp
        p.vz *= damp
        p.vy += 0.12 * dt
        p.x += (p.vx + Math.sin(p.age * 3.2 + p.phase) * 0.12) * dt
        p.y += p.vy * dt
        p.z += p.vz * dt
        const t = p.age / p.life
        const pop = Math.min(p.age / 0.12, 1)
        const fade = 1 - Math.max((t - 0.58) / 0.42, 0)
        dummy.position.set(p.x, p.y, p.z)
        q.copy(camera.quaternion).multiply(qz.setFromAxisAngle(zAxis, p.rot + p.spin * p.age + Math.sin(p.age * 2.4 + p.phase) * 0.18))
        dummy.quaternion.copy(q)
        dummy.scale.setScalar(Math.max(p.size * pop * fade, 0.0001))
        dummy.updateMatrix()
        mesh.setMatrixAt(i, dummy.matrix)
      }
      mesh.instanceMatrix.needsUpdate = true
    }
  })

  const ref = (mesh: THREE.InstancedMesh | null, kind: 'bits' | 'hearts') => {
    if (!mesh) return
    if (kind === 'bits') {
      bitMesh.current = mesh
      bitCount.current = 0
    } else {
      heartMesh.current = mesh
      heartCount.current = 0
    }
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    for (let i = 0; i < mesh.count; i++) {
      mesh.setColorAt(i, white)
      dummy.scale.setScalar(0)
      dummy.position.set(0, 0, 0)
      dummy.updateMatrix()
      mesh.setMatrixAt(i, dummy.matrix)
    }
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true
    mesh.instanceMatrix.needsUpdate = true
  }

  return (
    <>
      <instancedMesh ref={(m) => ref(m, 'bits')} args={[bitGeometry, bitMaterial, BITS]} renderOrder={4} />
      <instancedMesh ref={(m) => ref(m, 'hearts')} args={[heartGeometry, heartMaterial, HEARTS]} renderOrder={4} />
    </>
  )
}
