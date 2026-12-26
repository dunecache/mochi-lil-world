import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { mochiAudio } from '../audio/mochi'
import { ExpressionParticles } from '../components/ExpressionParticles'
import { Her } from './Her';
import GiftDirector from './GiftDirector'
import KissDirector from './KissDirector'
import CareDirector from './CareDirector'
import { triggerKiss } from './kissAction'
import { sampleKiss } from './kissLive'
import { giveFlowerToHer } from './giftAction'
import { sampleGift } from './giftLive'
import { holdForKiss } from '../game/kissMotion'
import { HamsterModel } from '../components/HamsterModel'
import {
  createAquaticMotion,
  isInWater,
  isSubmerged,
  resetToGrounded,
  stepAquatic,
  tryEnterWater,
  type AquaticEvent,
  type AquaticMotion,
  type AquaticWorldProbes,
} from '../game/aquatic'
import {
  createInitialMochiSnapshot,
  stepMochi,
  type MochiActivity,
  type MochiSnapshot,
  type MochiState,
  type MochiTrigger,
} from '../game/mochiMachine'
import { bringsTrinkets, greetsOnReturn, hasCompanion } from '../game/personality'
import { srgb } from '../lib/clay'
import { useGameStore } from '../store'
import { useDemoStore, type Expression } from '../store/useDemoStore'
import { pickBerry } from '../game/berries'
import { pickFlower } from '../game/flowers'
import {
  STAR_BY_ID,
  advanceStarStand,
  performStarAction,
  resetStarDeed,
  type StarId,
} from '../game/stars'
import {
  CAMERA_DISTANCE,
  CAMERA_PITCH,
  CAMERA_RECENTER,
  RUN_SPEED,
  TOUCH_PACE,
  WALK_SPEED,
  createHop,
  stepHop,
} from '../game/movement'
import { BERRY_PICK_RADIUS, BERRY_SPOTS, berries, berryY } from './berries'
import { FLOWER_PICK_RADIUS, FLOWER_SPOTS, flowers, flowerY } from './flowers'
import { flowerGeometry } from './flowerModels'
import { hamsterBall } from './builds'
import { strawberry } from './flora'
import { fx } from './fx'
import { AERIAL, STARS, ZONES, beachMask, clamp, footing, inland, mix, onSand, smooth, starsRim, terrain, terrainNormal, zoneById, type ZoneId } from './layout'
import { air, halo, islandClay } from './materials'
import { depthAtmosphereAt } from './depth'
import { resolveIslandReturnArrival, shouldOfferIslandReturn } from './navigation'
import { oceanBiomeAt } from './ocean'
import { waterAt, waterFloorAt, waterVolumeAt, waterVolumeById, type WaterVolumeId } from './water'
import { BUTTERFLY_ZONES, SNIFF_ZONES, nearestWonder, nearSitSpot, pickSleepSpot, type SleepPose } from './mochiSpots'
import { mochiLive } from './mochiLive'
import { pushOut, type Solid } from './scatter'
import { PUDDLES, SKIP_TARGETS, SKIP_WATER_Y, STAR_HOVER, STAR_SPOT_BY_ID, spotForDeed } from './starSpots'
import { starLive } from './starLive'
import { spawnRipple, tactileLive } from './tactileLive'
import { allFound, input, live, useIslandStore } from './useIslandStore'
import { useQualityStore } from '../quality/store'

const { damp } = THREE.MathUtils
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Model units -> island units. Mochi stands about one unit tall. */
const MOCHI = 0.46
const BALL = 0.92
const SLEEP_POSES: SleepPose[] = ['curl', 'side', 'loaf']

/** Slope-aware normal for whatever Mochi stands on. */
function groundNormal(x: number, z: number, out: THREE.Vector3) {
  const d = 0.3
  const y = (a: number, b: number) => footing(a, b).y
  return out.set(y(x - d, z) - y(x + d, z), 2 * d, y(x, z - d) - y(x, z + d)).normalize()
}

function zoneAt(x: number, y: number, z: number): ZoneId | null {
  let here: ZoneId | null = null
  for (const zone of ZONES) {
    if (Math.hypot(x - zone.at[0], z - zone.at[1]) < zone.radius && (zone.id !== 'stars' || y > STARS.y - 2)) here = zone.id
  }
  return here
}

function moodFor(state: MochiState, activity: MochiActivity): Expression {
  if (state === 'sleep') return 'Sleepy'
  if (state === 'excited' || state === 'eat' || state === 'busy_eating') return 'Happy'
  if (state === 'tumble' || state === 'fall') return 'Surprised'
  if (state === 'distracted') return activity === 'butterflies' ? 'Excited' : 'Neutral'
  return 'Neutral'
}

