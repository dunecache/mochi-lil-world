import { describe, expect, it } from 'vitest'
import {
  GIFT_CALM_CONTACT_MS,
  GIFT_CALM_DURATION_MS,
  GIFT_CONTACT_MS,
  GIFT_DURATION_MS,
  giftTimeline,
} from '../../src/game/gift'

describe('giftTimeline', () => {
  it('starts settled, clamps elapsed, and ends done', () => {
    const start = giftTimeline(0)
    expect(start).toMatchObject({
      done: false,
      contact: false,
      offer: 0,
      lean: 0,
      happy: 0,
      blush: 0,
      eyesClosed: 0,
      hop: 0,
      twirl: 0,
    })
    expect(giftTimeline(-50).done).toBe(false)
    expect(giftTimeline(GIFT_DURATION_MS)).toMatchObject({ done: true, contact: true })
    expect(giftTimeline(GIFT_DURATION_MS + 500).done).toBe(true)
  })

  it('offers the flower, then Mochiko accepts it at contact and twirls', () => {
    expect(giftTimeline(GIFT_CONTACT_MS - 1).contact).toBe(false)
    const offering = giftTimeline(200)
    expect(offering.offer).toBeGreaterThan(0.5)
    expect(offering.lean).toBeGreaterThan(0.2)
    const at = giftTimeline(GIFT_CONTACT_MS)
    expect(at.contact).toBe(true)
    expect(at.blush).toBeGreaterThan(0.5)
    const joy = giftTimeline(GIFT_CONTACT_MS + 140)
    expect(joy.happy).toBeGreaterThan(0.9)
    expect(joy.eyesClosed).toBeGreaterThan(0.9)
    expect(giftTimeline(GIFT_CONTACT_MS + 240).twirl).toBeGreaterThan(0.05)
  })

  it('keeps calm gifts short and motionless except the face beat', () => {
    expect(giftTimeline(GIFT_CALM_DURATION_MS, { calm: true }).done).toBe(true)
    expect(giftTimeline(GIFT_CALM_CONTACT_MS - 1, { calm: true }).contact).toBe(false)
    const at = giftTimeline(GIFT_CALM_CONTACT_MS, { calm: true })
    expect(at.contact).toBe(true)
    expect(at.blush).toBeGreaterThan(0.4)
    const joy = giftTimeline(GIFT_CALM_CONTACT_MS + 140, { calm: true })
    expect(joy.happy).toBeGreaterThan(0.9)
    expect(joy.hop).toBe(0)
    expect(joy.lean).toBe(0)
    expect(joy.twirl).toBe(0)
  })
})
