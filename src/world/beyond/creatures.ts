import type { Phase, Weather } from './time'

/**
 * Creatures are not decorations. Each runs a tiny state machine that reacts to Mochi:
 * they idle, wander, follow when he comes near, hide when he crowds them, and sometimes
 * lead him toward a hidden place. No quest markers — just curiosity meeting curiosity.
 */

export type CreatureKind = 'bubblefish' | 'glowbell' | 'drift' | 'pebble' | 'mallow' | 'oldmoss'
export type CreatureMood = 'idle' | 'wander' | 'follow' | 'hide' | 'eat' | 'sleep' | 'lead'

export interface KindTraits {
  speed: number
  followRadius: number
  /** 0..1 chance to take interest when Mochi is near. */
  curiosity: number
  /** True for creatures that can guide Mochi to a secret. */
  leads: boolean
  glows: boolean
  size: number
  /** Time-of-day phases during which the kind is awake and out. */
  active: Phase[]
  /** Appears more readily in rain. */
  rain: boolean
}

export const CREATURE_TRAITS: Record<CreatureKind, KindTraits> = {
  bubblefish: { speed: 1.4, followRadius: 7, curiosity: 0.9, leads: true, glows: false, size: 0.5, active: ['morning', 'afternoon', 'evening', 'night'], rain: true },
  glowbell: { speed: 0.7, followRadius: 5, curiosity: 0.3, leads: false, glows: true, size: 0.9, active: ['evening', 'night'], rain: true },
  drift: { speed: 1.9, followRadius: 6, curiosity: 0.5, leads: false, glows: false, size: 0.7, active: ['morning', 'afternoon', 'evening'], rain: false },
  pebble: { speed: 0.5, followRadius: 3, curiosity: 0.2, leads: false, glows: false, size: 0.8, active: ['morning', 'afternoon', 'evening', 'night'], rain: true },
  mallow: { speed: 0.6, followRadius: 4, curiosity: 0.4, leads: true, glows: false, size: 0.7, active: ['morning', 'afternoon'], rain: false },
  oldmoss: { speed: 0.45, followRadius: 9, curiosity: 0.7, leads: true, glows: false, size: 1.6, active: ['afternoon', 'evening', 'night'], rain: true },
}

export interface Creature {
  kind: CreatureKind
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  heading: number
  mood: CreatureMood
  timer: number
  target: [number, number, number] | null
  seed: number
}

export interface CreatureContext {
  mochi: { x: number; y: number; z: number; distance: number; present: boolean }
  time01: number
  weather: Weather
  dt: number
  rng: () => number
}

const phaseOf = (t01: number): Phase => {
  const t = ((t01 % 1) + 1) % 1
  if (t < 0.25) return 'morning'
  if (t < 0.5) return 'afternoon'
  if (t < 0.75) return 'evening'
  return 'night'
}

function awake(c: Creature, ctx: CreatureContext): boolean {
  const t = CREATURE_TRAITS[c.kind]
  if (!t.active.includes(phaseOf(ctx.time01))) return false
  if (ctx.weather === 'rain' && !t.rain) return false
  return true
}

export function createCreature(kind: CreatureKind, x: number, y: number, z: number, seed = 0): Creature {
  return {
    kind,
    x,
    y,
    z,
    vx: 0,
    vy: 0,
    vz: 0,
    heading: Math.random() * Math.PI * 2,
    mood: 'idle',
    timer: Math.random() * 3,
    target: null,
    seed,
  }
}

const hypot3 = (x: number, y: number, z: number) => Math.hypot(x, y, z) || 1

/**
 * Advance one creature. Pure aside from the supplied RNG, so the same inputs reproduce the
 * same swim — handy for tests and for deterministic streaming.
 */