export function Explorer({ solids }: { solids: Solid[] }) {
  const body = useRef<THREE.Group>(null)
  const lean = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const ballRef = useRef<THREE.Group>(null)
  const ballShadow = useRef<THREE.Mesh>(null)
  const companion = useRef<THREE.Group>(null)
  const wing = useRef<THREE.Group>(null)
  const trinket = useRef<THREE.Mesh>(null)
  const { camera, gl, size, scene } = useThree()
  const equipped = useGameStore((s) => s.equipped)
  const worn = useMemo(
    () =>
      equipped.map((id) =>
        id === 'flower_crown' ? 'FlowerCrown' : id === 'glasses' ? 'Glasses' : 'WizardHat',
      ) as ('FlowerCrown' | 'Glasses' | 'WizardHat')[],
    [equipped],
  )
  const held = useRef<THREE.Group>(null)
  const giftHeld = useRef<THREE.Group>(null)
  const feed = useRef({ t: -1, crumbs: 0 })

  const spawn = useMemo(() => pickSleepSpot(), [])
  const greeting = useMemo(() => greetsOnReturn(useGameStore.getState().pets), [])
  const mochi = useRef({
    x: spawn.x, z: spawn.z, y: footing(spawn.x, spawn.z).y, vx: 0, vz: 0, heading: spawn.heading,
    hop: createHop(), stride: 0, cheer: 0, stepIndex: 0, carry: 0, carried: false,
    blush: 0, startleAt: -99, prevCamDist: -1, nextAct: 3, buddyInit: false, pose: spawn.pose,
    nextMunch: 0, trinketTime: -1, nextTrinket: 7, trinketX: 0, trinketZ: 0,
  })
  const aquaticRef = useRef<AquaticMotion>(createAquaticMotion(spawn.x, footing(spawn.x, spawn.z).y, spawn.z, spawn.heading))
  const underwaterBlend = useRef(0)
  const returnAnim = useRef({ active: false, t: 0, moved: false })
  const underwaterColor = useMemo(() => new THREE.Color(), [])
  const probes = useMemo<AquaticWorldProbes>(
    () => ({
      waterAt,
      landAt: footing,
      collide: (x, z) => pushOut(solids, x, z),
    }),
    [solids],
  )
  const machine = useRef<MochiSnapshot>(createInitialMochiSnapshot({ state: greeting ? 'excited' : 'sleep' }))
  const pendingTrigger = useRef<MochiTrigger | null>(null)
  const pendingActivity = useRef<MochiActivity | undefined>(undefined)
  const lastMood = useRef<Expression | null>(null)
  const pets = useGameStore((s) => s.pets)
  const buddy = hasCompanion(pets)
  const trinkets = bringsTrinkets(pets)

  const ball = useRef({ x: 32.4, z: 26.4, y: 1.5, vx: 0, vz: 0 })
  const eye = useRef({ look: new THREE.Vector3(...AERIAL.look), yaw: AERIAL.yaw - 0.5, pitch: AERIAL.pitch, distance: AERIAL.distance * 1.12, zoom: 1, dYaw: 0, dPitch: 0, since: 99, touched: -99, dragging: false })
  const cut = useRef(false)
  const offset = useRef('')
  const touch = useMemo(() => window.matchMedia('(pointer: coarse)').matches, [])
  const tick = useIslandStore((s) => s.tick)

  const setMood = (mood: Expression, force = false) => {
    if (lastMood.current === mood && !force) return
    lastMood.current = mood
    useDemoStore.setState((d) => ({ expression: mood, expressionTick: d.expressionTick + 1 }))
  }

  const pet = () => {
    const m = mochi.current
    m.blush = 1
    useGameStore.getState().addPet()
    pendingTrigger.current = 'pet'
    setMood('Happy', true)
    mochiAudio.play('chirp')
  }

  const pickupStart = () => {
    const m = mochi.current
    if (m.carried) return
    m.carried = true
    m.blush = 1
    useGameStore.getState().addPet()
    pendingTrigger.current = 'excited'
    setMood('Happy', true)
    mochiAudio.play('pickup')
    mochiAudio.play('chirp')
  }

  const pickupEnd = () => {
    const m = mochi.current
    if (!m.carried) return
    m.carried = false
    pendingTrigger.current = 'tumble'
    mochiAudio.play('thump')
  }

  const earnStar = (id: StarId) => {
    const m = mochi.current
    if (!useGameStore.getState().collectStar(id)) return
    starLive.pickup = { id, t: 0 }
    const at = STAR_SPOT_BY_ID[id]
    fx.emit({ kind: 'unlock', x: at.at[0], y: at.y + STAR_HOVER, z: at.at[1], count: 20, power: 1.15 })
    mochiAudio.play('star')
    pendingTrigger.current = 'excited'
    setMood('Excited', true)
    m.cheer = Math.max(m.cheer, 1.8)
    m.blush = 1
  }

  useEffect(() => {
    if (!import.meta.env.DEV) return
    const api = {
      trigger: (trigger: MochiTrigger, activity?: MochiActivity) => {
        pendingTrigger.current = trigger
        pendingActivity.current = activity
      },
      pet,
      teleport: (x: number, z: number) => {
        const m = mochi.current
        const aq = aquaticRef.current
        const f = footing(x, z)
        const w = waterAt(x, z)
        m.x = x
        m.z = z
        m.vx = 0
        m.vz = 0
        m.hop = createHop()
        input.dive = false
        input.diveToggle = false
        input.descend = false
        input.ascend = false
        input.surface = false
        if (w.inVolume && (!f.ok || f.y < w.surfaceY - 0.16)) {
          resetToGrounded(aq, x, w.surfaceY, z, m.heading)
          aq.state = 'SurfaceSwimming'
          aq.volumeId = w.volumeId
          aq.surfaceY = w.surfaceY
          aq.floorY = w.floorY
          aq.y = w.surfaceY - 0.18
          m.y = aq.y
          useIslandStore.getState().setAquatic('SurfaceSwimming')
          useIslandStore.getState().setDepth(0, 'surface')
        } else {
          m.y = f.y
          resetToGrounded(aq, x, f.y, z, m.heading)
          useIslandStore.getState().setAquatic('Grounded')
          useIslandStore.getState().setDepth(0, 'surface')
        }
      },
      snapshot: () => machine.current,
      aquatic: () => ({ ...aquaticRef.current }),
      position: () => ({ x: mochi.current.x, y: mochi.current.y, z: mochi.current.z, heading: mochi.current.heading }),
    }
    Object.assign(window, { __mochi: api })
    return () => {
      delete (window as { __mochi?: typeof api }).__mochi
    }
  }, [])

  // --- orbit and zoom ----------------------------------------------------------
  useEffect(() => {
    const el = gl.domElement
    const fingers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const e = eye.current
    const down = (ev: PointerEvent) => {
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
      try {
        el.setPointerCapture(ev.pointerId)
      } catch {
        // Ignore synthetic/released pointer ids.
      }
      e.dragging = true
    }
    const move = (ev: PointerEvent) => {
      const f = fingers.get(ev.pointerId)
      if (!f) return
      const [dx, dy] = [ev.clientX - f.x, ev.clientY - f.y]
      f.x = ev.clientX
      f.y = ev.clientY
      e.touched = air.uTime.value
      if (fingers.size === 2) {
        const [a, b] = [...fingers.values()]
        const d = Math.hypot(a.x - b.x, a.y - b.y)
        if (pinch) e.zoom = clamp((e.zoom * pinch) / d, 0.35, 1.5)
        pinch = d
        return
      }
      e.dYaw -= dx * 0.0052
      e.dPitch += dy * 0.004
    }
    const up = (ev: PointerEvent) => {
      fingers.delete(ev.pointerId)
      pinch = 0
      e.dragging = fingers.size > 0
    }
    const wheel = (ev: WheelEvent) => {
      ev.preventDefault()
      e.zoom = clamp(e.zoom * Math.exp(ev.deltaY * 0.0011), 0.35, 1.5)
      e.touched = air.uTime.value
    }
    // A long-press on touch must not summon the context menu over the game.
    const noMenu = (ev: Event) => ev.preventDefault()
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    el.addEventListener('contextmenu', noMenu)
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
      el.removeEventListener('contextmenu', noMenu)
    }
  }, [gl])

  // --- keyboard ------------------------------------------------------------------
  useEffect(() => {
    const MOVES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'])
    const DESCENDS = new Set(['KeyC', 'ControlLeft', 'ControlRight', 'KeyQ'])
    const down = (ev: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      const walking = useIslandStore.getState().mode === 'walk'
      if (ev.metaKey || ev.altKey || ev.repeat) return
      if (ev.ctrlKey && !DESCENDS.has(ev.code)) return
      if (MOVES.has(ev.code)) {
        // Any movement key starts the walk; no need to find the button first.
        if (!walking && !ev.code.startsWith('Shift')) useIslandStore.getState().walk()
        input.keys.add(ev.code)
        if (ev.code.startsWith('Arrow')) ev.preventDefault()
      } else if (DESCENDS.has(ev.code) && walking && !(ev.target instanceof HTMLButtonElement)) {
        if (isInWater(aquaticRef.current.state)) {
          input.descend = true
          if (!isSubmerged(aquaticRef.current.state)) input.plungeUntil = performance.now() + 520
          ev.preventDefault()
        }
      } else if (ev.code === 'Space' && walking && !(ev.target instanceof HTMLButtonElement)) {
        if (isInWater(aquaticRef.current.state)) {
          if (isSubmerged(aquaticRef.current.state)) {
            input.ascend = true
            input.plungeUntil = 0
          }
        } else {
          input.hop = true
        }
        ev.preventDefault()
      } else if (ev.code === 'KeyE' && walking && !(ev.target instanceof HTMLButtonElement)) {
        input.act = true
        ev.preventDefault()
      } else if (ev.code === 'KeyK' && walking && !(ev.target instanceof HTMLButtonElement)) {
        triggerKiss()
        ev.preventDefault()
      } else if (ev.code === 'KeyG' && walking && !(ev.target instanceof HTMLButtonElement) && useGameStore.getState().flowers > 0 && !isInWater(aquaticRef.current.state)) {
        giveFlowerToHer()
        ev.preventDefault()
      } else if (ev.code === 'KeyF' && walking && !(ev.target instanceof HTMLButtonElement) && useGameStore.getState().inventory > 0) {
        input.feed = true
        const fed = useGameStore.getState().feedHer();
        if (fed) {
          mochiAudio.play('munch')
          fx.emit({ kind: 'berry', x: live.hx, y: live.hy + 0.7, z: live.hz, count: 6, power: 0.9 })
        }
        ev.preventDefault()
      } else if (ev.code === 'KeyR' && walking && !(ev.target instanceof HTMLButtonElement)) {
        if (useIslandStore.getState().canReturnToIsland) {
          useIslandStore.getState().requestReturnToIsland()
          ev.preventDefault()
        }
      }
    }
    const up = (ev: KeyboardEvent) => {
      input.keys.delete(ev.code)
      if (ev.code === 'Space') {
        input.dive = false
        input.ascend = false
      } else if (DESCENDS.has(ev.code)) {
        input.descend = false
      }
    }
    const clear = () => {
      input.keys.clear()
      input.dive = false
      input.descend = false
      input.ascend = false
      input.surface = false
      input.glide = false
      input.plungeUntil = 0
      input.boostUntil = 0
    }
    const onVisibility = () => {
      if (document.hidden) clear()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
      document.removeEventListener('visibilitychange', onVisibility)
      clear()
    }
  }, [])

  // --- a new postcard, or setting off on foot -----------------------------------------
  useEffect(() => {
    const s = useIslandStore.getState()
    const e = eye.current
    e.since = 0
    e.zoom = 1
    e.dYaw = e.dPitch = 0
    e.touched = -99
    cut.current = calm()
    const m = mochi.current
    feed.current.t = -1
    input.feed = false
    if (s.mode === 'look' && s.place) {
      // He poses in every postcard, facing the camera. A walk then starts from there.
      const z = zoneById[s.place]
      const zy = footing(...z.spawn).y
      Object.assign(m, { x: z.spawn[0], z: z.spawn[1], y: zy, vx: 0, vz: 0, heading: z.view.yaw - 0.25, hop: createHop(), stride: 0, cheer: 0 })
      resetToGrounded(aquaticRef.current, z.spawn[0], zy, z.spawn[1], z.view.yaw - 0.25)
      input.dive = false
      input.diveToggle = false
      input.descend = false
      input.ascend = false
      input.surface = false
      s.setAquatic('Grounded')
      s.setDepth(0, 'surface')
      if (machine.current.state === 'sleep') pendingTrigger.current = 'wake'
    } else if (s.mode === 'walk' && s.place) m.heading = zoneById[s.place].heading
    if (m.carried) {
      m.carried = false
      m.carry = 0
      pendingTrigger.current = 'tumble'
    }
  }, [tick])

  const n = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const axis = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20)
    air.uTime.value += dt
    const now = air.uTime.value
    const s = useIslandStore.getState()
    const walking = s.mode === 'walk'
    const m = mochi.current
    const aq = aquaticRef.current
    const nowMs = performance.now()
    const kiss = sampleKiss(nowMs)
    const kissFrame = kiss?.frame ?? null
    const gift = sampleGift(nowMs)
    const giftFrame = gift && !gift.frame.done ? gift.frame : null
    const e = eye.current
    const f = feed.current
    const qualityLevel = useQualityStore.getState().level
    e.since += dt

    // --- smooth Return to Island transition ------------------------------------------
    const ret = returnAnim.current
    if (s.returningToIsland && !ret.active) {
      ret.active = true
      ret.t = 0
      ret.moved = false
      mochiAudio.play('splash')
    }
    if (ret.active) {
      ret.t += dt
      const cutInstant = calm()
      if (!ret.moved && (cutInstant || ret.t >= 0.3)) {
        ret.moved = true
        const arrival = resolveIslandReturnArrival()
        m.x = arrival.x
        m.y = arrival.y
        m.z = arrival.z
        m.vx = 0
        m.vz = 0
        m.heading = arrival.heading
        m.hop = createHop()
        resetToGrounded(aq, arrival.x, arrival.y, arrival.z, arrival.heading)
        input.dive = false
        input.diveToggle = false
        input.descend = false
        input.ascend = false
        input.surface = false
        underwaterBlend.current = 0
        air.uUnderwater.value = 0
        air.uDepthSun.value = 1
        air.uBiolum.value = 0
        e.look.set(arrival.x, arrival.y + 1.2, arrival.z)
        e.yaw = arrival.heading + Math.PI
        e.pitch = CAMERA_PITCH
        e.distance = CAMERA_DISTANCE
        e.since = 9
        fx.emit({ kind: 'sparkle', x: arrival.x, y: arrival.y + 0.6, z: arrival.z, count: 10, power: 0.9 })
        mochiAudio.play('chirp')
      }
      if (cutInstant || ret.t >= 0.68) {
        ret.active = false
        ret.t = 0
        ret.moved = false
        s.completeReturnToIsland()
      }
    }

    const emitAquatic = (ev: AquaticEvent) => {
      if (ev.kind === 'enter-splash') {
        spawnRipple(ev.x, ev.y + 0.018, ev.z, 1.3 * ev.power, 1.2)
        spawnRipple(ev.x, ev.y + 0.018, ev.z, 0.72 * ev.power, 0.85)
        fx.emit({ kind: 'splash', x: ev.x, y: ev.y + 0.06, z: ev.z, count: qualityLevel === 'low' ? 4 : 9, power: ev.power })
        mochiAudio.play('splash')
      } else if (ev.kind === 'surface-splash') {
        spawnRipple(ev.x, ev.y + 0.018, ev.z, 1.12, 1.05)
        fx.emit({ kind: 'splash', x: ev.x, y: ev.y + 0.05, z: ev.z, count: qualityLevel === 'low' ? 3 : 6, power: 0.75 })
        mochiAudio.play('splash')
      } else if (ev.kind === 'exit-splash') {
        spawnRipple(ev.x, ev.y + 0.018, ev.z, 0.9, 0.85)
        fx.emit({ kind: 'splash', x: ev.x, y: ev.y + 0.04, z: ev.z, count: qualityLevel === 'low' ? 2 : 4, power: 0.6 })
        mochiAudio.play('splash')
      } else if (ev.kind === 'wake-ripple') {
        spawnRipple(ev.x, ev.y, ev.z, 0.66 * ev.power, 0.9)
      } else if (ev.kind === 'bubble') {
        if (qualityLevel === 'low' && Math.random() > 0.45) return
        fx.emit({ kind: 'bubble', x: ev.x, y: ev.y, z: ev.z, count: qualityLevel === 'low' ? 1 : qualityLevel === 'medium' ? 2 : 3, power: ev.power })
        if (Math.random() < 0.35) mochiAudio.play('bubble', Math.max(0, aq.surfaceY - aq.y))
      }
    }

    // --- where does he want to go ---------------------------------------------------
    const k = input.keys
    const has = (...codes: string[]) => (codes.some((c) => k.has(c)) ? 1 : 0)
    let ix = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft') + input.stick.x
    let iy = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown') + input.stick.y
    const push = Math.min(Math.hypot(ix, iy), 1)
    if (push > 0) {
      const l = Math.hypot(ix, iy)
      ix /= l
      iy /= l
    }
    const [sy, cy] = [Math.sin(e.yaw), Math.cos(e.yaw)]
    const dirX = (ix * cy - iy * sy) * push
    const dirZ = (-ix * sy - iy * cy) * push
    let v = 0
    let floor = footing(m.x, m.z).y
    let jumped = false
    let grounded = true

    if (aq.state === 'Grounded') {
      const speed = walking && !m.carried && f.t < 0 && !kiss && !giftFrame ? push * (has('ShiftLeft', 'ShiftRight') || Math.hypot(input.stick.x, input.stick.y) > 0.92 ? RUN_SPEED : WALK_SPEED) * (touch ? TOUCH_PACE : 1) : 0
      const wantX = (ix * cy - iy * sy) * speed
      const wantZ = (-ix * sy - iy * cy) * speed
      m.vx = damp(m.vx, wantX, 11, dt)
      m.vz = damp(m.vz, wantZ, 11, dt)
      holdForKiss(Boolean(kiss || giftFrame), m)
      if (m.carried) {
        m.vx = 0
        m.vz = 0
      }
      v = Math.hypot(m.vx, m.vz)

      // --- take the step, entering water when stepping into a navigable volume --------
      if (v > 0.02 && !m.carried) {
        const tryStep = (dx: number, dz: number) => {
          const [nx, nz] = pushOut(solids, m.x + dx, m.z + dz)
          const fAt = footing(nx, nz)
          const wAt = waterAt(nx, nz)
          if (wAt.inVolume && (!fAt.ok || fAt.y < wAt.surfaceY - 0.16)) {
            aq.x = m.x
            aq.y = m.y + m.hop.height
            aq.z = m.z
            aq.heading = m.heading
            const enterEv = tryEnterWater(aq, nx, nz, probes)
            if (enterEv) {
              emitAquatic(enterEv)
              m.hop = createHop()
              input.hop = false
              s.setAquatic(aq.state)
              return true
            }
          }
          if (!fAt.ok || Math.abs(fAt.y - footing(m.x, m.z).y) > 0.75) {
            // Also check slightly past an unwalkable shoreline rim (e.g. Hidden Blue moat edge).
            if (!fAt.ok) {
              aq.x = m.x
              aq.y = m.y + m.hop.height
              aq.z = m.z
              aq.heading = m.heading
              const enterEv = tryEnterWater(aq, nx, nz, probes)
              if (enterEv) {
                emitAquatic(enterEv)
                m.hop = createHop()
                input.hop = false
                s.setAquatic(aq.state)
                return true
              }
            }
            return false
          }
          m.x = nx
          m.z = nz
          return true
        }
        if (!tryStep(m.vx * dt, m.vz * dt) && !tryStep(m.vx * dt, 0)) tryStep(0, m.vz * dt)
        if (speed > 0 && aq.state === 'Grounded') m.heading += turn(m.heading, Math.atan2(m.vx, m.vz)) * Math.min(dt * 11, 1)
        if (!s.moved && v > 2) s.setMoved()
      }
      if (aq.state === 'Grounded') {
        floor = footing(m.x, m.z).y
        m.y = damp(m.y, floor, 22, dt)
        aq.x = m.x
        aq.y = m.y
        aq.z = m.z
        aq.heading = m.heading
        const wasVy = m.hop.vy
        if (!m.carried) stepHop(m.hop, { pressed: input.hop, grounded: m.hop.height <= 0.0001, dt })
        input.hop = false
        jumped = !m.carried && m.hop.vy > 0.5 && wasVy <= 0.5
        grounded = m.hop.height <= 0.0001 && m.hop.vy <= 0
      }
    }

    if (aq.state !== 'Grounded') {
      if (m.carried) {
        m.vx = 0
        m.vz = 0
      } else {
        const prevAqState = aq.state
        const nowMs = performance.now()
        const ringBoost = nowMs < input.boostUntil
        const glidePressed = input.glide || ringBoost
        const boost = Boolean(
          has('ShiftLeft', 'ShiftRight') || glidePressed || Math.hypot(input.stick.x, input.stick.y) > 0.92,
        )
        // If the player taps/holds mobile Glide or hits a Slipstream Ring without steering,
        // propel Mochi forward smoothly along their current heading.
        const hasMove = Math.hypot(dirX, dirZ) > 0.05
        const swimDirX = !hasMove && glidePressed ? Math.sin(m.heading) : dirX
        const swimDirZ = !hasMove && glidePressed ? Math.cos(m.heading) : dirZ
        holdForKiss(Boolean(kiss || giftFrame), aq)
        const res = stepAquatic(
          aq,
          {
            dt,
            moveX: swimDirX,
            moveZ: swimDirZ,
            pace: ringBoost ? 1.26 : input.glide ? 1.15 : touch ? Math.min(1, TOUCH_PACE * 1.15) : 1,
            cameraPitch: e.pitch,
            dive: input.dive || input.diveToggle,
            descend: input.descend || (!input.ascend && nowMs < input.plungeUntil),
            ascend: input.ascend,
            boost,
            surface: input.surface,
            canMove: walking && !m.carried && f.t < 0 && !kiss && !giftFrame,
          },
          probes,
        )
        if (boost && (hasMove || glidePressed) && Math.random() < dt * (ringBoost ? 22 : 10)) {
          fx.emit({ kind: ringBoost ? 'sparkle' : 'bubble', x: aq.x, y: aq.y + 0.2, z: aq.z, count: 1, power: 0.7 })
        }
        if (input.surface && res.state === 'SurfaceSwimming') input.surface = false
        if (prevAqState !== 'Diving' && res.state === 'Diving') mochiAudio.play('dive', Math.max(0, aq.surfaceY - aq.y))
        for (const ev of res.events) emitAquatic(ev)
        m.x = aq.x
        m.y = aq.y
        m.z = aq.z
        m.vx = aq.vx
        m.vz = aq.vz
        m.heading = aq.heading
        m.hop.height = 0
        m.hop.vy = 0
        input.hop = false
        v = Math.hypot(m.vx, m.vz)
        const exited = res.state === 'Grounded'
        floor = exited ? footing(m.x, m.z).y : aq.floorY
        grounded = exited
        if (!s.moved && v > 1.2) s.setMoved()
        if (exited) {
          input.diveToggle = false
          input.descend = false
          input.ascend = false
          input.surface = false
          input.glide = false
          input.plungeUntil = 0
          input.boostUntil = 0
          m.hop = createHop()
        }
        s.setAquatic(res.state)
      }
    }
    const swimming = isInWater(aq.state)
    const submerged = isSubmerged(aq.state)

    // Kiss turn: the pair faces each other without changing carry heading.
    if (kiss && kiss.cue.mode !== 'carry') {
      const toFace = turn(m.heading, kiss.cue.faceHeading) * (1 - Math.exp(-dt * 14))
      m.heading += toFace
      aq.heading = m.heading
    }
    // Gift turn: Mochi turns to offer the flower to Mochiko.
    if (giftFrame && !m.carried) {
      const toFace = turn(m.heading, Math.atan2(live.hx - m.x, live.hz - m.z)) * (1 - Math.exp(-dt * 12))
      m.heading += toFace
      aq.heading = m.heading
    }

    m.blush = damp(m.blush, giftFrame ? giftFrame.blush : 0, giftFrame ? 8 : 0.85, dt)
    m.carry = damp(m.carry, m.carried ? 1 : 0, 12, dt)

    let trigger = pendingTrigger.current ?? undefined
    let activity = pendingActivity.current
    pendingTrigger.current = null
    pendingActivity.current = undefined

    if (jumped) {
      trigger = 'jump'
      mochiAudio.play('boing')
      s.setHopped()
    }
    if (!trigger && walking && !m.carried && machine.current.state === 'sleep') trigger = 'wake'
    if (!trigger && walking && !m.carried && e.since > 2.2 && m.prevCamDist > 0 && now - m.startleAt > 4) {
      const camDistNow = Math.hypot(camera.position.x - m.x, camera.position.y - (m.y + 0.7), camera.position.z - m.z)
      const closing = (m.prevCamDist - camDistNow) / Math.max(dt, 1e-3)
      if (closing > 6 && camDistNow > 1.2 && camDistNow < 8) {
        trigger = 'startle'
        m.startleAt = now
      }
    }
    m.prevCamDist = Math.hypot(camera.position.x - m.x, camera.position.y - (m.y + 0.7), camera.position.z - m.z)
    if (!trigger && walking && !m.carried && !calm() && machine.current.state === 'idle' && machine.current.activity === 'none' && now > m.nextAct) {
      const zoneId = zoneAt(m.x, m.y, m.z)
      if (nearSitSpot(m.x, m.z)) trigger = 'sit'
      else if (zoneId && SNIFF_ZONES.includes(zoneId) && Math.random() < 0.6) trigger = 'sniff'
      else if (zoneId && BUTTERFLY_ZONES.includes(zoneId)) trigger = 'butterflies'
      else if (Math.random() < 0.45) trigger = 'lookAtCamera'
      m.nextAct = now + 4.5 + Math.random() * 5
    }

    const beforeState = machine.current.state
    const next = stepMochi(machine.current, {
      dt,
      speed: m.carried ? 0 : v,
      runSpeed: RUN_SPEED * 0.85,
      grounded,
      vy: m.hop.vy,
      trigger,
      activity,
      calm: calm(),
    })
    machine.current = next
    if (beforeState !== next.state) {
      if (next.state === 'sleep') m.pose = SLEEP_POSES[Math.floor(Math.random() * SLEEP_POSES.length)]
      if (next.state === 'land' && (beforeState === 'jump' || beforeState === 'fall')) mochiAudio.play('thump')
      if (next.state === 'eat' || next.state === 'busy_eating') m.nextMunch = now
    }
    if ((next.state === 'eat' || next.state === 'busy_eating') && now > m.nextMunch) {
      mochiAudio.play('munch')
      m.nextMunch = now + (next.state === 'busy_eating' ? 0.26 : 0.34)
    }
    mochiLive.state = next.state
    mochiLive.activity = next.activity
    mochiLive.stateTime = next.timeInState
    mochiLive.pose = m.pose
    mochiLive.blush = m.blush
    mochiLive.held = m.carried
    mochiLive.speed = v
    mochiLive.aquatic = aq.state
    mochiLive.swimStride = aq.swimStride
    mochiLive.swimPitch = aq.swimPitch
    mochiLive.swimGlide = aq.glide
    mochiLive.waterSurfaceY = aq.surfaceY
    const wonder = nearestWonder(m.x, m.z, s.found)
    mochiLive.wonderYaw = wonder ? turn(m.heading, wonder.yaw) : Number.NaN

    // --- keepsake deeds ----------------------------------------------------------------------
    const deedStars = useGameStore.getState().stars
    const starSpot = walking && !m.carried && f.t < 0 ? spotForDeed(m.x, m.z, m.y, deedStars) : null
    if (starSpot && starSpot.id === 'meadow') {
      if (grounded && Math.hypot(m.vx, m.vz) < 0.2) {
        const res = advanceStarStand(starLive.run, 'meadow', dt)
        if (res.progressed) starLive.run = res.state
        if (res.earned) earnStar(res.earned)
      } else {
        starLive.run = resetStarDeed(starLive.run, 'meadow')
      }
    } else {
      starLive.run = resetStarDeed(starLive.run, 'meadow')
    }
    if (jumped && starSpot && starSpot.id === 'grove') {
      const res = performStarAction(starLive.run, 'grove')
      starLive.run = res.state
      if (res.progressed) {
        starLive.pulse.grove = 1
        fx.emit({ kind: 'sparkle', x: m.x, y: m.y + 0.2, z: m.z, count: 4, power: 0.8 })
      }
      if (res.earned) earnStar(res.earned)
    }
    if (input.act) {
      input.act = false
      const kind = starSpot ? STAR_BY_ID[starSpot.id].deed.kind : null
      if (starSpot && (kind === 'water' || kind === 'skip' || kind === 'pat' || kind === 'light')) {
        const res = performStarAction(starLive.run, starSpot.id)
        starLive.run = res.state
        if (res.progressed) {
          starLive.pulse[starSpot.id] = 1
          m.blush = Math.max(m.blush, 0.6)
          if (starSpot.id === 'garden') {
            fx.emit({ kind: 'petal', x: starSpot.at[0], y: starSpot.y + 0.5, z: starSpot.at[1], count: 8, power: 1.15 })
            mochiAudio.play('splash')
          } else if (starSpot.id === 'pond') {
            const target = SKIP_TARGETS[(Math.max(1, Math.ceil(res.progress)) - 1) % SKIP_TARGETS.length]
            const dx = target[0] - m.x
            const dz = target[1] - m.z
            const d = Math.hypot(dx, dz) || 1
            starLive.skips.push({
              from: [m.x + (dx / d) * 0.9, m.y + 0.72, m.z + (dz / d) * 0.9],
              to: [target[0], SKIP_WATER_Y, target[1]],
              t: 0,
              landed: false,
            })
            mochiAudio.play('boing')
          } else if (starSpot.id === 'beach') {
            fx.emit({ kind: 'splash', x: starSpot.at[0], y: starSpot.y + 0.12, z: starSpot.at[1], count: 6, power: 0.75 })
            mochiAudio.play('thump')
          } else if (starSpot.id === 'stars') {
            fx.emit({ kind: 'sparkle', x: starSpot.at[0], y: starSpot.y + 1.6, z: starSpot.at[1], count: 4, power: 0.8 })
            mochiAudio.play('chirp')
          }
        }
        if (res.earned) earnStar(res.earned)
      } else {
        input.feed = true
      }
    }

    // --- feeding -----------------------------------------------------------------------------
    if (input.feed) {
      input.feed = false
      if (walking && f.t < 0 && useGameStore.getState().feedBerry()) {
        f.t = 0
        f.crumbs = 0
        pendingTrigger.current = 'eat'
        setMood('Happy', true)
      }
    }
    if (f.t >= 0) {
      f.t += dt
      if (f.t < 0.42) m.stride += dt * 10 * Math.min(f.t / 0.18, 1)
      const mouthY = m.y + m.hop.height + 0.62
      const mx = m.x + Math.sin(m.heading) * 0.34
      const mz = m.z + Math.cos(m.heading) * 0.34
      if (f.crumbs === 0 && f.t >= 0.5) {
        f.crumbs = 1
        setMood('Happy', true)
        fx.emit({ kind: 'crumb', x: mx, y: mouthY, z: mz, count: 6 })
      } else if (f.crumbs < 4 && f.t >= 0.5 + f.crumbs * 0.17) {
        f.crumbs += 1
        fx.emit({ kind: 'crumb', x: mx, y: mouthY - 0.04, z: mz, count: 4, power: 0.85 })
      }
      if (f.t >= 1.45) {
        f.t = -1
        if (m.cheer <= 0.35) {
          setMood('Excited', true)
          m.cheer = 1.5
        }
        fx.emit({ kind: 'heart', x: mx, y: mouthY + 0.25, z: mz, count: 3, power: 0.8 })
      }
    }

    // --- waddle ----------------------------------------------------------------------------
    m.stride += v * dt * 2.35
    const stepIndex = Math.floor(m.stride / Math.PI)
    if (stepIndex !== m.stepIndex) {
      m.stepIndex = stepIndex
      if (grounded && v > 0.8 && !m.carried) {
        mochiAudio.play('footstep')
        for (let i = 0; i < PUDDLES.length; i++) {
          const p = PUDDLES[i]
          if (Math.hypot(m.x - p.x, m.z - p.z) > p.r * 0.82) continue
          if (now - (tactileLive.puddleAt[i] ?? -9) < 0.5) continue
          tactileLive.puddleAt[i] = now
          spawnRipple(m.x, p.y + 0.01, m.z, 0.72, 0.95)
          fx.emit({ kind: 'splash', x: m.x, y: p.y + 0.05, z: m.z, count: 5, power: 0.75 })
          mochiAudio.play('splash')
        }
        if (onSand(m.x, m.z)) {
          tactileLive.footprints.push({ x: m.x, y: floor + 0.025, z: m.z, heading: m.heading + Math.PI / 2, age: 0, life: 5.5 })
          if (tactileLive.footprints.length > 36) tactileLive.footprints.shift()
        }
      }
    }
    if (grounded && v > RUN_SPEED * 0.72 && !m.carried && now > tactileLive.nextPetal) {
      const az = zoneAt(m.x, m.y, m.z)
      if (az === 'garden' || az === 'meadow' || az === 'strawberry') {
        tactileLive.nextPetal = now + 0.15
        fx.emit({ kind: 'petal', x: m.x, y: m.y + 0.14, z: m.z, count: 2, power: 0.85 })
      }
    }
    const gait = Math.min(v / WALK_SPEED, 1.25)
    if (body.current && lean.current) {
      if (swimming) {
        const carryLift = m.carry * 0.82 + Math.sin(now * 3.1) * 0.025 * m.carry
        body.current.position.set(m.x, m.y + carryLift, m.z)
        body.current.rotation.y = m.heading
        lean.current.rotation.z = Math.sin(aq.swimStride) * 0.08 * Math.min(v / 2.2 + 0.25, 1)
        lean.current.rotation.x = 0.05 * Math.min(v / 2.5, 1)
        const paddleSquash = 1 + 0.03 * Math.cos(aq.swimStride * 2)
        lean.current.scale.set(MOCHI / Math.sqrt(paddleSquash), MOCHI * paddleSquash, MOCHI / Math.sqrt(paddleSquash))
      } else {
        const bounce = Math.abs(Math.sin(m.stride)) * 0.11 * gait
        const carryLift = m.carry * 0.82 + Math.sin(now * 3.1) * 0.025 * m.carry
        body.current.position.set(m.x, m.y + m.hop.height + bounce - 0.01 + carryLift, m.z)
        body.current.rotation.y = m.heading
        lean.current.rotation.z = Math.sin(m.stride) * 0.12 * gait
        lean.current.rotation.x = 0.1 * gait
        const munch = f.t >= 0.48 && f.t < 1.35 ? Math.sin((f.t - 0.48) * 36) * 0.075 : 0
        const squash = 1 + 0.045 * Math.cos(m.stride * 2) * gait + munch
        lean.current.scale.set(MOCHI / Math.sqrt(squash), MOCHI * squash, MOCHI / Math.sqrt(squash))
      }
      if (kissFrame && kiss) {
        const carried = kiss.cue.mode === 'carry'
        body.current.position.y += kissFrame.hop * (carried ? 0.05 : 0.16)
        lean.current.rotation.x +=
          kissFrame.lean * (carried ? 0.18 : 0.34) - kissFrame.recoil * 0.2
        lean.current.rotation.z += Math.sin(kissFrame.blow * Math.PI) * 0.16
        const sy = 1 - 0.07 * kissFrame.anticipation - 0.1 * kissFrame.squash
        const sxz = 1 / Math.sqrt(Math.max(0.6, sy))
        lean.current.scale.x *= sxz
        lean.current.scale.y *= sy
        lean.current.scale.z *= sxz
      }
      if (giftFrame) {
        lean.current.rotation.x += giftFrame.lean * 0.32
        const sy = 1 + 0.03 * giftFrame.offer
        const sxz = 1 / Math.sqrt(sy)
        lean.current.scale.x *= sxz
        lean.current.scale.y *= sy
        lean.current.scale.z *= sxz
      }
    }
    if (held.current) {
      const show = f.t >= 0 && f.t < 1.36
      held.current.visible = show
      if (show) {
        const lift = Math.min(f.t / 0.38, 1)
        const eat = clamp((f.t - 0.55) / 0.7, 0, 1)
        const bite = Math.max(1 - eat * 0.94, 0.04)
        held.current.position.set(0, 0.63 + 0.16 * Math.sin(lift * Math.PI) - eat * 0.03, 0.64 - lift * 0.28)
        held.current.rotation.y = f.t * 2.4
        held.current.scale.setScalar(0.36 * bite * (0.4 + 0.6 * Math.min(f.t / 0.12, 1)))
      }
    }
    if (giftHeld.current) {
      const show = Boolean(giftFrame && giftFrame.offer > 0.01)
      giftHeld.current.visible = show
      if (show && giftFrame) {
        const o = giftFrame.offer
        giftHeld.current.position.set(0, 0.32 + 0.1 * o, 0.46 + 0.18 * o)
        giftHeld.current.rotation.set(0, Math.sin(giftFrame.elapsedMs * 0.004) * 0.25, 0.18 * o)
        giftHeld.current.scale.setScalar(0.44 * (0.4 + 0.6 * Math.min(o / 0.35, 1)))
      }
    }
    if (shadow.current) {
      if (swimming) {
        const depthGap = Math.max(0, m.y - aq.floorY)
        const fade = clamp(1 - depthGap / 3.2, 0.12, 0.42)
        shadow.current.position.set(m.x, aq.floorY + 0.04, m.z)
        shadow.current.quaternion.identity()
        shadow.current.scale.setScalar(1.05)
        ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.4 * fade
      } else {
        groundNormal(m.x, m.z, n)
        const lift = Math.min(m.hop.height + m.carry * 0.8, 1.2)
        shadow.current.position.set(m.x + n.x * 0.04, floor + 0.035, m.z + n.z * 0.04)
        shadow.current.quaternion.setFromUnitVectors(up, n)
        shadow.current.scale.setScalar(1.18 * (1 - 0.25 * lift))
        ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - 0.5 * lift)
      }
    }

    if (companion.current) {
      const c = companion.current
      c.visible = buddy
      if (buddy) {
        if (!m.buddyInit) {
          m.buddyInit = true
          c.position.set(m.x + 0.5, m.y + 0.95, m.z + 0.4)
        }
        const tx = m.x - Math.sin(m.heading) * 0.55 + Math.cos(m.heading) * 0.42
        const tz = m.z - Math.cos(m.heading) * 0.55 - Math.sin(m.heading) * 0.42
        const ty = m.y + 0.85 + m.carry * 0.75 + Math.sin(now * 2.4) * 0.09
        c.position.x = damp(c.position.x, tx, 4, dt)
        c.position.y = damp(c.position.y, ty, 4, dt)
        c.position.z = damp(c.position.z, tz, 4, dt)
        c.rotation.y = Math.atan2(m.x - c.position.x, m.z - c.position.z)
        if (wing.current) wing.current.scale.set(1, 0.35 + 0.65 * Math.abs(Math.sin(now * 22)), 1)
      } else {
        m.buddyInit = false
      }
    }
    if (trinket.current) {
      const tr = trinket.current
      if (trinkets && m.trinketTime < 0 && now > m.nextTrinket && next.state === 'idle' && grounded && !m.carried) {
        m.trinketTime = 0
        m.trinketX = m.x + Math.sin(m.heading) * 0.62
        m.trinketZ = m.z + Math.cos(m.heading) * 0.62
      }
      if (m.trinketTime >= 0) {
        m.trinketTime += dt
        const age = m.trinketTime
        if (!trinkets || age > 6) {
          m.trinketTime = -1
          m.nextTrinket = now + 12 + Math.random() * 10
          tr.visible = false
        } else {
          tr.visible = true
          const pop = Math.min(age / 0.35, 1)
          const vanish = Math.min((6 - age) / 0.5, 1)
          const scale = Math.max(0, pop * vanish * (1 + 0.15 * Math.sin(now * 5)))
          tr.scale.setScalar(scale)
          const fy = footing(m.trinketX, m.trinketZ).y
          tr.position.set(m.trinketX, fy + 0.12 + Math.abs(Math.sin(now * 3)) * 0.08 + (1 - pop) * 0.25, m.trinketZ)
          tr.rotation.y += dt * 2.5
        }
      } else {
        tr.visible = false
      }
    }

    // --- hamster ball ---------------------------------------------------------------------------
    const b = ball.current
    const [bx, bz] = [b.x - m.x, b.z - m.z]
    const gap = Math.hypot(bx, bz)
    if (gap < BALL + 0.42 && gap > 0.01) {
      const [ux, uz] = [bx / gap, bz / gap]
      const into = m.vx * ux + m.vz * uz
      const now = b.vx * ux + b.vz * uz
      if (into * 1.25 > now) {
        b.vx += ux * (into * 1.25 - now)
        b.vz += uz * (into * 1.25 - now)
      }
      b.x = m.x + ux * (BALL + 0.42)
      b.z = m.z + uz * (BALL + 0.42)
    }
    const slope = terrainNormal(b.x, b.z)
    b.vx += slope[0] * 7 * dt
    b.vz += slope[2] * 7 * dt
    // The sea rolls it back; the grass above the beach stops it.
    if (terrain(b.x, b.z) < 0.05 || beachMask(Math.atan2(b.z, b.x)) < 0.5) {
      const l = Math.hypot(b.x, b.z)
      const [tx, tz] = [(27 - b.x) / 12, (26 - b.z) / 12]
      b.vx += (tx - (b.x / l) * 0.4) * 9 * dt
      b.vz += (tz - (b.z / l) * 0.4) * 9 * dt
    }
    const drag = Math.exp(-dt * 1.15)
    b.vx *= drag
    b.vz *= drag
    if (Math.hypot(b.vx, b.vz) < 0.09) b.vx = b.vz = 0
    const [px, pz] = pushOut(solids, b.x + b.vx * dt, b.z + b.vz * dt, BALL)
    const [mx, mz] = [px - b.x, pz - b.z]
    b.x = px
    b.z = pz
    if (ballRef.current && ballShadow.current) {
      const rolled = Math.hypot(mx, mz)
      if (rolled > 1e-5) ballRef.current.quaternion.premultiply(q.setFromAxisAngle(axis.set(mz / rolled, 0, -mx / rolled), rolled / BALL))
      const y = Math.max(terrain(b.x, b.z), -0.25)
      ballRef.current.position.set(b.x, y + BALL, b.z)
      ballShadow.current.position.set(b.x, y + 0.04, b.z)
      ballShadow.current.quaternion.setFromUnitVectors(up, n.set(...slope))
    }

    // --- picking strawberries ---------------------------------------------------------------------
    if (walking && f.t < 0) {
      for (let i = 0; i < BERRY_SPOTS.length; i++) {
        if (!berries.ripe[i]) continue
        const spot = BERRY_SPOTS[i]
        if ((m.x - spot.x) ** 2 + (m.z - spot.z) ** 2 > BERRY_PICK_RADIUS * BERRY_PICK_RADIUS) continue
        if (Math.abs(m.y - terrain(spot.x, spot.z)) > 2.2) continue
        if (!pickBerry(berries, i)) continue
        const unlocked = useGameStore.getState().collectBerry()
        fx.emit({ kind: 'berry', x: spot.x, y: berryY(spot.x, spot.z) + 0.35, z: spot.z, count: 10 })
        if (unlocked.length) {
          fx.emit({ kind: 'unlock', x: m.x, y: m.y + 0.95, z: m.z, count: 18 })
          for (const id of unlocked) useIslandStore.getState().announce(id)
        }
        break
      }
    }

    // --- picking wildflowers ----------------------------------------------------------------------
    if (walking && f.t < 0 && !giftFrame && !kiss) {
      for (let i = 0; i < FLOWER_SPOTS.length; i++) {
        if (!flowers.ripe[i]) continue
        const spot = FLOWER_SPOTS[i]
        if ((m.x - spot.x) ** 2 + (m.z - spot.z) ** 2 > FLOWER_PICK_RADIUS * FLOWER_PICK_RADIUS) continue
        if (Math.abs(m.y - flowerY(spot.x, spot.z)) > 2.2) continue
        if (!pickFlower(flowers, i)) continue
        useGameStore.getState().collectFlower()
        const fy = flowerY(spot.x, spot.z)
        fx.emit({ kind: 'petal', x: spot.x, y: fy + 0.5, z: spot.z, count: 6, power: 0.9 })
        fx.emit({ kind: 'sparkle', x: spot.x, y: fy + 0.55, z: spot.z, count: 3, power: 0.7 })
        mochiAudio.play('pickup')
        break
      }
    }

    // --- arriving somewhere -----------------------------------------------------------------------
    let here: ZoneId | null = null
    for (const z of ZONES) if (Math.hypot(m.x - z.at[0], m.z - z.at[1]) < z.radius && (z.id !== 'stars' || m.y > STARS.y - 2)) here = z.id
    if (walking && here !== s.here) {
      const fresh = here && !s.found.includes(here)
      s.arrive(here)
      if (fresh) {
        const mood = here === 'stars' || allFound(useIslandStore.getState().found) ? 'Excited' : 'Happy'
        setMood(mood, true)
        m.cheer = 2.6
      }
    }
    if (m.cheer > 0) {
      m.cheer -= dt
      if (m.cheer <= 0) setMood(moodFor(machine.current.state, machine.current.activity))
    } else {
      setMood(moodFor(machine.current.state, machine.current.activity))
    }

    // --- camera ---------------------------------------------------------------------------------------
    // Narrow windows need to stand further back, and so do short ones where the place picker takes its share.
    const lift = walking ? 0 : size.width >= 1024 ? 34 : 96
    const tall = clamp(1.42 / (size.width / size.height), 1, 2.35)
    const squat = Math.max(tall, 0.9 / (1 - (2 * lift) / size.height))
    const take = 1 - Math.exp(-dt * 16)
    const [ty, tp] = [e.dYaw * take, e.dPitch * take]
    e.dYaw -= ty
    e.dPitch -= tp
    if (walking) {
      // Look up a hill while climbing it, and ease closer/softer underwater so confined spaces stay clear.
      const ahead = footing(m.x + Math.sin(m.heading) * 6, m.z + Math.cos(m.heading) * 6)
      const rise = !swimming && ahead.ok ? ahead.y - m.y : 0
      const pitch = submerged ? 0.22 : swimming ? 0.34 : clamp(CAMERA_PITCH - rise * 0.03, 0.3, 0.62)
      const settle = smooth(0, 2.2, e.since)
      const follow = mix(2.4, swimming ? 9 : 12, settle)
      const lookLift = submerged ? 0.62 : swimming ? 0.92 : 1.2 + m.hop.height * 0.4
      e.look.x = damp(e.look.x, m.x, follow, dt)
      e.look.y = damp(e.look.y, m.y + lookLift, mix(2.4, submerged ? 8 : 7, settle), dt)
      e.look.z = damp(e.look.z, m.z, follow, dt)
      e.yaw += ty
      e.pitch = clamp(e.pitch + tp, submerged ? -0.88 : 0.06, submerged ? 1.18 : 1.25)
      const idle = air.uTime.value - e.touched
      if (e.since < 1.6 && e.touched < 0) {
        e.yaw += turn(e.yaw, m.heading + Math.PI) * Math.min(dt * 3.2, 1)
        e.pitch = damp(e.pitch, pitch, 3, dt)
      } else if (idle > CAMERA_RECENTER && !e.dragging && v > (swimming ? 0.7 : 1)) {
        // Drift round behind him, but never fight a walk straight at the camera.
        const off = turn(e.yaw, m.heading + Math.PI)
        e.yaw += off * Math.min(dt * 1.15, 1) * (1 - smooth(1.9, 2.9, Math.abs(off)))
        if (!submerged) e.pitch = damp(e.pitch, pitch, 0.7, dt)
      }
      const distScale = submerged ? 0.78 : swimming ? 0.92 : 1
      e.distance = damp(e.distance, CAMERA_DISTANCE * distScale * e.zoom * Math.min(tall, 1.35), mix(1.9, 6, settle), dt)
    } else {
      const view = s.place ? zoneById[s.place].view : AERIAL
      const pace = mix(1.1, 2.6, smooth(0, 1.2, e.since))
      e.look.set(damp(e.look.x, view.look[0], pace, dt), damp(e.look.y, view.look[1], pace, dt), damp(e.look.z, view.look[2], pace, dt))
      if (e.touched < 0) {
        e.yaw += turn(e.yaw, view.yaw) * (1 - Math.exp(-dt * pace))
        e.pitch = damp(e.pitch, view.pitch, pace, dt)
      } else {
        e.yaw += ty
        e.pitch = clamp(e.pitch + tp, 0.05, 1.35)
      }
      if (!s.place && !calm() && e.since > 6 && !e.dragging && air.uTime.value - e.touched > 4) {
        if (e.touched < 0) e.touched = 0 // from here on the camera is free to drift
        e.yaw += dt * 0.022
      }
      e.distance = damp(e.distance, view.distance * e.zoom * (s.place ? Math.min(Math.max(tall, Math.min(squat, 1.2)), 1.75) : squat), pace, dt)
    }
    if (cut.current) {
      // Reduced motion: arrive in one step instead of flying there.
      cut.current = false
      const view = walking
        ? { look: [m.x, m.y + 1.2, m.z], yaw: m.heading + Math.PI, pitch: CAMERA_PITCH, distance: CAMERA_DISTANCE * Math.min(tall, 1.35) }
        : s.place
          ? zoneById[s.place].view
          : AERIAL
      e.look.set(view.look[0], view.look[1], view.look[2])
      e.yaw = view.yaw
      e.pitch = view.pitch
      e.distance = walking ? view.distance : view.distance * (s.place ? Math.min(Math.max(tall, Math.min(squat, 1.2)), 1.75) : squat)
      e.since = 9
    }
    const flat = Math.cos(e.pitch) * e.distance
    camera.position.set(e.look.x + Math.sin(e.yaw) * flat, e.look.y + Math.sin(e.pitch) * e.distance, e.look.z + Math.cos(e.yaw) * flat)
    // Stay out of terrain and underwater beds without blocking underwater camera diving.
    const { x: cx, z: cz } = camera.position
    const camProbe = waterAt(cx, cz)
    if (submerged || (swimming && camera.position.y < aq.surfaceY + 0.15)) {
      const bed = waterFloorAt(cx, cz)
      camera.position.y = Math.max(camera.position.y, bed + 0.38)
      if (camProbe.ceilingY !== undefined && Number.isFinite(camProbe.ceilingY)) {
        camera.position.y = Math.min(camera.position.y, camProbe.ceilingY - 0.38)
      }
    } else {
      let least = inland(cx, cz) > -1.5 ? terrain(cx, cz) + 0.75 : 0.9
      if (Math.hypot(cx - STARS.x, cz - STARS.z) < starsRim(0) + 1 && e.look.y > STARS.y - 2) least = STARS.y + 1.4
      camera.position.y = Math.max(camera.position.y, least)
    }
    camera.lookAt(e.look)
    if (import.meta.env.DEV) {
      const at = (window as { __cam?: number[] }).__cam // free camera for close-up checks
      if (at) {
        camera.position.set(at[0], at[1], at[2])
        camera.lookAt(at[3], at[4], at[5])
      }
    }
    // The place picker covers the bottom edge, so postcards sit a little higher.
    if (offset.current !== `${lift} ${size.width} ${size.height}`) {
      offset.current = `${lift} ${size.width} ${size.height}`
      ;(camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, 0, lift, size.width, size.height)
    }

    const camVol = waterVolumeAt(cx, cz) ?? (aq.volumeId && aq.volumeId in waterVolumeById ? waterVolumeById[aq.volumeId as WaterVolumeId] : null)
    const mochiOcean = swimming ? oceanBiomeAt(m.x, m.z) : null
    const camOcean = camVol ? null : (oceanBiomeAt(cx, cz) ?? mochiOcean)
    const activeSurfaceY = camProbe.inVolume ? camProbe.surfaceY : (camVol?.surfaceY ?? aq.surfaceY)
    const camSubmersion = camProbe.inVolume || camVol || camOcean ? activeSurfaceY - camera.position.y : -1
    const mochiDepth = swimming ? Math.max(0, aq.surfaceY - m.y) : 0
    const effectiveDepth = Math.max(camSubmersion, submerged ? mochiDepth : 0)
    const depthAtmo = depthAtmosphereAt(
      effectiveDepth,
      camVol?.environment.fogColor ?? camOcean?.fogColor,
      camOcean?.biolumBonus ?? 0,
    )

    const targetUw = (camProbe.inVolume || camVol || camOcean) && (camSubmersion > 0 || submerged)
      ? clamp(Math.max(camSubmersion / 0.35, submerged ? 0.75 : 0), 0, 1)
      : 0
    underwaterBlend.current = damp(underwaterBlend.current, targetUw, 7, dt)
    const uw = underwaterBlend.current
    air.uUnderwater.value = uw
    air.uDepthSun.value = mix(1, depthAtmo.sunFactor, uw)
    air.uBiolum.value = mix(0, depthAtmo.biolumGlow, uw)
    if (uw > 0.01) {
      underwaterColor.setStyle(depthAtmo.fogColor, THREE.SRGBColorSpace)
      air.uUnderwaterColor.value.lerp(underwaterColor, Math.min(1, dt * 6))
    }
    s.setDepth(submerged ? mochiDepth : 0, submerged ? depthAtmo.zoneId : 'surface')
    s.setOceanNav(mochiOcean?.id ?? null, !ret.active && shouldOfferIslandReturn(m.x, m.z, aq.state))

    const mist = scene.fog as THREE.Fog | null
    if (mist) {
      const aboveNear = Math.max(95, e.distance)
      const aboveFar = useQualityStore.getState().profile.fogFar
      air.uMist.value = aboveNear
      const uwNear = camVol ? Math.min(camVol.environment.fogNear, depthAtmo.fogNear) : depthAtmo.fogNear
      const uwFar = camVol ? mix(camVol.environment.fogFar, depthAtmo.fogFar, smooth(2, 10, effectiveDepth)) : depthAtmo.fogFar
      mist.near = mix(aboveNear, uwNear, uw)
      mist.far = mix(aboveFar, uwFar, uw)
      mist.color.copy(air.aboveFog).lerp(air.uUnderwaterColor.value, uw)
    }
    air.uMochi.value.set(m.x, m.y, m.z, walking ? 1 : damp(air.uMochi.value.w, 0, 6, dt))
    live.x = m.x
    live.y = m.y
    live.z = m.z
    live.heading = m.heading
    live.camYaw = e.yaw
    live.bx = b.x
    live.by = Math.max(terrain(b.x, b.z), -0.25) + BALL
    live.bz = b.z
    live.listeners.forEach((fn) => fn())
  })

  const softShadow = useMemo(() => new THREE.MeshBasicMaterial({ map: halo(), color: srgb('#4C6A48'), transparent: true, opacity: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [])
  const sandShadow = useMemo(() => new THREE.MeshBasicMaterial({ map: halo(), color: srgb('#A88358'), transparent: true, opacity: 0.4, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [])
  const disc = useMemo(() => new THREE.PlaneGeometry(1.7, 1.7).rotateX(-Math.PI / 2), [])
  const hoops = useMemo(() => hamsterBall(), [])
  const clay = useMemo(() => islandClay({ side: THREE.DoubleSide }), [])
  const berryGeo = useMemo(() => strawberry(), [])
  const giftFlowerGeo = useMemo(() => flowerGeometry('tulipCoral'), [])
  const berryMat = useMemo(() => islandClay({ foliage: true, yields: false }), [])
  const shell = useMemo(() => new THREE.MeshPhysicalMaterial({ color: srgb('#FFEFF0'), transparent: true, opacity: 0.22, roughness: 0.12, depthWrite: false, side: THREE.DoubleSide }), [])
  const buddyMat = useMemo(() => new THREE.MeshLambertMaterial({ color: srgb('#FFE08A'), emissive: srgb('#8A6414'), emissiveIntensity: 0.35 }), [])
  const wingMat = useMemo(() => new THREE.MeshLambertMaterial({ color: srgb('#FFF8E8'), transparent: true, opacity: 0.78, side: THREE.DoubleSide, depthWrite: false }), [])
  const trinketMat = useMemo(() => new THREE.MeshLambertMaterial({ color: srgb('#F5B4C2'), emissive: srgb('#7A3A48'), emissiveIntensity: 0.28 }), [])

  return (
    <>
      <group ref={body}>
        <group ref={lean} scale={MOCHI}>
          <HamsterModel inspect={false} kissRole="mochi" worn={worn} onPet={pet} onPickupStart={pickupStart} onPickupEnd={pickupEnd} />
        </group>
        <group ref={held} visible={false}>
          <mesh geometry={berryGeo} material={berryMat} />
        </group>
        <group ref={giftHeld} visible={false}>
          <mesh geometry={giftFlowerGeo} material={berryMat} />
        </group>
      </group>
      <ExpressionParticles anchor={body} scale={MOCHI * 1.5} />
      <group ref={companion} visible={false}>
        <mesh material={buddyMat} scale={[0.085, 0.07, 0.1]}>
          <sphereGeometry args={[1, 12, 8]} />
        </mesh>
        <group ref={wing}>
          <mesh material={wingMat} position={[-0.075, 0.04, 0]} rotation={[0, 0, 0.35]} scale={[0.09, 0.018, 0.055]}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
          <mesh material={wingMat} position={[0.075, 0.04, 0]} rotation={[0, 0, -0.35]} scale={[0.09, 0.018, 0.055]}>
            <sphereGeometry args={[1, 8, 6]} />
          </mesh>
        </group>
      </group>
      <mesh ref={trinket} visible={false} material={trinketMat}>
        <octahedronGeometry args={[0.12, 0]} />
      </mesh>
      <mesh ref={shadow} geometry={disc} material={softShadow} renderOrder={1} />
      <group ref={ballRef} scale={BALL}>
        <mesh geometry={hoops} material={clay} />
        <mesh material={shell} renderOrder={3}>
          <sphereGeometry args={[0.985, 36, 24]} />
        </mesh>
      </group>
      <mesh ref={ballShadow} geometry={disc} material={sandShadow} renderOrder={1} scale={1.5} />
      <KissDirector />
      <GiftDirector />
      <CareDirector />
      {/* Mochiko — follows / rests near cottage; separate from player model */}
      <Her />
    </>
  )
}
