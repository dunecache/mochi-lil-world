import { describe, expect, it } from 'vitest'
import {
  KISS_CALM_CONTACT_MS,
  KISS_CALM_DURATION_MS,
  KISS_CONTACT_MS,
  KISS_DURATION_MS,
  KISS_FAR_ARRIVAL_MS,
  KISS_FAR_LAUNCH_MS,
  KISS_REACH,
  classifyKiss,
  kissTimeline,
} from '../../src/game/kiss'

describe('classifyKiss', () => {
  it('prefers carry, then near within reach, then far', () => {
    expect(classifyKiss(true, 50)).toBe('carry')
    expect(classifyKiss(false, 0.5)).toBe('near')
    expect(classifyKiss(false, KISS_REACH)).toBe('near')
    expect(classifyKiss(false, KISS_REACH + 0.01)).toBe('far')
  })
})

describe('kissTimeline', () => {
  it('starts settled, clamps elapsed, and ends done', () => {
    const start = kissTimeline('near', 0)
    expect(start).toMatchObject({
      done: false,
      contact: false,
      faceTurn: 0,
      lean: 0,
      hop: 0,
      eyesClosed: 0,
      blush: 0,
      twirl: 0,
      ring: 0,
    })
    expect(kissTimeline('near', -50).done).toBe(false)
    expect(kissTimeline('near', KISS_DURATION_MS)).toMatchObject({ done: true, contact: true })
    expect(kissTimeline('near', KISS_DURATION_MS + 500).done).toBe(true)
  })

  it('holds the near contact beat at 550ms and twirls after', () => {
    expect(kissTimeline('near', KISS_CONTACT_MS - 1).contact).toBe(false)
    const at = kissTimeline('near', KISS_CONTACT_MS)
    expect(at.contact).toBe(true)
    expect(at.eyesClosed).toBeGreaterThan(0.6)
    expect(at.blush).toBeGreaterThan(0.6)
    expect(at.squash).toBeGreaterThan(0.5)
    expect(at.lean).toBeGreaterThan(0.5)
    expect(kissTimeline('near', KISS_CONTACT_MS + 220).twirl).toBeGreaterThan(0.05)
  })

  it('only shows the revival ring for revived kisses after contact', () => {
    expect(kissTimeline('near', KISS_CONTACT_MS + 150, { revived: false }).ring).toBe(0)
    expect(kissTimeline('near', KISS_CONTACT_MS + 150, { revived: true }).ring).toBeGreaterThan(0.05)
  })

  it('flies a far-kiss heart and catches it at arrival', () => {
    const before = kissTimeline('far', KISS_FAR_LAUNCH_MS - 1)
    expect(before.flight).toBe(0)
    expect(before.contact).toBe(false)
    const flying = kissTimeline('far', (KISS_FAR_LAUNCH_MS + KISS_FAR_ARRIVAL_MS) / 2)
    expect(flying.flight).toBeGreaterThan(0.2)
    expect(flying.flight).toBeLessThan(0.8)
    expect(flying.contact).toBe(false)
    expect(kissTimeline('far', KISS_FAR_ARRIVAL_MS - 1).contact).toBe(false)
    const caught = kissTimeline('far', KISS_FAR_ARRIVAL_MS)
    expect(caught.contact).toBe(true)
    expect(caught.flight).toBe(1)
    expect(caught.hop).toBeGreaterThan(0.3)
  })

  it('makes calm kisses short and motionless except the face beat', () => {
    expect(kissTimeline('near', KISS_CALM_DURATION_MS, { calm: true }).done).toBe(true)
    expect(kissTimeline('near', KISS_CALM_CONTACT_MS - 1, { calm: true }).contact).toBe(false)
    const at = kissTimeline('far', KISS_CALM_CONTACT_MS, { calm: true })
    expect(at.contact).toBe(true)
    expect(at.eyesClosed).toBeGreaterThan(0.5)
    expect(at.blush).toBeGreaterThan(0.5)
    expect(at.hop).toBe(0)
    expect(at.lean).toBe(0)
    expect(at.twirl).toBe(0)
    expect(at.flight).toBe(0)
    expect(at.ring).toBe(0)
  })
})
