import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../src/store'
import { live } from '../../src/world/useIslandStore'
import { clearKissCue, kissLive } from '../../src/world/kissLive'
import { triggerKiss } from '../../src/world/kissAction'

beforeEach(() => {
  useGameStore.getState().reset()
  clearKissCue()
  live.x = 0
  live.y = 0
  live.z = 0
  live.heading = 0
  live.hx = 0.8
  live.hy = 0.1
  live.hz = 0.2
  live.hHeading = 0
})

afterEach(() => clearKissCue())

describe('triggerKiss', () => {
  it('starts one near cue, updates the store, then ignores cooldown presses', () => {
    const first = triggerKiss()
    expect(first).toEqual({ started: true, revived: false, cooled: false })
    expect(useGameStore.getState().smooches).toBe(1)
    expect(useGameStore.getState().met).toBe(true)
    expect(kissLive.cue?.mode).toBe('near')
    expect(kissLive.cue?.spot).not.toBeNull()
    expect(kissLive.cue?.to).toBeNull()
    const id = kissLive.cue?.id

    const second = triggerKiss()
    expect(second).toEqual({ started: false, revived: false, cooled: true })
    expect(kissLive.cue?.id).toBe(id)
    expect(useGameStore.getState().smooches).toBe(1)
  })

  it('classifies carried and far kisses from live state', () => {
    useGameStore.setState({ carry: true })
    live.hx = 20
    expect(triggerKiss()).toMatchObject({ started: true })
    expect(kissLive.cue?.mode).toBe('carry')

    clearKissCue()
    useGameStore.setState({ carry: false, kissedAt: 0, softness: 10, smooches: 0 })
    live.hx = 20
    live.hy = 0.2
    live.hz = 0
    const far = triggerKiss()
    expect(far).toEqual({ started: true, revived: true, cooled: false })
    expect(kissLive.cue?.mode).toBe('far')
    expect(kissLive.cue?.spot).toBeNull()
    expect(kissLive.cue?.to).not.toBeNull()
    const target = kissLive.cue?.to
    live.hx += 5
    expect(kissLive.cue?.to).toEqual(target)
  })
})
