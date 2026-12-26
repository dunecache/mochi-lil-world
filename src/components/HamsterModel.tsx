import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useSpring } from '@react-spring/three'
import * as THREE from 'three'
import { MATERIAL_HEX, PARTS, partOfMaterial } from '../data/palette'
import { createClay, getFlat, setFlat, srgb, type ClayMaterial } from '../lib/clay'
import { quadWireframe } from '../lib/quadWire'
import { selectFocus, useDemoStore, type Accessory, type Expression } from '../store/useDemoStore'
import { mochiLive } from '../world/mochiLive'
import { sampleKiss } from '../world/kissLive'
import { sampleGift } from '../world/giftLive'
import { sampleCare } from '../world/careLive'

// BASE_URL-relative so the game also works when hosted under a sub-path
// (a leading slash would 404 the models there and kill the scene).
const CHARACTER = `${import.meta.env.BASE_URL}models/hamster_character.glb`
const ACCESSORIES = `${import.meta.env.BASE_URL}models/hamster_accessories.glb`
const DRACO = `${import.meta.env.BASE_URL}draco/`

const MORPHS = ['Blink', 'Happy', 'Excited', 'Sleepy', 'Surprised'] as const
/** Meshes that close during an idle blink; the mouth keeps whatever it was doing. */
const EYE_MESHES = new Set(['Eyes', 'Eyes_Highlight'])

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const { clamp, damp, lerp } = THREE.MathUtils
const PIVOTED = new Set([
  'Eyes', 'Eyes_Highlight', 'Nose', 'Mouth', 'Mouth_Cavity', 'Muzzle_LightFur',
  'Paws_Feet', 'Tail', 'Teeth', 'Tongue', 'Belly_LightFur', 'Body_MainFur',
  'Cheek_Blush', 'Ears_Inner_L', 'Ears_Inner_R',
])

const baseOf = (node: THREE.Object3D | null) => node?.userData.base as THREE.Vector3 | undefined
const place = (node: THREE.Object3D | null, x: number, y: number, z: number) => {
  if (!node) return
  const b = baseOf(node)
  node.position.set((b?.x ?? 0) + x, (b?.y ?? 0) + y, (b?.z ?? 0) + z)
}

