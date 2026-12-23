import { describe, expect, it } from 'vitest'
import {
  CREATURE_DEFS,
  createCreatureSim,
  reactCreature,
  stepCreature,
  type CreatureDef,
} from '../../src/game/creatures'
import { seeded } from '../../src/world/random'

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
})
