import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { useGameStore } from '../../src/store'
import { FLOWER_GIFT_RADIUS, FLOWER_SPOTS, canGiveFlowerHere } from '../../src/world/flowers'
import { clearGiftCue, giftLive } from '../../src/world/giftLive'
import { giveFlowerToHer } from '../../src/world/giftAction'
import { clearKissCue } from '../../src/world/kissLive'
import { live } from '../../src/world/useIslandStore'

const spot = FLOWER_SPOTS[0]

function standNearFlowers() {
  live.x = spot.x
  live.z = spot.z
  live.hx = spot.x + 0.6
  live.hz = spot.z + 0.4
}

beforeEach(() => {
  useGameStore.getState().reset()
  clearGiftCue()
  clearKissCue()
  standNearFlowers()
})

afterEach(() => {
  clearGiftCue()
  clearKissCue()
})

describe('canGiveFlowerHere', () => {
  it('requires Mochi to be near a wildflower clump', () => {
    expect(canGiveFlowerHere(spot.x, spot.z)).toBe(true)
    expect(canGiveFlowerHere(spot.x + FLOWER_GIFT_RADIUS + 1, spot.z)).toBe(false)
    expect(canGiveFlowerHere(FLOWER_SPOTS[10].x, FLOWER_SPOTS[10].z)).toBe(true)
  })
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