/** Swap exporter materials for calibrated clay and collect the handles the frame loop needs. */
function buildCharacter(source: THREE.Object3D) {
  const root = source.clone(true)
  const materials = new Map<string, ClayMaterial>()
  const meshes: THREE.Mesh[] = []

  root.traverse((o) => {
    if (o instanceof THREE.Mesh) meshes.push(o)
  })

  const wireMaterial = new THREE.LineBasicMaterial({ color: srgb('#4A2A25'), transparent: true, opacity: 0 })
  const wires: THREE.LineSegments[] = []

  for (const mesh of meshes) {
    const original = mesh.material as THREE.MeshStandardMaterial
    const name = original.name
    let mat = materials.get(name)
    if (!mat) {
      const isBlush = name === 'Cheek_Blush'
      mat = createClay({
        hex: isBlush ? '#FFFFFF' : MATERIAL_HEX[name],
        map: isBlush ? original.map : null,
        transparent: isBlush,
        depthWrite: !isBlush,
        vertexColors: !isBlush,
        side: THREE.DoubleSide,
        ...(name === 'Eyes' && { roughness: 0.32, specularIntensity: 0.3, wrap: 0.1, gloss: 0.055 }),
        ...(name === 'Tongue' && { roughness: 0.45 }),
        // Catchlights are drawn, not simulated, so keep them pure white.
        ...(name === 'Eyes_Highlight' && { emissive: '#FFFFFF', emissiveIntensity: 1 }),
      })
      mat.name = name
      mat.userData.part = partOfMaterial(name) ?? undefined
      materials.set(name, mat)
    }
    mesh.material = mat
    mesh.castShadow = name !== 'Cheek_Blush'
    mesh.receiveShadow = !['Cheek_Blush', 'Eyes', 'Eyes_Highlight', 'Mouth'].includes(name)
    mesh.renderOrder = name === 'Cheek_Blush' ? 1 : 0
    mesh.frustumCulled = false
    if (PIVOTED.has(name)) {
      const g = mesh.geometry.clone()
      g.computeBoundingBox()
      const c = g.boundingBox!.getCenter(new THREE.Vector3())
      g.translate(-c.x, -c.y, -c.z)
      mesh.geometry = g
      mesh.position.add(c)
    }
    mesh.userData.base = mesh.position.clone()

    const wire = new THREE.LineSegments(quadWireframe(mesh.geometry), wireMaterial)
    wire.morphTargetInfluences = mesh.morphTargetInfluences // same array: always in sync
    wire.morphTargetDictionary = mesh.morphTargetDictionary
    wire.visible = false
    wire.frustumCulled = false
    wire.raycast = () => {}
    if (name === 'Cheek_Blush') continue // an overlay, not topology
    mesh.add(wire)
    wires.push(wire)
  }

  const part = (name: string) => root.getObjectByName(name) ?? null

  return {
    root,
    meshes,
    wires,
    wireMaterial,
    materials: [...materials.values()],
    body: root.getObjectByName('Mochi') ?? root,
    earL: root.getObjectByName('Ear_L')!,
    earR: root.getObjectByName('Ear_R')!,
    parts: {
      innerEarL: part('Ears_Inner_L'),
      innerEarR: part('Ears_Inner_R'),
      eyes: part('Eyes'),
      highlight: part('Eyes_Highlight'),
      mouth: part('Mouth'),
      mouthCavity: part('Mouth_Cavity'),
      muzzle: part('Muzzle_LightFur'),
      nose: part('Nose'),
      paws: part('Paws_Feet'),
      tail: part('Tail'),
      teeth: part('Teeth'),
      tongue: part('Tongue'),
      blush: part('Cheek_Blush'),
      belly: part('Belly_LightFur'),
      mainFur: part('Body_MainFur'),
    },
  }
}

function buildAccessories(source: THREE.Object3D) {
  const root = source.clone(true)
  const materials = new Map<string, ClayMaterial>()
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    const original = o.material as THREE.MeshStandardMaterial
    let mat = materials.get(original.name)
    if (!mat) {
      mat = createClay({ roughness: original.roughness, side: THREE.DoubleSide })
      mat.color.copy(original.color)
      mat.name = original.name
      materials.set(original.name, mat)
    }
    o.material = mat
    o.castShadow = o.receiveShadow = true
  })
  return { root, materials: [...materials.values()] }
}

/** Reaction played once when an expression is triggered. `s` > 0 squashes, < 0 stretches. */
const REACTIONS: Partial<Record<Expression, { s?: number; y?: number; config: { tension: number; friction: number } }[]>> = {
  Happy: [
    { s: 0.45, y: 0, config: { tension: 420, friction: 22 } },
    { s: -0.4, y: 0.16, config: { tension: 320, friction: 17 } },
    { s: 0.4, y: 0, config: { tension: 420, friction: 24 } },
    { s: 0, y: 0, config: { tension: 220, friction: 11 } },
  ],
  Excited: [
    { s: 0.65, y: 0, config: { tension: 520, friction: 24 } },
    { s: -0.65, y: 0.34, config: { tension: 340, friction: 17 } },
    { s: 0.55, y: 0, config: { tension: 480, friction: 26 } },
    { s: -0.55, y: 0.28, config: { tension: 340, friction: 17 } },
    { s: 0.5, y: 0, config: { tension: 480, friction: 26 } },
    { s: 0, y: 0, config: { tension: 220, friction: 10 } },
  ],
  Surprised: [
    { s: 0.85, y: 0, config: { tension: 900, friction: 30 } },
    { s: -1, y: 0.12, config: { tension: 700, friction: 20 } },
    { s: 0, y: 0, config: { tension: 260, friction: 9 } },
  ],
  Sleepy: [{ s: 0.16, y: 0, config: { tension: 40, friction: 18 } }],
}

