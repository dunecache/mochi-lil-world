import { describe, expect, it } from 'vitest'
import {
  CREATURE_DEFS,
  createCreatureSim,
  isAquaticCreature,
  isFishCreature,
  reactCreature,
  stepCreature,
  type CreatureDef,
} from '../../src/game/creatures'
import { seeded } from '../../src/world/random'
import { waterAt } from '../../src/world/water'

const def: CreatureDef = { id: 'test', kind: 'rabbit', home: [0, 0], range: 5, speed: 1 }

describe('creature behaviour', () => {
  it('stays in the flow idle -> wander -> idle and inside its home range', () => {
    const rng = seeded(42)
    const sim = createCreatureSim(def, rng)
    const seen = new Set<string>()
    for (let t = 0; t < 120; t += 1 / 30) {
      stepCreature(sim, def, 1 / 30, rng, { playerX: 100, playerZ: 100 })
      seen.add(sim.state)
      expect(Math.hypot(sim.x - def.home[0], sim.z - def.home[1])).toBeLessThanOrEqual(def.range + 1.5)
    }
    expect(seen.has('wander')).toBe(true)
  })

  it('reacts to a close approach and bounds away, but birds do not', () => {
    const rng = seeded(7)
    const sim = createCreatureSim(def, rng)
    sim.x = 0
    sim.z = 0
    stepCreature(sim, def, 0.05, rng, { playerX: 0.5, playerZ: 0 })
    expect(sim.state).toBe('react')

    const bird: CreatureDef = { ...def, kind: 'bird' }
    const b = createCreatureSim(bird, rng)
    b.x = 0
    b.z = 0
    stepCreature(b, bird, 0.05, rng, { playerX: 0.5, playerZ: 0 })
    expect(b.state).not.toBe('react')
  })

  it('reactCreature forces the react state; every def has a unique id', () => {
    const sim = createCreatureSim(def, seeded(1))
    reactCreature(sim)
    expect(sim.state).toBe('react')
    const ids = CREATURE_DEFS.map((d) => d.id)
    expect(new Set(ids).size).toBe(ids.length)
    expect(ids.length).toBeGreaterThanOrEqual(10)
  })

  it('populates distinct aquatic species inside valid water volumes that stay bounded and scatter gently', () => {
    const aquatic = CREATURE_DEFS.filter((d) => isAquaticCreature(d.kind))
    const kinds = new Set(aquatic.map((d) => d.kind))
    expect(kinds).toEqual(
      new Set([
        'koi',
        'lagoon-fish',
        'creek-minnow',
        'deepwater-fish',
        'sea-turtle',
        'reef-fish',
        'seahorse',
        'manta-ray',
        'glow-jelly',
        'lantern-fish',
        'dolphin',
        'starlight-whale',
        'octopus',
      ]),
    )

    const rng = seeded(99)
    for (const d of aquatic) {
      expect(waterAt(d.home[0], d.home[1]).inVolume, `${d.id} home in water`).toBe(true)
      const sim = createCreatureSim(d, rng)
      for (let i = 0; i < 180; i++) {
        stepCreature(sim, d, 1 / 30, rng, { playerX: d.home[0] + 0.4, playerZ: d.home[1] })
        expect(Number.isFinite(sim.x) && Number.isFinite(sim.z)).toBe(true)
        expect(Math.hypot(sim.x - d.home[0], sim.z - d.home[1])).toBeLessThanOrEqual(d.range * 1.15)
      }
    }

    // Fish scatter gently when Mochi swims close, while the calm sea turtle does not panic.
    const koiDef = CREATURE_DEFS.find((d) => isFishCreature(d.kind))!
    const koi = createCreatureSim(koiDef, seeded(5))
    koi.x = koiDef.home[0]
    koi.z = koiDef.home[1]
    stepCreature(koi, koiDef, 0.05, seeded(5), { playerX: koi.x + 1.0, playerZ: koi.z })
    expect(koi.state).toBe('react')

    const turtleDef = CREATURE_DEFS.find((d) => d.kind === 'sea-turtle')!
    const turtle = createCreatureSim(turtleDef, seeded(6))
    turtle.x = turtleDef.home[0]
    turtle.z = turtleDef.home[1]
    stepCreature(turtle, turtleDef, 0.05, seeded(6), { playerX: turtle.x + 1.0, playerZ: turtle.z })
    expect(turtle.state).not.toBe('react')
  })
})
