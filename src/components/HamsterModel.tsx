import { useEffect, useMemo, useRef } from 'react'
import { useFrame, type ThreeEvent } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { useSpring } from '@react-spring/three'
import * as THREE from 'three'
import { MATERIAL_HEX, PARTS, partOfMaterial } from '../data/palette'
import { createClay, getFlat, setFlat, srgb, type ClayMaterial } from '../lib/clay'
import { quadWireframe } from '../lib/quadWire'
import { selectFocus, useDemoStore, type Accessory, type Expression } from '../store/useDemoStore'

const CHARACTER = '/models/hamster_character.glb'
const ACCESSORIES = '/models/hamster_accessories.glb'
const DRACO = '/draco/'

const MORPHS = ['Blink', 'Happy', 'Excited', 'Sleepy', 'Surprised'] as const
/** Meshes that close during an idle blink; the mouth keeps whatever it was doing. */
const EYE_MESHES = new Set(['Eyes', 'Eyes_Highlight'])

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches
const { damp, lerp } = THREE.MathUtils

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

  return {
    root,
    meshes,
    wires,
    wireMaterial,
    materials: [...materials.values()],
    body: root.getObjectByName('Mochi') ?? root,
    earL: root.getObjectByName('Ear_L')!,
    earR: root.getObjectByName('Ear_R')!,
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
export function HamsterModel({ inspect = true, worn }: { inspect?: boolean; worn?: Exclude<Accessory, 'None'>[] } = {}) {
  const character = useGLTF(CHARACTER, DRACO)
  const extras = useGLTF(ACCESSORIES, DRACO)
  const rig = useMemo(() => buildCharacter(character.scene), [character.scene])
  const acc = useMemo(() => buildAccessories(extras.scene), [extras.scene])

  const group = useRef<THREE.Group>(null)
  const accessoryRoot = useRef<THREE.Group>(null)
  const weights = useRef<Record<(typeof MORPHS)[number], number>>({ Blink: 0, Happy: 0, Excited: 0, Sleepy: 0, Surprised: 0 })
  const idle = useRef({ nextBlink: 2.2, blinkAt: -1, nextTwitch: 1.6, twitchAt: -1, twitchSide: 1 })
  const time = useRef(0)
  const accScale = useRef<Record<string, number>>({ FlowerCrown: 0, Glasses: 0, WizardHat: 0 })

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

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 1 / 20)
    const t = (time.current += dt)
    const state = useDemoStore.getState()
    const { expression: active, renderMode, accessory } = state
    const calm = reducedMotion()

    // --- expression weights ------------------------------------------------
    const w = weights.current
    for (const m of MORPHS) {
      const speed = m === 'Sleepy' ? 5 : m === 'Surprised' ? 22 : 13
      w[m] = damp(w[m], active === m ? 1 : 0, speed, dt)
    }

    // --- idle blink (eyes only) ---------------------------------------------
    const life = idle.current
    const eyesOpen = active !== 'Blink' && active !== 'Sleepy'
    if (t > life.nextBlink) {
      life.blinkAt = eyesOpen ? t : -1
      life.nextBlink = t + 2.6 + Math.random() * 3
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
      inf[dict.Squash] = squash
      inf[dict.Stretch] = stretch
    }

    // --- breathing, hop, ear twitch --------------------------------------------
    const sleepy = w.Sleepy
    const rate = lerp(2.1, 1.15, sleepy)
    const breath = calm ? 0 : Math.sin(t * rate) * lerp(0.011, 0.02, sleepy)
    if (group.current) {
      group.current.scale.set(1 - breath * 0.4, 1 + breath, 1 - breath * 0.4)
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
    rig.earL.rotation.y = life.twitchSide > 0 ? twitch : 0
    rig.earR.rotation.y = life.twitchSide < 0 ? -twitch : 0
    rig.earL.rotation.z = life.twitchSide > 0 ? -twitch * 0.5 : 0
    rig.earR.rotation.z = life.twitchSide < 0 ? twitch * 0.5 : 0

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
    const focus = selectFocus(state)
    for (const m of rig.materials) {
      const lit = !focus || (PARTS[focus].materials as readonly string[]).includes(m.name)
      const target = renderMode === 'wire' ? 0.55 : lit ? 0 : 0.88
      m.userData.fade.value = damp(m.userData.fade.value, focus && lit && renderMode === 'wire' ? 0 : target, 12, dt)
      if (m.name === 'Cheek_Blush') m.opacity = 1 - (focus && !lit ? m.userData.fade.value : 0)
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
    if (e.delta > 4) return
    e.stopPropagation()
    if (!inspect) {
      useDemoStore.getState().toggleExpression('Happy')
      return
    }
    const mat = (e.object as THREE.Mesh).material as THREE.Material | undefined
    const part = mat && partOfMaterial(mat.name)
    if (part) useDemoStore.getState().togglePart(part)
  }

  return (
    <group ref={group} name="mochi">
      <primitive object={rig.root} onClick={pick} />
      <group ref={accessoryRoot}>
        <primitive object={acc.root} />
      </group>
    </group>
  )
}

useGLTF.preload(CHARACTER, DRACO)
useGLTF.preload(ACCESSORIES, DRACO)
