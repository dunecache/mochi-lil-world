/**
 * Reusable creature behaviour: a small deterministic state machine shared by
 * every species. Rendering lives in `src/world/Creatures.tsx`; this module
 * knows nothing about Three.js, so behaviour is identical at any frame rate
 * and cheap to simulate at a fixed timestep for distant creatures.
 *
 * States: idle -> wander / eat / sleep, and react (startled by Mochi or a tap)
 * from anywhere. Wander targets stay inside the creature's home range.
 */

export type CreatureKind =
  | 'rabbit'
  | 'bird'
  | 'duck'
  | 'frog'
  | 'koi'
  | 'lagoon-fish'
  | 'creek-minnow'
  | 'deepwater-fish'
  | 'sea-turtle'
export type CreatureState = 'idle' | 'wander' | 'eat' | 'sleep' | 'react'

export const isFishCreature = (kind: CreatureKind) =>
  kind === 'koi' || kind === 'lagoon-fish' || kind === 'creek-minnow' || kind === 'deepwater-fish'

export const isAquaticCreature = (kind: CreatureKind) =>
  isFishCreature(kind) || kind === 'sea-turtle'

export interface CreatureDef {
  id: string
  kind: CreatureKind
  /** Centre of the home range, world XZ. */
  home: readonly [number, number]
  /** Wander radius around home. */
  range: number
  /** Walking or swimming speed, units per second. */
  speed: number
  /** Preferred depth below the water surface for underwater species (metres). */
  depth?: number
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

  // Close approach startles ground creatures and gently scatters fish schools.
  // Birds and the serene sea turtle never panic.
  const scatterRadius = isFishCreature(def.kind) ? 2.3 : 1.4
  if (
    sim.state !== 'react' &&
    sim.state !== 'sleep' &&
    playerDist < scatterRadius &&
    def.kind !== 'bird' &&
    def.kind !== 'sea-turtle'
  ) {
    reactCreature(sim)
    if (isFishCreature(def.kind)) sim.timer = 0.65
  }

