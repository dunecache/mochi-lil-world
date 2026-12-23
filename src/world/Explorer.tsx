import { useEffect, useMemo, useRef } from 'react'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { HamsterModel } from '../components/HamsterModel'
import { srgb } from '../lib/clay'
import { useDemoStore } from '../store/useDemoStore'
import { useGameStore } from '../store'
import { pickBerry } from '../game/berries'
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
import { hamsterBall } from './builds'
import { strawberry } from './flora'
import { fx } from './fx'
import { AERIAL, STARS, ZONES, beachMask, clamp, footing, inland, mix, smooth, starsRim, terrain, terrainNormal, zoneById, type ZoneId } from './layout'
import { air, halo, islandClay } from './materials'
import { pushOut, type Solid } from './scatter'
import { allFound, input, live, useIslandStore } from './useIslandStore'

const { damp } = THREE.MathUtils
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from))
const calm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/** Model units -> island units. Mochi stands about one unit tall. */
const MOCHI = 0.46
const BALL = 0.92

/** Slope-aware normal for whatever Mochi stands on. */
function groundNormal(x: number, z: number, out: THREE.Vector3) {
  const d = 0.3
  const y = (a: number, b: number) => footing(a, b).y
  return out.set(y(x - d, z) - y(x + d, z), 2 * d, y(x, z - d) - y(x, z + d)).normalize()
}

