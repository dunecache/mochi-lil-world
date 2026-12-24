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
  | 'reef-fish'
  | 'seahorse'
  | 'manta-ray'
  | 'glow-jelly'
  | 'lantern-fish'
  | 'dolphin'
  | 'starlight-whale'
  | 'octopus'
export type CreatureState = 'idle' | 'wander' | 'eat' | 'sleep' | 'react'

export const isFishCreature = (kind: CreatureKind) =>
  kind === 'koi' ||
  kind === 'lagoon-fish' ||
  kind === 'creek-minnow' ||
  kind === 'deepwater-fish' ||
  kind === 'reef-fish' ||
  kind === 'lantern-fish'

export const isAquaticCreature = (kind: CreatureKind) =>
  isFishCreature(kind) ||
  kind === 'sea-turtle' ||
  kind === 'seahorse' ||
  kind === 'manta-ray' ||
  kind === 'glow-jelly' ||
  kind === 'dolphin' ||
  kind === 'starlight-whale' ||
  kind === 'octopus'

export const isCalmCreature = (kind: CreatureKind) =>
  kind === 'bird' ||
  kind === 'sea-turtle' ||
  kind === 'manta-ray' ||
  kind === 'glow-jelly' ||
  kind === 'seahorse' ||
  kind === 'dolphin' ||
  kind === 'starlight-whale' ||
  kind === 'octopus'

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

  // Close approach startles ground creatures and gently scatters schooling fish.
  // Birds, sea turtles, manta rays, seahorses, and jellyfish stay serene.
  const scatterRadius = isFishCreature(def.kind) ? 2.3 : 1.4
  if (
    sim.state !== 'react' &&
    sim.state !== 'sleep' &&
    playerDist < scatterRadius &&
    !isCalmCreature(def.kind)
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
      const turnRate =
        def.kind === 'starlight-whale'
          ? 0.9
          : def.kind === 'sea-turtle' || def.kind === 'manta-ray'
            ? 2.2
            : def.kind === 'dolphin'
              ? 3.8
              : def.kind === 'glow-jelly' || def.kind === 'seahorse' || def.kind === 'octopus'
                ? 2.8
                : isFishCreature(def.kind)
                  ? 5.2
                  : 6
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
  // Near-shore Beach / Sea Edge welcoming fish school & curious sea turtle
  { id: 'sea-edge-fish-1', kind: 'lagoon-fish', home: [46.5, 25.5], range: 4.5, speed: 1.25, depth: 0.72 },
  { id: 'sea-edge-fish-2', kind: 'lagoon-fish', home: [43.5, 31.5], range: 4.8, speed: 1.22, depth: 0.78 },
  { id: 'sea-edge-fish-3', kind: 'lagoon-fish', home: [40.0, 36.5], range: 4.8, speed: 1.28, depth: 0.85 },
  { id: 'sea-edge-fish-4', kind: 'lagoon-fish', home: [48.2, 29.8], range: 4.5, speed: 1.3, depth: 0.9 },
  { id: 'sea-turtle-lagoon', kind: 'sea-turtle', home: [34.5, 48.5], range: 6.2, speed: 0.72, depth: 1.25 },
  { id: 'sea-turtle-shore', kind: 'sea-turtle', home: [41.5, 36.0], range: 5.2, speed: 0.68, depth: 0.95 },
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
  // --- Ocean biome aquatic ecosystems (Phase 5e) -----------------------------------
  // Sunlit Coral Reef: bright schooling reef fish
  { id: 'reef-fish-1', kind: 'reef-fish', home: [26, 84], range: 9, speed: 1.45, depth: 4.0 },
  { id: 'reef-fish-2', kind: 'reef-fish', home: [22, 81], range: 8, speed: 1.4, depth: 3.5 },
  { id: 'reef-fish-3', kind: 'reef-fish', home: [31, 86], range: 8.5, speed: 1.5, depth: 4.6 },
  { id: 'reef-fish-4', kind: 'reef-fish', home: [16, 78], range: 7.5, speed: 1.38, depth: 3.8 },
  { id: 'reef-fish-5', kind: 'reef-fish', home: [29, 77], range: 8, speed: 1.42, depth: 3.4 },
  { id: 'reef-fish-6', kind: 'reef-fish', home: [24, 91], range: 8, speed: 1.48, depth: 5.2 },
  { id: 'reef-fish-7', kind: 'reef-fish', home: [18, 86], range: 7.5, speed: 1.36, depth: 4.4 },
  { id: 'reef-fish-8', kind: 'reef-fish', home: [34, 82], range: 7.5, speed: 1.44, depth: 4.2 },
  // Whispering Kelp Forest: upright emerald-gold kelp seahorses
  { id: 'seahorse-1', kind: 'seahorse', home: [-24, 114], range: 7, speed: 0.52, depth: 7.5 },
  { id: 'seahorse-2', kind: 'seahorse', home: [-32, 104], range: 6.5, speed: 0.48, depth: 6.8 },
  { id: 'seahorse-3', kind: 'seahorse', home: [-18, 108], range: 6.5, speed: 0.5, depth: 7.2 },
  { id: 'seahorse-4', kind: 'seahorse', home: [-28, 122], range: 7, speed: 0.54, depth: 8.5 },
  { id: 'seahorse-5', kind: 'seahorse', home: [-15, 118], range: 6, speed: 0.46, depth: 8.0 },
  { id: 'seahorse-6', kind: 'seahorse', home: [-35, 114], range: 6.5, speed: 0.5, depth: 7.6 },
  // Kelp Forest & Blue Canyon: serene broad-winged manta rays
  { id: 'manta-kelp', kind: 'manta-ray', home: [-22, 112], range: 13, speed: 1.05, depth: 6.2 },
  { id: 'manta-canyon-1', kind: 'manta-ray', home: [48, 134], range: 14, speed: 1.15, depth: 9.2 },
  { id: 'manta-canyon-2', kind: 'manta-ray', home: [45, 148], range: 13, speed: 1.08, depth: 11.8 },
  // Luminous Caverns: pulsing bioluminescent jellyfish
  { id: 'glow-jelly-1', kind: 'glow-jelly', home: [-18, 166], range: 8, speed: 0.42, depth: 15.5 },
  { id: 'glow-jelly-2', kind: 'glow-jelly', home: [-14, 162], range: 7.5, speed: 0.38, depth: 14.8 },
  { id: 'glow-jelly-3', kind: 'glow-jelly', home: [-22, 170], range: 8, speed: 0.44, depth: 16.5 },
  { id: 'glow-jelly-4', kind: 'glow-jelly', home: [-10, 160], range: 7, speed: 0.4, depth: 14.2 },
  { id: 'glow-jelly-5', kind: 'glow-jelly', home: [-24, 161], range: 7.5, speed: 0.39, depth: 15.8 },
  { id: 'glow-jelly-6', kind: 'glow-jelly', home: [-16, 174], range: 7.5, speed: 0.41, depth: 17.0 },
  { id: 'glow-jelly-7', kind: 'glow-jelly', home: [14, 196], range: 7, speed: 0.38, depth: 20.5 },
  // Blue Canyon Rift & Forgotten Depths: warm-lit deep lantern fish
  { id: 'lantern-fish-1', kind: 'lantern-fish', home: [49, 146], range: 8.5, speed: 1.05, depth: 18.5 },
  { id: 'lantern-fish-2', kind: 'lantern-fish', home: [46, 140], range: 8, speed: 1.0, depth: 16.8 },
  { id: 'lantern-fish-3', kind: 'lantern-fish', home: [26, 204], range: 11, speed: 0.98, depth: 24.5 },
  { id: 'lantern-fish-4', kind: 'lantern-fish', home: [20, 198], range: 10, speed: 1.02, depth: 23.2 },
  { id: 'lantern-fish-5', kind: 'lantern-fish', home: [32, 200], range: 10, speed: 0.96, depth: 24.0 },
  { id: 'lantern-fish-6', kind: 'lantern-fish', home: [24, 212], range: 9.5, speed: 1.04, depth: 25.5 },
  { id: 'lantern-fish-7', kind: 'lantern-fish', home: [12, 198], range: 8.5, speed: 0.95, depth: 22.8 },
  { id: 'lantern-fish-8', kind: 'lantern-fish', home: [34, 210], range: 9, speed: 1.0, depth: 25.0 },
  // --- Lush additional schools & charismatic wholesome sea friends -----------------
  // Extra coastal & Sunlit Reef vibrant fish schools
  { id: 'sea-edge-fish-5', kind: 'reef-fish', home: [45.0, 28.0], range: 5.0, speed: 1.35, depth: 0.85 },
  { id: 'sea-edge-fish-6', kind: 'reef-fish', home: [41.0, 34.0], range: 5.0, speed: 1.32, depth: 0.95 },
  { id: 'reef-fish-9', kind: 'reef-fish', home: [36, 60], range: 8, speed: 1.45, depth: 2.6 },
  { id: 'reef-fish-10', kind: 'reef-fish', home: [30, 68], range: 8, speed: 1.42, depth: 3.1 },
  { id: 'reef-fish-11', kind: 'reef-fish', home: [19, 74], range: 7.5, speed: 1.46, depth: 3.4 },
  { id: 'reef-fish-12', kind: 'reef-fish', home: [33, 76], range: 8, speed: 1.4, depth: 3.7 },
  { id: 'reef-fish-13', kind: 'reef-fish', home: [26, 86], range: 9, speed: 1.5, depth: 4.5 },
  { id: 'reef-fish-14', kind: 'reef-fish', home: [14, 82], range: 8, speed: 1.44, depth: 4.1 },
  // Extra Kelp seahorses & manta rays
  { id: 'seahorse-7', kind: 'seahorse', home: [-20, 106], range: 6.5, speed: 0.5, depth: 6.2 },
  { id: 'seahorse-8', kind: 'seahorse', home: [-26, 118], range: 7, speed: 0.48, depth: 7.4 },
  { id: 'manta-reef', kind: 'manta-ray', home: [24, 92], range: 12, speed: 1.05, depth: 4.8 },
  { id: 'manta-canyon-3', kind: 'manta-ray', home: [38, 128], range: 13, speed: 1.12, depth: 8.5 },
  // Extra bioluminescent jellies & lantern fireflies
  { id: 'glow-jelly-8', kind: 'glow-jelly', home: [-12, 152], range: 7.5, speed: 0.4, depth: 12.0 },
  { id: 'glow-jelly-9', kind: 'glow-jelly', home: [-20, 164], range: 7.5, speed: 0.42, depth: 14.5 },
  { id: 'glow-jelly-10', kind: 'glow-jelly', home: [22, 198], range: 8, speed: 0.39, depth: 20.0 },
  { id: 'glow-jelly-11', kind: 'glow-jelly', home: [30, 206], range: 8, speed: 0.41, depth: 21.5 },
  { id: 'lantern-fish-9', kind: 'lantern-fish', home: [44, 136], range: 8, speed: 1.02, depth: 15.5 },
  { id: 'lantern-fish-10', kind: 'lantern-fish', home: [24, 202], range: 10, speed: 0.99, depth: 23.8 },
  // Playful Baby Dolphins arcing joyfully from the Lagoon into Sunlit Reef & Blue Canyon
  { id: 'dolphin-lagoon-1', kind: 'dolphin', home: [36, 54], range: 8.5, speed: 2.15, depth: 1.35 },
  { id: 'dolphin-reef-1', kind: 'dolphin', home: [28, 76], range: 11.0, speed: 2.25, depth: 2.6 },
  { id: 'dolphin-reef-2', kind: 'dolphin', home: [22, 86], range: 10.5, speed: 2.2, depth: 3.1 },
  { id: 'dolphin-kelp-1', kind: 'dolphin', home: [-12, 102], range: 11.5, speed: 2.1, depth: 4.5 },
  { id: 'dolphin-canyon-1', kind: 'dolphin', home: [42, 130], range: 12.5, speed: 2.3, depth: 6.8 },
  // Cozy Coral Octopuses bobbing gently near pearl beds & reefs
  { id: 'octopus-lagoon', kind: 'octopus', home: [29.5, 46.0], range: 3.2, speed: 0.58, depth: 1.6 },
  { id: 'octopus-reef-1', kind: 'octopus', home: [26.0, 82.0], range: 4.5, speed: 0.62, depth: 4.2 },
  { id: 'octopus-reef-2', kind: 'octopus', home: [15.0, 77.5], range: 4.2, speed: 0.6, depth: 3.8 },
  { id: 'octopus-kelp', kind: 'octopus', home: [-24.0, 113.0], range: 4.8, speed: 0.56, depth: 8.2 },
  { id: 'octopus-caverns', kind: 'octopus', home: [-17.0, 166.0], range: 5.0, speed: 0.55, depth: 16.5 },
  { id: 'octopus-depths', kind: 'octopus', home: [24.0, 203.0], range: 5.5, speed: 0.54, depth: 24.5 },
  // Gentle Giant Starlight Whales gliding serenely overhead in the deeper ocean biomes
  { id: 'starlight-whale-canyon', kind: 'starlight-whale', home: [44, 136], range: 16, speed: 0.92, depth: 7.5 },
  { id: 'starlight-whale-caverns', kind: 'starlight-whale', home: [-14, 152], range: 15, speed: 0.85, depth: 9.8 },
  { id: 'starlight-whale-depths', kind: 'starlight-whale', home: [26, 202], range: 18, speed: 0.88, depth: 15.5 },
]
