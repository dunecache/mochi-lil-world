import { describe, expect, it } from 'vitest'
import {
  createCreature,
  stepCreature,
  CREATURE_TRAITS,
  type CreatureContext,
} from '../../../src/world/beyond/creatures'

const ctx = (over: Partial<CreatureContext> = {}): CreatureContext => ({
  mochi: { x: 0, y: 0, z: 0, distance: 100, present: false },
  time01: 0.3,
  weather: 'clear',
  dt: 1 / 60,
  rng: () => 0.5,
  ...over,
})

describe('beyond creatures', () => {
  it('creates with a sensible default state', () => {
    const c = createCreature('bubblefish', 1, -3, 2)
    expect(c.kind).toBe('bubblefish')
    expect(c.mood).toBe('idle')
    expect(c.x).toBe(1)
  })

  it('follows Mochi when he is near and present', () => {
    const c = createCreature('bubblefish', 0, 0, 5)
    c.mood = 'follow'
    c.timer = 999 // hold the follow behaviour for the whole window
    for (let i = 0; i < 240; i++) stepCreature(c, ctx({ mochi: { x: 0, y: 0, z: 0, distance: 5, present: true } }))
    expect(Math.hypot(c.x, c.z)).toBeLessThan(5)
  })

  it('hides when crowded', () => {
    const c = createCreature('bubblefish', 0, 0, 4)
    stepCreature(c, ctx({ mochi: { x: 0, y: 0, z: 0, distance: 0.5, present: true } }))
    expect(c.mood).toBe('hide')
  })

  it('sleeps when its active phase has passed', () => {
    const c = createCreature('glowbell', 0, 0, 4) // glowbell active only evening/night
    stepCreature(c, ctx({ time01: 0.3 })) // morning
    expect(c.mood).toBe('sleep')
  })

  it('every kind has complete traits', () => {
    for (const k of Object.keys(CREATURE_TRAITS) as (keyof typeof CREATURE_TRAITS)[]) {
      const t = CREATURE_TRAITS[k]
      expect(t.speed).toBeGreaterThan(0)
      expect(t.followRadius).toBeGreaterThan(0)
      expect(t.active.length).toBeGreaterThan(0)
    }
  })
})