export function Explorer({ solids }: { solids: Solid[] }) {
  const body = useRef<THREE.Group>(null)
  const lean = useRef<THREE.Group>(null)
  const shadow = useRef<THREE.Mesh>(null)
  const ballRef = useRef<THREE.Group>(null)
  const ballShadow = useRef<THREE.Mesh>(null)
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
  const feed = useRef({ t: -1, crumbs: 0 })

  const start = zoneById.garden
  const mochi = useRef({ x: start.spawn[0], z: start.spawn[1], y: footing(...start.spawn).y, vx: 0, vz: 0, heading: 0.1, hop: createHop(), stride: 0, cheer: 0 })
  const ball = useRef({ x: 32.4, z: 26.4, y: 1.5, vx: 0, vz: 0 })
  const eye = useRef({ look: new THREE.Vector3(...AERIAL.look), yaw: AERIAL.yaw - 0.5, pitch: AERIAL.pitch, distance: AERIAL.distance * 1.12, zoom: 1, dYaw: 0, dPitch: 0, since: 99, touched: -99, dragging: false })
  const cut = useRef(false)
  const offset = useRef('')
  const touch = useMemo(() => window.matchMedia('(pointer: coarse)').matches, [])
  const tick = useIslandStore((s) => s.tick)

  // --- orbit and zoom ----------------------------------------------------------
  useEffect(() => {
    const el = gl.domElement
    const fingers = new Map<number, { x: number; y: number }>()
    let pinch = 0
    const e = eye.current
    const down = (ev: PointerEvent) => {
      fingers.set(ev.pointerId, { x: ev.clientX, y: ev.clientY })
      el.setPointerCapture(ev.pointerId)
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
    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', up)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', up)
      el.removeEventListener('wheel', wheel)
    }
  }, [gl])

  // --- keyboard ------------------------------------------------------------------
  useEffect(() => {
    const MOVES = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ShiftLeft', 'ShiftRight'])
    const down = (ev: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return
      const walking = useIslandStore.getState().mode === 'walk'
      if (ev.metaKey || ev.ctrlKey || ev.altKey || ev.repeat) return
      if (MOVES.has(ev.code)) {
        // Any movement key starts the walk; no need to find the button first.
        if (!walking && !ev.code.startsWith('Shift')) useIslandStore.getState().walk()
        input.keys.add(ev.code)
        if (ev.code.startsWith('Arrow')) ev.preventDefault()
      } else if (ev.code === 'Space' && walking && !(ev.target instanceof HTMLButtonElement)) {
        input.hop = true
        ev.preventDefault()
      } else if (ev.code === 'KeyE' && walking && !(ev.target instanceof HTMLButtonElement)) {
        input.feed = true
        ev.preventDefault()
      }
    }
    const up = (ev: KeyboardEvent) => input.keys.delete(ev.code)
    const clear = () => input.keys.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', clear)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', clear)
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
    feed.current.t = -1
    input.feed = false
    if (s.mode === 'look' && s.place) {
      // He poses in every postcard, facing the camera. A walk then starts from there.
      const z = zoneById[s.place]
      Object.assign(mochi.current, { x: z.spawn[0], z: z.spawn[1], y: footing(...z.spawn).y, vx: 0, vz: 0, heading: z.view.yaw - 0.25, hop: createHop(), stride: 0, cheer: 0 })
    } else if (s.mode === 'walk' && s.place) mochi.current.heading = zoneById[s.place].heading
  }, [tick])

  const n = useMemo(() => new THREE.Vector3(), [])
  const up = useMemo(() => new THREE.Vector3(0, 1, 0), [])
  const q = useMemo(() => new THREE.Quaternion(), [])
  const axis = useMemo(() => new THREE.Vector3(), [])

  useFrame((_, raw) => {
    const dt = Math.min(raw, 1 / 20)
    air.uTime.value += dt
    const s = useIslandStore.getState()
    const walking = s.mode === 'walk'
    const m = mochi.current
    const e = eye.current
    const f = feed.current
    e.since += dt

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
    const speed = walking && f.t < 0 ? push * (has('ShiftLeft', 'ShiftRight') || Math.hypot(input.stick.x, input.stick.y) > 0.92 ? RUN_SPEED : WALK_SPEED) * (touch ? TOUCH_PACE : 1) : 0
    const [sy, cy] = [Math.sin(e.yaw), Math.cos(e.yaw)]
    const wantX = (ix * cy - iy * sy) * speed
    const wantZ = (-ix * sy - iy * cy) * speed
    m.vx = damp(m.vx, wantX, 11, dt)
    m.vz = damp(m.vz, wantZ, 11, dt)
    const v = Math.hypot(m.vx, m.vz)

    // --- take the step, sliding along anything in the way --------------------------------
    if (v > 0.02) {
      const tryStep = (dx: number, dz: number) => {
        const [nx, nz] = pushOut(solids, m.x + dx, m.z + dz)
        const f = footing(nx, nz)
        if (!f.ok || Math.abs(f.y - footing(m.x, m.z).y) > 0.75) return false
        m.x = nx
        m.z = nz
        return true
      }
      if (!tryStep(m.vx * dt, m.vz * dt) && !tryStep(m.vx * dt, 0)) tryStep(0, m.vz * dt)
      if (speed > 0) m.heading += turn(m.heading, Math.atan2(m.vx, m.vz)) * Math.min(dt * 11, 1)
      if (!s.moved && v > 2) s.setMoved()
    }
    const floor = footing(m.x, m.z).y
    m.y = damp(m.y, floor, 22, dt)
    stepHop(m.hop, { pressed: input.hop, grounded: m.hop.height <= 0.0001, dt })
    input.hop = false

    // --- feeding -----------------------------------------------------------------------------
    if (input.feed) {
      input.feed = false
      if (walking && f.t < 0 && useGameStore.getState().feedBerry()) {
        f.t = 0
        f.crumbs = 0
        useDemoStore.setState((d) => ({ expression: 'Happy', expressionTick: d.expressionTick + 1 }))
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
        useDemoStore.setState((d) => ({ expression: 'Happy', expressionTick: d.expressionTick + 1 }))
        fx.emit({ kind: 'crumb', x: mx, y: mouthY, z: mz, count: 6 })
      } else if (f.crumbs < 4 && f.t >= 0.5 + f.crumbs * 0.17) {
        f.crumbs += 1
        fx.emit({ kind: 'crumb', x: mx, y: mouthY - 0.04, z: mz, count: 4, power: 0.85 })
      }
      if (f.t >= 1.45) {
        f.t = -1
        if (m.cheer <= 0.35) {
          useDemoStore.setState((d) => ({ expression: 'Excited', expressionTick: d.expressionTick + 1 }))
          m.cheer = 1.5
        }
        fx.emit({ kind: 'heart', x: mx, y: mouthY + 0.25, z: mz, count: 3, power: 0.8 })
      }
    }

    // --- waddle ----------------------------------------------------------------------------
    m.stride += v * dt * 2.35
    const gait = Math.min(v / WALK_SPEED, 1.25)
    if (body.current && lean.current) {
      const bounce = Math.abs(Math.sin(m.stride)) * 0.11 * gait
      body.current.position.set(m.x, m.y + m.hop.height + bounce - 0.01, m.z)
      body.current.rotation.y = m.heading
      lean.current.rotation.z = Math.sin(m.stride) * 0.12 * gait
      lean.current.rotation.x = 0.1 * gait
      const munch = f.t >= 0.48 && f.t < 1.35 ? Math.sin((f.t - 0.48) * 36) * 0.075 : 0
      const squash = 1 + 0.045 * Math.cos(m.stride * 2) * gait + munch
      lean.current.scale.set(MOCHI / Math.sqrt(squash), MOCHI * squash, MOCHI / Math.sqrt(squash))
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
    if (shadow.current) {
      groundNormal(m.x, m.z, n)
      shadow.current.position.set(m.x + n.x * 0.04, floor + 0.035, m.z + n.z * 0.04)
      shadow.current.quaternion.setFromUnitVectors(up, n)
      shadow.current.scale.setScalar(1.18 * (1 - 0.25 * Math.min(m.hop.height, 1)))
      ;(shadow.current.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - 0.5 * Math.min(m.hop.height, 1))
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

    // --- arriving somewhere -----------------------------------------------------------------------
    let here: ZoneId | null = null
    for (const z of ZONES) if (Math.hypot(m.x - z.at[0], m.z - z.at[1]) < z.radius && (z.id !== 'stars' || m.y > STARS.y - 2)) here = z.id
    if (walking && here !== s.here) {
      const fresh = here && !s.found.includes(here)
      s.arrive(here)
      if (fresh) {
        const mood = here === 'stars' || allFound(useIslandStore.getState().found) ? 'Excited' : 'Happy'
        useDemoStore.setState((d) => ({ expression: mood, expressionTick: d.expressionTick + 1 }))
        m.cheer = 2.6
      }
    }
    if (m.cheer > 0 && (m.cheer -= dt) <= 0) useDemoStore.setState((d) => ({ expression: 'Neutral', expressionTick: d.expressionTick + 1 }))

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
      // Look up a hill while climbing it, and down over the island from the top.
      const ahead = footing(m.x + Math.sin(m.heading) * 6, m.z + Math.cos(m.heading) * 6)
      const rise = ahead.ok ? ahead.y - m.y : 0
      const pitch = clamp(CAMERA_PITCH - rise * 0.03, 0.3, 0.62)
      const settle = smooth(0, 2.2, e.since)
      const follow = mix(2.4, 12, settle)
      e.look.x = damp(e.look.x, m.x, follow, dt)
      e.look.y = damp(e.look.y, m.y + 1.2 + m.hop.height * 0.4, mix(2.4, 7, settle), dt)
      e.look.z = damp(e.look.z, m.z, follow, dt)
      e.yaw += ty
      e.pitch = clamp(e.pitch + tp, 0.06, 1.25)
      const idle = air.uTime.value - e.touched
      if (e.since < 1.6 && e.touched < 0) {
        e.yaw += turn(e.yaw, m.heading + Math.PI) * Math.min(dt * 3.2, 1)
        e.pitch = damp(e.pitch, pitch, 3, dt)
      } else if (idle > CAMERA_RECENTER && !e.dragging && v > 1) {
        // Drift round behind him, but never fight a walk straight at the camera.
        const off = turn(e.yaw, m.heading + Math.PI)
        e.yaw += off * Math.min(dt * 1.15, 1) * (1 - smooth(1.9, 2.9, Math.abs(off)))
        e.pitch = damp(e.pitch, pitch, 0.7, dt)
      }
      e.distance = damp(e.distance, CAMERA_DISTANCE * e.zoom * Math.min(tall, 1.35), mix(1.9, 6, settle), dt)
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
    // stay out of the hills and the sea
    const { x: cx, z: cz } = camera.position
    let least = inland(cx, cz) > -1.5 ? terrain(cx, cz) + 0.75 : 0.9
    if (Math.hypot(cx - STARS.x, cz - STARS.z) < starsRim(0) + 1 && e.look.y > STARS.y - 2) least = STARS.y + 1.4
    camera.position.y = Math.max(camera.position.y, least)
    camera.lookAt(e.look)
    if (import.meta.env.DEV) {
      Object.assign(window, { __mochi: m })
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

    const mist = scene.fog as THREE.Fog | null
    if (mist) {
      air.uMist.value = Math.max(95, e.distance)
      mist.near = air.uMist.value
      mist.far = mist.near + 270
    }
    air.uMochi.value.set(m.x, m.y, m.z, walking ? 1 : damp(air.uMochi.value.w, 0, 6, dt))
    live.x = m.x
    live.y = m.y
    live.z = m.z
    live.heading = m.heading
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
  const berryMat = useMemo(() => islandClay({ foliage: true, yields: false }), [])
  const shell = useMemo(() => new THREE.MeshPhysicalMaterial({ color: srgb('#FFEFF0'), transparent: true, opacity: 0.22, roughness: 0.12, depthWrite: false, side: THREE.DoubleSide }), [])

  return (
    <>
      <group ref={body}>
        <group ref={lean} scale={MOCHI}>
          <HamsterModel inspect={false} worn={worn} />
        </group>
        <group ref={held} visible={false}>
          <mesh geometry={berryGeo} material={berryMat} />
        </group>
      </group>
      <mesh ref={shadow} geometry={disc} material={softShadow} renderOrder={1} />
      <group ref={ballRef} scale={BALL}>
        <mesh geometry={hoops} material={clay} />
        <mesh material={shell} renderOrder={3}>
          <sphereGeometry args={[0.985, 36, 24]} />
        </mesh>
      </group>
      <mesh ref={ballShadow} geometry={disc} material={sandShadow} renderOrder={1} scale={1.5} />
    </>
  )
}