export function stepCreature(c: Creature, ctx: CreatureContext): Creature {
  const dt = ctx.dt
  const t = CREATURE_TRAITS[c.kind]
  c.timer -= dt

  if (!awake(c, ctx)) {
    c.mood = 'sleep'
    c.vx *= 0.8
    c.vy *= 0.8
    c.vz *= 0.8
    c.x += c.vx * dt
    c.y += c.vy * dt
    c.z += c.vz * dt
    return c
  }

  const dist = ctx.mochi.distance
  const near = dist < t.followRadius
  const tooClose = dist < 1.4

  if (tooClose && ctx.mochi.present) {
    c.mood = 'hide'
  } else if (near && ctx.mochi.present && ctx.rng() < t.curiosity && c.timer <= 0) {
    c.mood = t.leads && ctx.rng() < 0.4 ? 'lead' : 'follow'
    c.timer = 2 + ctx.rng() * 3
    if (c.mood === 'lead' && !c.target) {
      c.target = [
        ctx.mochi.x + (ctx.rng() - 0.5) * 9,
        ctx.mochi.y + (ctx.rng() - 0.5) * 5,
        ctx.mochi.z + (ctx.rng() - 0.5) * 9,
      ]
    }
  } else if (c.timer <= 0) {
    c.mood = ctx.rng() < 0.15 ? 'eat' : 'wander'
    c.timer = 2 + ctx.rng() * 4
    if (c.mood === 'eat') c.target = null
  }

  let ax = 0
  let ay = 0
  let az = 0
  if (c.mood === 'follow' && ctx.mochi.present) {
    const dx = ctx.mochi.x - c.x
    const dy = ctx.mochi.y - c.y
    const dz = ctx.mochi.z - c.z
    const d = hypot3(dx, dy, dz)
    const gap = 2.2
    ax = (dx / d) * (d > gap ? 1 : -0.4)
    ay = (dy / d) * (d > gap ? 0.6 : -0.3)
    az = (dz / d) * (d > gap ? 1 : -0.4)
  } else if (c.mood === 'lead' && c.target) {
    const dx = c.target[0] - c.x
    const dy = c.target[1] - c.y
    const dz = c.target[2] - c.z
    const d = hypot3(dx, dy, dz)
    ax = dx / d
    ay = (dy / d) * 0.5
    az = dz / d
    if (d < 1.2) {
      c.mood = 'idle'
      c.target = null
      c.timer = 3
    }
  } else if (c.mood === 'hide' && ctx.mochi.present) {
    const dx = c.x - ctx.mochi.x
    const dy = c.y - ctx.mochi.y
    const dz = c.z - ctx.mochi.z
    const d = hypot3(dx, dy, dz)
    ax = dx / d
    ay = (dy / d) * 0.3
    az = dz / d
  } else if (c.mood === 'eat') {
    ay = -0.2
  } else {
    if (c.timer <= 0 || Math.hypot(c.vx, c.vy, c.vz) < 0.05) {
      const a = ctx.rng() * Math.PI * 2
      c.target = [c.x + Math.cos(a) * 4, c.y + (ctx.rng() - 0.5) * 2, c.z + Math.sin(a) * 4]
      c.timer = 2 + ctx.rng() * 3
    }
    if (c.target) {
      const dx = c.target[0] - c.x
      const dy = c.target[1] - c.y
      const dz = c.target[2] - c.z
      const d = hypot3(dx, dy, dz)
      ax = (dx / d) * 0.5
      ay = (dy / d) * 0.3
      az = (dz / d) * 0.5
    }
  }

  const sp = t.speed
  const k = Math.min(1, dt * 2)
  c.vx += (ax * sp - c.vx) * k
  c.vy += (ay * sp - c.vy) * (k * 0.75)
  c.vz += (az * sp - c.vz) * k
  c.x += c.vx * dt
  c.y += c.vy * dt
  c.z += c.vz * dt
  const hv = Math.hypot(c.vx, c.vz)
  if (hv > 0.05) c.heading = Math.atan2(c.vx, c.vz)
  return c
}