  // Aquatic creatures stay smoothly within their water volume home circle.
  const clampAquaticRange = () => {
    if (!isAquaticCreature(def.kind)) return
    const hx = sim.x - def.home[0]
    const hz = sim.z - def.home[1]
    const hd = Math.hypot(hx, hz)
    const maxR = def.range * 1.08
    if (hd > maxR && hd > 1e-4) {
      sim.x = def.home[0] + (hx / hd) * maxR
      sim.z = def.home[1] + (hz / hd) * maxR
      sim.heading = turnToward(sim.heading, Math.atan2(-hx, -hz), dt * 6)
    }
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
      // Bound or dart away from whatever startled it.
      const away = Math.atan2(dxP, dzP)
      sim.heading = turnToward(sim.heading, away, dt * 10)
      const burst = isFishCreature(def.kind) ? 1.55 : 1.7
      sim.x += Math.sin(sim.heading) * def.speed * burst * dt
      sim.z += Math.cos(sim.heading) * def.speed * burst * dt
      clampAquaticRange()
      if (sim.timer <= 0) {
        sim.state = isAquaticCreature(def.kind) ? 'wander' : 'idle'
        sim.timer = 0.3 + rng()
      }
      return
    }
    case 'wander': {
      const dx = sim.targetX - sim.x
      const dz = sim.targetZ - sim.z
      const d = Math.hypot(dx, dz)
      if (d < 0.35) {
        if (isAquaticCreature(def.kind)) {
          const a = rng() * Math.PI * 2
          const r = Math.sqrt(rng()) * def.range * 0.92
          sim.targetX = def.home[0] + Math.cos(a) * r
          sim.targetZ = def.home[1] + Math.sin(a) * r
        } else {
          sim.state = 'idle'
          sim.timer = 0.8 + rng() * 2.4
        }
        return
      }
      const turnRate = def.kind === 'sea-turtle' ? 2.4 : isFishCreature(def.kind) ? 5.2 : 6
      sim.heading = turnToward(sim.heading, Math.atan2(dx, dz), dt * turnRate)
      sim.x += Math.sin(sim.heading) * def.speed * dt
      sim.z += Math.cos(sim.heading) * def.speed * dt
      clampAquaticRange()
      return
    }
    case 'idle':
    default: {
      sim.timer -= dt
      if (sim.timer > 0) return
      const roll = rng()
      if (isAquaticCreature(def.kind) || roll < 0.55) {
        const a = rng() * Math.PI * 2
        const r = Math.sqrt(rng()) * def.range * (isAquaticCreature(def.kind) ? 0.92 : 1)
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
  // --- Aquatic ecosystem (Phase 5c) ------------------------------------------------
  // Pond Koi school & frog-hole resident
  { id: 'koi-pond-1', kind: 'koi', home: [28.4, -9.0], range: 4.0, speed: 1.05, depth: 0.52 },
  { id: 'koi-pond-2', kind: 'koi', home: [27.2, -10.2], range: 3.6, speed: 0.95, depth: 0.64 },
  { id: 'koi-pond-3', kind: 'koi', home: [30.2, -8.2], range: 3.5, speed: 1.0, depth: 0.48 },
  { id: 'koi-pond-4', kind: 'koi', home: [26.8, -7.8], range: 3.2, speed: 0.92, depth: 0.58 },
  { id: 'koi-pond-5', kind: 'koi', home: [31.0, -10.8], range: 3.0, speed: 1.08, depth: 0.55 },
  { id: 'koi-pond-6', kind: 'koi', home: [28.8, -11.4], range: 3.2, speed: 0.98, depth: 0.62 },
  { id: 'frog-nook-1', kind: 'frog', home: [33.2, -12.6], range: 1.6, speed: 0.55 },
  // Lagoon fish school & gentle sea turtle
  { id: 'lagoon-fish-1', kind: 'lagoon-fish', home: [34.5, 48.5], range: 6.5, speed: 1.35, depth: 1.15 },
  { id: 'lagoon-fish-2', kind: 'lagoon-fish', home: [32.5, 46.8], range: 6.0, speed: 1.28, depth: 0.95 },
  { id: 'lagoon-fish-3', kind: 'lagoon-fish', home: [36.2, 49.5], range: 5.5, speed: 1.4, depth: 1.35 },
  { id: 'lagoon-fish-4', kind: 'lagoon-fish', home: [29.2, 44.5], range: 4.8, speed: 1.22, depth: 0.85 },
  { id: 'lagoon-fish-5', kind: 'lagoon-fish', home: [35.0, 44.8], range: 5.2, speed: 1.3, depth: 1.05 },
  { id: 'lagoon-fish-6', kind: 'lagoon-fish', home: [31.0, 50.2], range: 5.5, speed: 1.26, depth: 1.25 },
  { id: 'lagoon-fish-7', kind: 'lagoon-fish', home: [38.0, 46.5], range: 5.0, speed: 1.32, depth: 1.0 },
  { id: 'lagoon-fish-8', kind: 'lagoon-fish', home: [27.8, 44.2], range: 4.2, speed: 1.18, depth: 0.82 },
  { id: 'sea-turtle-lagoon', kind: 'sea-turtle', home: [34.5, 48.5], range: 6.2, speed: 0.72, depth: 1.25 },
  // Crystal Creek minnows
  { id: 'creek-minnow-1', kind: 'creek-minnow', home: [94.0, -25.5], range: 1.8, speed: 1.25, depth: 0.45 },
  { id: 'creek-minnow-2', kind: 'creek-minnow', home: [91.5, -24.2], range: 1.7, speed: 1.2, depth: 0.42 },
  { id: 'creek-minnow-3', kind: 'creek-minnow', home: [96.5, -24.8], range: 1.7, speed: 1.3, depth: 0.46 },
  { id: 'creek-minnow-4', kind: 'creek-minnow', home: [99.0, -23.0], range: 1.6, speed: 1.22, depth: 0.44 },
  { id: 'creek-minnow-5', kind: 'creek-minnow', home: [88.5, -23.5], range: 1.6, speed: 1.18, depth: 0.42 },
  { id: 'creek-minnow-6', kind: 'creek-minnow', home: [93.2, -25.2], range: 1.8, speed: 1.28, depth: 0.48 },
  // Hidden Blue deepwater fish
  { id: 'deepwater-fish-1', kind: 'deepwater-fish', home: [76.8, 54.4], range: 2.6, speed: 1.12, depth: 0.68 },
  { id: 'deepwater-fish-2', kind: 'deepwater-fish', home: [86.5, 61.5], range: 2.6, speed: 1.08, depth: 0.72 },
  { id: 'deepwater-fish-3', kind: 'deepwater-fish', home: [78.0, 62.5], range: 2.4, speed: 1.05, depth: 0.66 },
  { id: 'deepwater-fish-4', kind: 'deepwater-fish', home: [86.8, 53.6], range: 2.5, speed: 1.14, depth: 0.7 },
  { id: 'deepwater-fish-5', kind: 'deepwater-fish', home: [75.8, 58.2], range: 2.4, speed: 1.1, depth: 0.65 },
  { id: 'deepwater-fish-6', kind: 'deepwater-fish', home: [82.0, 64.5], range: 2.4, speed: 1.06, depth: 0.68 },
]
