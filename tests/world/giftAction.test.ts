import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../src/store'
import { clearGiftCue, giftLive } from '../../src/world/giftLive'
import { giveFlowerToHer } from '../../src/world/giftAction'
import { clearKissCue } from '../../src/world/kissLive'

beforeEach(() => {
  useGameStore.getState().reset()
  clearGiftCue()
  clearKissCue()
})

afterEach(() => {
  clearGiftCue()
  clearKissCue()
})

describe('giveFlowerToHer', () => {
  it('refuses when the bag has no flowers', () => {
    expect(giveFlowerToHer()).toBe(false)
    expect(giftLive.cue).toBeNull()
  })

  it('consumes one flower, adds softness, and starts one gift cue', () => {
    useGameStore.setState({ flowers: 2, softness: 60, met: false })
    expect(giveFlowerToHer()).toBe(true)
    expect(useGameStore.getState().flowers).toBe(1)
    expect(useGameStore.getState().flowersGiven).toBe(1)
    expect(useGameStore.getState().softness).toBe(75)
    expect(useGameStore.getState().met).toBe(true)
    expect(giftLive.cue).not.toBeNull()
    const id = giftLive.cue?.id

    expect(giveFlowerToHer()).toBe(false)
    expect(giftLive.cue?.id).toBe(id)
    expect(useGameStore.getState().flowers).toBe(1)
  })
})
