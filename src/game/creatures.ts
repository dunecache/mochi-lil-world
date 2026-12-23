/**
 * Reusable creature behaviour: a small deterministic state machine shared by
 * every species. Rendering lives in `src/world/Creatures.tsx`; this module
 * knows nothing about Three.js, so behaviour is identical at any frame rate
 * and cheap to simulate at a fixed timestep for distant creatures.
 *
 * States: idle -> wander / eat / sleep, and react (startled by Mochi or a tap)
 * from anywhere. Wander targets stay inside the creature's home range.
 */

export type CreatureKind = 'rabbit' | 'bird' | 'duck' | 'frog'
export type CreatureState = 'idle' | 'wander' | 'eat' | 'sleep' | 'react'

export interface CreatureDef {
  id: string
  kind: CreatureKind
  /** Centre of the home range, world XZ. */
  home: readonly [number, number]
  /** Wander radius around home. */
  range: number
  /** Walking speed, units per second. */
  speed: number
}

export interface CreatureSim {
  id: string
  state: CreatureState
  x: number
  z: number
  heading: number
  targetX: number
  targetZ: number
  /** Seconds until the current timed state ends. */
  timer: number
  /** Free-running phase for animation (hop, bob, graze). */
  phase: number
}

export type RngFn = () => number

const turnToward = (from: number, to: number, maxStep: number) => {
  const d = Math.atan2(Math.sin(to - from), Math.cos(to - from))
  return from + Math.max(-maxStep, Math.min(maxStep, d))
}

export function createCreatureSim(def: CreatureDef, rng: RngFn): CreatureSim {
  const a = rng() * Math.PI * 2
  const r = Math.sqrt(rng()) * def.range * 0.6
  return {
    id: def.id,
    state: 'idle',
    x: def.home[0] + Math.cos(a) * r,
    z: def.home[1] + Math.sin(a) * r,
    heading: rng() * Math.PI * 2,
    targetX: def.home[0],
    targetZ: def.home[1],
    timer: rng() * 2,
    phase: rng() * 10,
  }
}

/** Startle: hop/flutter away, then settle. Called by taps and close approaches. */
export function reactCreature(sim: CreatureSim): void {
  sim.state = 'react'
  sim.timer = 0.9
}

export interface StepContext {
  playerX: number
  playerZ: number
}

/** Advance one creature by `dt` seconds (mutates `sim`). */
export function stepCreature(sim: CreatureSim, def: CreatureDef, dt: number, rng: RngFn, ctx: StepContext): void {
  sim.phase += dt
  const dxP = sim.x - ctx.playerX
  const dzP = sim.z - ctx.playerZ
  const playerDist = Math.hypot(dxP, dzP)

  // A very close approach startles ground creatures (birds just shuffle off).
  if (sim.state !== 'react' && sim.state !== 'sleep' && playerDist < 1.4 && def.kind !== 'bird') {
    reactCreature(sim)
  }

  switch (sim.state) {
    case 'sleep':
      sim.timer -= dt
      if (sim.timer <= 0) {
        sim.state = 'idle'
        sim.timer = 0.5 + rng() * 1.5
      }
      return
    case 'eat':
      sim.timer -= dt
      if (sim.timer <= 0) {
        sim.state = 'idle'
        sim.timer = 0.4 + rng() * 1.2
      }
      return
    case 'react': {
      sim.timer -= dt
      // Bound away from whatever startled it.
      const away = Math.atan2(dxP, dzP)
      sim.heading = turnToward(sim.heading, away, dt * 10)
      sim.x += Math.sin(sim.heading) * def.speed * 1.7 * dt
      sim.z += Math.cos(sim.heading) * def.speed * 1.7 * dt
      if (sim.timer <= 0) {
        sim.state = 'idle'
        sim.timer = 0.3 + rng()
      }
      return
    }
    case 'wander': {
      const dx = sim.targetX - sim.x
      const dz = sim.targetZ - sim.z
      const d = Math.hypot(dx, dz)
      if (d < 0.25) {
        sim.state = 'idle'
        sim.timer = 0.8 + rng() * 2.4
        return
      }
      sim.heading = turnToward(sim.heading, Math.atan2(dx, dz), dt * 6)
      sim.x += Math.sin(sim.heading) * def.speed * dt
      sim.z += Math.cos(sim.heading) * def.speed * dt
      return
    }
    case 'idle':
    default: {
      sim.timer -= dt
      if (sim.timer > 0) return
      const roll = rng()
      if (roll < 0.55) {
        const a = rng() * Math.PI * 2
        const r = Math.sqrt(rng()) * def.range
        sim.targetX = def.home[0] + Math.cos(a) * r
        sim.targetZ = def.home[1] + Math.sin(a) * r
        sim.state = 'wander'
      } else if (roll < 0.8 && def.kind !== 'bird') {
        sim.state = 'eat'
        sim.timer = 1.6 + rng() * 2.2
      } else if (roll < 0.9) {
        sim.state = 'sleep'
        sim.timer = 3 + rng() * 4
      } else {
        sim.timer = 0.6 + rng() * 1.6
      }
    }
  }
}