/** `inspect`: tapping a part pins its swatch. Elsewhere a tap just makes Mochi happy. */
export interface HamsterModelProps {
  inspect?: boolean
  /** Outfits worn on the island (overrides the character sheet's single accessory). */
  worn?: Exclude<Accessory, 'None'>[]
  onPet?: () => void
  onPickupStart?: () => void
  onPickupEnd?: () => void
  /** Island-only kiss face overrides; the character sheet leaves this unset. */
  kissRole?: 'mochi' | 'mochiko'
}

export function HamsterModel({ inspect = true, worn, onPet, onPickupStart, onPickupEnd, kissRole }: HamsterModelProps = {}) {
  const character = useGLTF(CHARACTER, DRACO)
  const extras = useGLTF(ACCESSORIES, DRACO)
  const rig = useMemo(() => buildCharacter(character.scene), [character.scene])
  const acc = useMemo(() => buildAccessories(extras.scene), [extras.scene])

  const group = useRef<THREE.Group>(null)
  const spin = useRef<THREE.Group>(null)
  const accessoryRoot = useRef<THREE.Group>(null)
  const weights = useRef<Record<(typeof MORPHS)[number], number>>({ Blink: 0, Happy: 0, Excited: 0, Sleepy: 0, Surprised: 0 })
  const idle = useRef({ nextBlink: 2.2, blinkAt: -1, nextTwitch: 1.6, twitchAt: -1, twitchSide: 1 })
  const act = useRef({
    yaw: 0, pitch: 0, earTilt: 0, eat: 0, sniff: 0, sleep: 0, sit: 0, happy: 0, move: 0, blush: 0, wake: 0, tumbling: false,
  })
  const time = useRef(0)
  const camLocal = useMemo(() => new THREE.Vector3(), [])
  const accScale = useRef<Record<string, number>>({ FlowerCrown: 0, Glasses: 0, WizardHat: 0 })
  const callbacks = useRef({ onPet, onPickupStart, onPickupEnd })
  callbacks.current = { onPet, onPickupStart, onPickupEnd }
  const press = useRef<{ id: number; timer: number; holding: boolean; x: number; y: number } | null>(null)

  useEffect(() => {
    const end = (ev: PointerEvent) => {
      const p = press.current
      if (!p || ev.pointerId !== p.id) return
      window.clearTimeout(p.timer)
      press.current = null
      if (p.holding) callbacks.current.onPickupEnd?.()
      else callbacks.current.onPet?.()
    }
    const cancel = (ev: PointerEvent) => {
      const p = press.current
      if (!p || ev.pointerId !== p.id) return
      window.clearTimeout(p.timer)
      press.current = null
      if (p.holding) callbacks.current.onPickupEnd?.()
    }
    const move = (ev: PointerEvent) => {
      const p = press.current
      if (!p || ev.pointerId !== p.id || p.holding) return
      if (Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > 9) {
        window.clearTimeout(p.timer)
        press.current = null
      }
    }
    window.addEventListener('pointerup', end)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('pointermove', move)
    return () => {
      window.removeEventListener('pointerup', end)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('pointermove', move)
      const p = press.current
      if (p) {
        window.clearTimeout(p.timer)
        if (p.holding) callbacks.current.onPickupEnd?.()
      }
      press.current = null
    }
  }, [])

  // --- one-shot squash / stretch / hop -----------------------------------
  const [spring, api] = useSpring(() => ({ s: 0, y: 0 }))
  const expression = useDemoStore((s) => s.expression)
  const tick = useDemoStore((s) => s.expressionTick)
  useEffect(() => {
    if (tick === 0) return
    const steps = REACTIONS[expression]
    if (!steps || reducedMotion()) {
      api.start({ to: { s: 0, y: 0 }, config: { tension: 200, friction: 24 } })
      return
    }
    api.start({
      to: async (next) => {
        for (const step of steps) {
          // Hand over early so the hops chain instead of settling between beats.
          await next({ s: step.s, y: step.y, config: { ...step.config, precision: step.s === 0 ? 0.001 : 0.06 } })
        }
      },
    })
  }, [expression, tick, api])

  useFrame(({ camera }, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const t = (time.current += dt)
    const demo = useDemoStore.getState()
    const { expression: active, renderMode, accessory } = demo
    const calm = reducedMotion()
    const state = inspect ? 'idle' : mochiLive.state
    const activity = inspect ? 'none' : mochiLive.activity
    const aquatic = inspect ? 'Grounded' : mochiLive.aquatic
    const swimming = aquatic !== 'Grounded'
    const a = act.current
    const nowMs = performance.now()
    const kiss = !inspect && kissRole ? sampleKiss(nowMs) : null
    const kf = kiss?.frame ?? null
    const kcue = kiss?.cue ?? null
    const kissFace =
      kf && !(kissRole === 'mochiko' && kcue?.mode === 'far' && !kf.contact) ? kf : null
    const giftFrame = !inspect ? (sampleGift(nowMs)?.frame ?? null) : null
    const giftFace = giftFrame && !giftFrame.done ? giftFrame : null
    const careFrame = !inspect && kissRole === 'mochiko' ? (sampleCare(nowMs)?.frame ?? null) : null
    const careFace = careFrame && !careFrame.done ? careFrame : null

    // --- expression weights ------------------------------------------------
    const w = weights.current
    for (const m of MORPHS) {
      const speed = m === 'Sleepy' ? 5 : m === 'Surprised' ? 22 : 13
      let target = active === m ? 1 : 0
      if (kissFace) {
        if (m === 'Happy') target = Math.max(target, kissFace.happy)
        if (m === 'Blink') target = Math.max(target, kissFace.eyesClosed)
      }
      if (giftFace) {
        if (m === 'Happy') target = Math.max(target, giftFace.happy)
        if (m === 'Blink') target = Math.max(target, giftFace.eyesClosed)
      }
      if (careFace) {
        if (m === 'Happy') target = Math.max(target, careFace.happy)
        if (m === 'Blink') target = Math.max(target, careFace.eyesClosed)
      }
      w[m] = damp(w[m], target, speed, dt)
    }
    if (kissFace) {
      // Match the timeline beat exactly rather than letting eye/blush damping lag behind contact.
      w.Happy = Math.max(w.Happy, kissFace.happy)
      w.Blink = Math.max(w.Blink, kissFace.eyesClosed)
    }
    if (giftFace) {
      w.Happy = Math.max(w.Happy, giftFace.happy)
      w.Blink = Math.max(w.Blink, giftFace.eyesClosed)
    }
    if (careFace) {
      w.Happy = Math.max(w.Happy, careFace.happy)
      w.Blink = Math.max(w.Blink, careFace.eyesClosed)
    }

    // --- idle blink (eyes only) ---------------------------------------------
    const life = idle.current
    const eyesOpen = active !== 'Blink' && active !== 'Sleepy'
    if (t > life.nextBlink) {
      life.blinkAt = eyesOpen ? t : -1
      life.nextBlink = t + 2.2 + Math.random() * 2.8
    }
    const b = life.blinkAt < 0 ? 1 : (t - life.blinkAt) / 0.22
    const autoBlink = b < 1 && !calm ? Math.sin(Math.PI * b) ** 0.7 : 0

    // --- squash and stretch ---------------------------------------------------
    const s = spring.s.get()
    const squash = Math.max(s, 0)
    const stretch = Math.max(-s, 0)

    for (const mesh of rig.meshes) {
      const inf = mesh.morphTargetInfluences
      const dict = mesh.morphTargetDictionary
      if (!inf || !dict) continue
      const isEye = EYE_MESHES.has(mesh.name)
      const keep = isEye ? 1 - autoBlink : 1
      for (const m of MORPHS) inf[dict[m]] = w[m] * keep
      if (isEye) inf[dict.Blink] = lerp(w.Blink, 1, autoBlink)
      inf[dict.Squash] = kissFace
        ? Math.min(1, squash + kissFace.anticipation * 0.35 + kissFace.squash * 0.55)
        : squash
      inf[dict.Stretch] = stretch
    }

    a.eat = damp(a.eat, state === 'eat' || state === 'busy_eating' ? 1 : 0, 8, dt)
    a.sniff = damp(a.sniff, state === 'idle' && activity === 'sniff' ? 1 : 0, 8, dt)
    a.wake = damp(a.wake, state === 'idle' && activity === 'wake' ? 1 : 0, 4, dt)
    a.sleep = damp(a.sleep, state === 'sleep' ? 1 : 0, 3, dt)
    a.sit = damp(a.sit, state === 'idle' && activity === 'sit' ? 1 : 0, 5, dt)
    a.happy = damp(a.happy, state === 'excited' || activity === 'butterflies' ? 1 : 0, 8, dt)
    a.move = damp(a.move, state === 'walk' || state === 'run' ? 1 : 0, 8, dt)

    let targetYaw = 0
    let targetPitch = 0
    let glance = 0
    if (!inspect && group.current && !kissFace && !giftFace && !careFace) {
      const canTrack = state === 'idle' || state === 'look_camera' || state === 'distracted' || state === 'excited'
      if (canTrack && !mochiLive.held) {
        camLocal.copy(camera.position)
        group.current.worldToLocal(camLocal)
        const dx = camLocal.x
        const dy = camLocal.y - 1.5
        const dz = camLocal.z
        const strength = state === 'look_camera' ? 1 : 0.65
        targetYaw = clamp(Math.atan2(dx, dz), -1.15, 1.15) * strength
        targetPitch = clamp(Math.atan2(dy, Math.max(Math.hypot(dx, dz), 0.01)), -0.5, 0.5) * strength * 0.7
      }
      if (state === 'idle' && Number.isFinite(mochiLive.wonderYaw) && !mochiLive.held) {
        glance = Math.pow(Math.max(0, Math.sin(t * 0.9 + 0.5)), 8)
        if (glance > 0.01) {
          targetYaw = lerp(targetYaw, clamp(mochiLive.wonderYaw, -1.1, 1.1), glance)
          targetPitch = lerp(targetPitch, -0.08, glance)
        }
      } else if (state === 'distracted' && activity === 'butterflies') {
        targetYaw = Math.sin(t * 2.2) * 0.65
        targetPitch = 0.32 + Math.sin(t * 3.1) * 0.12
      } else if (state === 'idle' && activity === 'sniff') {
        targetYaw = Math.sin(t * 1.3) * 0.25
        targetPitch = -0.38
      } else if (state === 'eat' || state === 'busy_eating') {
        targetYaw = Math.sin(t * 0.7) * 0.12
        targetPitch = -0.45
      } else if (state === 'sleep' || state === 'tumble' || state === 'walk' || state === 'run' || state === 'jump' || state === 'fall' || state === 'land') {
        targetYaw = 0
        targetPitch = 0
        glance = 0
      }
    }
    a.yaw = damp(a.yaw, swimming ? 0 : targetYaw, 7, dt)
    a.pitch = damp(a.pitch, swimming ? 0 : targetPitch, 7, dt)
    const earTiltTarget = swimming
      ? aquatic === 'Diving' || aquatic === 'UnderwaterSwimming'
        ? 0.42 + mochiLive.swimGlide * 0.2
        : 0.24 + mochiLive.swimGlide * 0.14
      : state === 'sleep'
        ? 0.8
        : state === 'run'
          ? 0.32
          : state === 'jump' || state === 'fall'
            ? -0.22
            : state === 'look_camera'
              ? -0.08
              : 0
    const earTarget = kissFace ? earTiltTarget - 0.16 * kissFace.faceTurn : earTiltTarget
    a.earTilt = damp(a.earTilt, inspect ? 0 : earTarget, 7, dt)
    if (!inspect) {
      rig.body.rotation.y = a.yaw * 0.5
      rig.body.rotation.x = -a.pitch * 0.32
    }
    if (!inspect) {
      const blushTarget = Math.max(
        kissFace?.blush ?? 0,
        giftFace?.blush ?? 0,
        careFace?.blush ?? 0,
        state === 'excited' ? 1 : Math.max(0, Math.min(1, mochiLive.blush)),
      )
      a.blush = damp(a.blush, blushTarget, 7, dt)
    }

    // --- breathing, hop, ear twitch --------------------------------------------
    const sleepy = w.Sleepy
    const rate = lerp(2.1, 1.15, sleepy)
    const breath = calm ? 0 : Math.sin(t * rate) * lerp(0.02, 0.025, sleepy)
    const wakeStretch = a.wake * 0.07
    if (group.current) {
      group.current.scale.set(
        1 - (breath + wakeStretch * 0.3) * 0.4,
        1 + breath + wakeStretch,
        1 - (breath + wakeStretch * 0.3) * 0.4,
      )
      group.current.position.y = Math.max(spring.y.get(), 0)
      const sway = calm ? 0 : Math.sin(t * 9) * 0.035 * w.Excited + Math.sin(t * 0.9) * 0.02 * sleepy
      group.current.rotation.z = damp(group.current.rotation.z, sway, 10, dt)
    }
    if (t > life.nextTwitch) {
      life.twitchAt = t
      life.twitchSide = Math.random() < 0.5 ? -1 : 1
      life.nextTwitch = t + 2.2 + Math.random() * 3.5
    }
    const k = life.twitchAt < 0 ? 1 : (t - life.twitchAt) / 0.5
    const twitch = k < 1 && !calm ? Math.sin(k * Math.PI * 4) * (1 - k) * 0.17 : 0
    const earAim = a.yaw * 0.65
    const flick = glance * Math.sin(t * 24) * 0.12
    const twitchL = life.twitchSide > 0 ? twitch : 0
    const twitchR = life.twitchSide < 0 ? -twitch : 0
    rig.earL.rotation.y = earAim + twitchL + flick
    rig.earR.rotation.y = earAim + twitchR + flick
    rig.earL.rotation.x = a.earTilt
    rig.earR.rotation.x = a.earTilt
    rig.earL.rotation.z = -twitchL * 0.5 - a.sleep * 0.35 - (state === 'run' ? 0.2 : 0)
    rig.earR.rotation.z = -twitchR * 0.5 + a.sleep * 0.35 + (state === 'run' ? 0.2 : 0)

    const p = rig.parts
    const chew = a.eat * (0.5 + 0.5 * Math.sin(t * (state === 'busy_eating' ? 17 : 10)))
    const sniffWiggle = a.sniff * Math.sin(t * 19)
    if (p.innerEarL) p.innerEarL.scale.setScalar(1 + 0.04 * Math.max(0, twitchL) / 0.17 + 0.02 * Math.max(0, flick))
    if (p.innerEarR) p.innerEarR.scale.setScalar(1 + 0.04 * Math.max(0, twitchR) / 0.17 + 0.02 * Math.max(0, flick))
    if (p.eyes && p.highlight) {
      const ex = a.yaw * 0.06
      const ey = a.pitch * 0.042
      place(p.eyes, ex, ey, 0)
      place(p.highlight, ex, ey, 0)
      p.highlight.scale.setScalar(1 + 0.06 * a.happy * Math.sin(t * 6))
    }
    if (p.nose) {
      place(p.nose, Math.sin(t * 13) * 0.008 * a.sniff, -0.012 * chew + 0.006 * sniffWiggle, 0.012 * sniffWiggle)
      p.nose.scale.setScalar(1 + 0.08 * a.sniff * Math.max(0, Math.sin(t * 22)))
    }
    if (p.muzzle) place(p.muzzle, Math.sin(t * 9) * 0.006 * a.sniff, -0.02 * chew + 0.01 * sniffWiggle, 0)
    if (p.mouth) {
      place(p.mouth, 0, -0.02 * (chew + a.wake), 0)
      p.mouth.scale.set(1 + 0.08 * a.eat + 0.12 * a.wake, 1 + 0.25 * chew + 0.35 * a.wake, 1)
    }
    if (p.mouthCavity) {
      place(p.mouthCavity, 0, -0.02 * (chew + a.wake), 0)
      p.mouthCavity.scale.set(1 + 0.12 * a.eat + 0.1 * a.wake, 1 + 0.5 * (chew + a.wake), 1)
    }
    if (p.teeth) {
      place(p.teeth, 0, -0.01 * a.eat, 0)
      p.teeth.scale.set(1, 1 + 0.5 * chew, 1)
    }
    if (p.tongue) {
      place(p.tongue, 0, -0.03 * a.eat, 0)
      p.tongue.scale.set(1, 1 + 1.4 * chew, 1)
    }
    if (p.tail) {
      const tailWag = swimming
        ? Math.sin(mochiLive.swimStride * 2.2) * 0.032
        : Math.sin(t * (6 + 5 * a.happy)) * (0.015 + 0.02 * a.happy)
      place(p.tail, tailWag, 0.01 * Math.abs(Math.sin(t * 6)) * a.happy, 0)
    }
    if (p.paws) {
      const paddleY = swimming ? Math.sin(mochiLive.swimStride * 2.4) * 0.026 : 0
      const paddleZ = swimming ? Math.cos(mochiLive.swimStride * 2.4) * 0.028 : 0
      place(p.paws, 0, -0.015 * a.sit - 0.008 * Math.abs(Math.sin(t * 11)) * a.move + paddleY, paddleZ)
    }
    if (p.belly) p.belly.scale.setScalar(1 + Math.sin(t * rate) * 0.008 + 0.02 * a.sleep)
    if (p.mainFur) p.mainFur.scale.setScalar(1 + Math.sin(t * rate) * 0.006 + 0.01 * a.happy)

    if (spin.current) {
      const body = spin.current
      let center = 1.15
      let rx = 0
      let rz = 0
      if (!inspect) {
        if (swimming) {
          if (aquatic === 'EnteringWater') {
            center = 1.08
            rx = 0.42
          } else if (aquatic === 'SurfaceSwimming') {
            center = 1.1
            rx = 0.22 + Math.min(mochiLive.speed, 3.3) * 0.06
            rz = Math.sin(mochiLive.swimStride) * 0.1
          } else if (aquatic === 'Diving') {
            center = 1.05
            rx = 0.36 + mochiLive.swimPitch * 0.72
            rz = Math.sin(mochiLive.swimStride) * 0.08
          } else if (aquatic === 'UnderwaterSwimming') {
            center = 1.08
            rx = 0.26 + mochiLive.swimPitch * 0.78 + mochiLive.swimGlide * 0.12
            rz = Math.sin(mochiLive.swimStride * 0.9) * (0.1 + mochiLive.swimGlide * 0.04)
          } else if (aquatic === 'Surfacing') {
            center = 1.12
            rx = -0.22 + mochiLive.swimPitch * 0.45
            rz = Math.sin(mochiLive.swimStride) * 0.07
          } else if (aquatic === 'ExitingWater') {
            center = 1.14
            rx = -0.16
          }
        } else if (state === 'sleep') {
          if (mochiLive.pose === 'side') {
            center = 0.58
            rz = -1.25
          } else if (mochiLive.pose === 'curl') {
            center = 0.9
            rz = 0.24
            rx = 0.12
          } else {
            center = 1.02
            rx = -0.08
          }
        } else if (state === 'tumble') {
          const prog = Math.min(1, mochiLive.stateTime / 0.95)
          body.rotation.x = -prog * Math.PI * 2
          body.position.y = 1.15 + Math.sin(prog * Math.PI) * 0.35
          body.rotation.z = damp(body.rotation.z, 0, 10, dt)
          a.tumbling = true
        } else if (mochiLive.held) {
          center = 1.2
          rz = Math.sin(t * 4.2) * 0.09
          rx = 0.12
        } else if (state === 'jump') {
          rx = -0.12
        } else if (state === 'fall') {
          rx = 0.12
        } else if (state === 'land') {
          center = 1.02
          rx = 0.04
        } else if (state === 'excited') {
          center = 1.15 + Math.sin(t * 12) * 0.03
        } else if (state === 'idle' && activity === 'sit') {
          center = 1.06
          rx = -0.1
        } else if (state === 'idle' && activity === 'sniff') {
          rx = 0.12
        } else if (state === 'distracted' && activity === 'butterflies') {
          center = 1.15 + Math.sin(t * 5) * 0.04
          rz = Math.sin(t * 2.4) * 0.05
        }
      }
      if (!(state === 'tumble' && !inspect)) {
        if (a.tumbling) {
          a.tumbling = false
          body.rotation.x = 0
        }
        body.position.y = damp(body.position.y, center, 8, dt)
        body.rotation.x = damp(body.rotation.x, rx, 7, dt)
        body.rotation.z = damp(body.rotation.z, rz, 8, dt)
      }
    }

    // --- accessories follow the crown through squash, stretch and pops -----------
    if (accessoryRoot.current) {
      const bulge = 1 + s * 0.11
      accessoryRoot.current.scale.set(bulge, 1 - (s > 0 ? 0.17 : 0.1275) * s * (s > 0 ? 1 : 1), bulge)
      for (const child of acc.root.getObjectByName('Accessories')?.children ?? acc.root.children) {
        const on = worn ? (worn as string[]).includes(child.name) : accessory === child.name
        const v = (accScale.current[child.name] = damp(accScale.current[child.name] ?? 0, on ? 1 : 0, 14, dt))
        child.visible = v > 0.02
        child.scale.setScalar(Math.max(v, 0.001))
        child.position.y = (1 - v) * (child.name === 'Glasses' ? 1.6 : 2.3)
      }
    }

    // --- inspector: isolate, flat, wire --------------------------------------------
    const focus = selectFocus(demo)
    for (const m of rig.materials) {
      const lit = !focus || (PARTS[focus].materials as readonly string[]).includes(m.name)
      const target = renderMode === 'wire' ? 0.55 : lit ? 0 : 0.88
      m.userData.fade.value = damp(m.userData.fade.value, focus && lit && renderMode === 'wire' ? 0 : target, 12, dt)
      if (m.name === 'Cheek_Blush') {
        m.opacity = inspect ? 1 - (focus && !lit ? m.userData.fade.value : 0) : 0.5 + 0.5 * a.blush
      }
    }
    for (const m of acc.materials) m.userData.fade.value = damp(m.userData.fade.value, focus ? 0.88 : 0, 12, dt)
    setFlat(damp(getFlat(), renderMode === 'flat' ? 1 : 0, 14, dt))
    if (renderMode === 'flat' && getFlat() > 0.995) setFlat(1)

    rig.wireMaterial.opacity = damp(rig.wireMaterial.opacity, renderMode === 'wire' ? 0.6 : 0, 14, dt)
    const showWire = rig.wireMaterial.opacity > 0.01
    for (const wire of rig.wires) wire.visible = showWire
  })

  // Tap a part on the model to pin its swatch. `delta` filters out orbit drags.
  const pick = (e: ThreeEvent<MouseEvent>) => {
    if (!inspect || e.delta > 4) return
    e.stopPropagation()
    const mat = (e.object as THREE.Mesh).material as THREE.Material | undefined
    const part = mat && partOfMaterial(mat.name)
    if (part) useDemoStore.getState().togglePart(part)
  }

  const down = (e: ThreeEvent<PointerEvent>) => {
    if (inspect) return
    const ne = e.nativeEvent
    if (ne.pointerType === 'mouse' && ne.button !== 0) return
    e.stopPropagation()
    const old = press.current
    if (old) {
      window.clearTimeout(old.timer)
      if (old.holding) callbacks.current.onPickupEnd?.()
    }
    const p = { id: ne.pointerId, timer: 0, holding: false, x: ne.clientX, y: ne.clientY }
    p.timer = window.setTimeout(() => {
      if (press.current !== p) return
      p.holding = true
      callbacks.current.onPickupStart?.()
    }, 380)
    press.current = p
  }

  return (
    <group ref={group} name="mochi">
      <group ref={spin} position={[0, 1.15, 0]}>
        <group position={[0, -1.15, 0]}>
          <primitive object={rig.root} onClick={pick} onPointerDown={down} />
          <group ref={accessoryRoot}>
            <primitive object={acc.root} />
          </group>
        </group>
      </group>
    </group>
  )
}

useGLTF.preload(CHARACTER, DRACO)
useGLTF.preload(ACCESSORIES, DRACO)
