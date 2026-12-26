import { afterEach, describe, expect, it } from 'vitest'
import { KISS_DURATION_MS } from '../../src/game/kiss'
import { beginKissCue, clearKissCue, kissLive, sampleKiss } from '../../src/world/kissLive'

afterEach(() => clearKissCue())

describe('kissLive', () => {
  it('samples the cue against its start time', () => {
    const cue = beginKissCue({
      now: 1000,
      mode: 'near',
      revived: false,
      calm: false,
      faceHeading: 2,
      from: { x: 0, y: 1, z: 0 },
      to: null,
      spot: { x: 0.5, z: 0.2 },
    })
    expect(sampleKiss(1000)).toMatchObject({
      cue: { id: cue.id, mode: 'near', faceHeading: 2 },
      frame: { mode: 'near', done: false, contact: false },
    })
    expect(sampleKiss(1000 + KISS_DURATION_MS)?.frame.done).toBe(true)
    expect(sampleKiss()).not.toBeNull()
  })

  it('clears only the matching cue id', () => {
    const first = beginKissCue({
      now: 0,
      mode: 'far',
      revived: true,
      calm: false,
      faceHeading: 0,
      from: { x: 0, y: 0, z: 0 },
      to: { x: 10, y: 0.5, z: 0 },
      spot: null,
    })
    const second = beginKissCue({
      now: 10,
      mode: 'carry',
      revived: false,
      calm: false,
      faceHeading: 0,
      from: { x: 0, y: 0, z: 0 },
      to: null,
      spot: null,
    })
    expect(second.id).toBeGreaterThan(first.id)
    clearKissCue(first.id)
    expect(kissLive.cue?.id).toBe(second.id)
    clearKissCue(second.id)
    expect(sampleKiss(20)).toBeNull()
  })
})