/** The island's creature roster: where each species lives. */
export const CREATURE_DEFS: CreatureDef[] = [
  { id: 'rabbit-garden-1', kind: 'rabbit', home: [2, 27], range: 4.5, speed: 1.1 },
  { id: 'rabbit-garden-2', kind: 'rabbit', home: [-3, 24], range: 4, speed: 1.0 },
  { id: 'rabbit-meadow-1', kind: 'rabbit', home: [-27, 6], range: 5, speed: 1.15 },
  { id: 'rabbit-meadow-2', kind: 'rabbit', home: [-24, 2], range: 4.5, speed: 1.05 },
  { id: 'rabbit-grove-1', kind: 'rabbit', home: [-23, -24], range: 3.5, speed: 1.1 },
  { id: 'rabbit-cottage-1', kind: 'rabbit', home: [3, 2], range: 4, speed: 1.0 },
  { id: 'bird-garden', kind: 'bird', home: [0, 29], range: 6, speed: 2.2 },
  { id: 'bird-meadow', kind: 'bird', home: [-28, 5], range: 7, speed: 2.4 },
  { id: 'bird-pond', kind: 'bird', home: [28, -9], range: 5, speed: 2.2 },
  { id: 'bird-beach', kind: 'bird', home: [30, 24], range: 6, speed: 2.4 },
  { id: 'bird-stars', kind: 'bird', home: [-37, -51], range: 4, speed: 2.0 },
  { id: 'duck-pond-1', kind: 'duck', home: [28.4, -9], range: 3.2, speed: 0.7 },
  { id: 'duck-pond-2', kind: 'duck', home: [27, -10.5], range: 3, speed: 0.65 },
  { id: 'duck-pond-3', kind: 'duck', home: [29.5, -7.5], range: 3, speed: 0.75 },
  { id: 'frog-pond-1', kind: 'frog', home: [22.5, -3.5], range: 2, speed: 0.55 },
  { id: 'frog-pond-2', kind: 'frog', home: [34.5, -5], range: 2, speed: 0.5 },
  { id: 'frog-pond-3', kind: 'frog', home: [28, -15.5], range: 2, speed: 0.6 },
  { id: 'rabbit-meadow-west-1', kind: 'rabbit', home: [-88, 12], range: 5, speed: 1.1 },
  { id: 'rabbit-meadow-west-2', kind: 'rabbit', home: [-84, 6], range: 4.5, speed: 1.05 },
  { id: 'bird-whispering', kind: 'bird', home: [-88, 10], range: 7, speed: 2.4 },
  { id: 'rabbit-forest-1', kind: 'rabbit', home: [-94, -44], range: 4, speed: 1.1 },
  { id: 'frog-forest-1', kind: 'frog', home: [-99, -39], range: 2.5, speed: 0.55 },
  { id: 'bird-forest', kind: 'bird', home: [-96, -44], range: 6, speed: 2.2 },
  { id: 'duck-creek-1', kind: 'duck', home: [92, -24], range: 3, speed: 0.7 },
  { id: 'duck-creek-2', kind: 'duck', home: [99, -22.5], range: 2.6, speed: 0.65 },
  { id: 'frog-creek-1', kind: 'frog', home: [89, -28.5], range: 2, speed: 0.55 },
  { id: 'duck-lagoon-1', kind: 'duck', home: [86.5, 61.5], range: 2.4, speed: 0.6 },
  { id: 'bird-hidden', kind: 'bird', home: [82, 58], range: 6, speed: 2.3 },
  { id: 'rabbit-hollow-1', kind: 'rabbit', home: [-72, -86], range: 4, speed: 1.05 },
  { id: 'bird-hollow', kind: 'bird', home: [-72, -88], range: 5, speed: 2.1 },
]
