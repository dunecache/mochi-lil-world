import { beforeEach, describe, expect, it } from 'vitest'
import {
  beginCareCue,
  careLive,
  clearCareCue,
  sampleCare,
} from '../../src/world/careLive'
import {
  CARE_CONTACT_MS,
  CARE_REACTION_MS,
} from '../../src/game/care'

beforeEach(() => {
  careLive.cue = null
  careLive.nextId = 1
})

describe('careLive cue', () => {
  it('runs one cue through contact to done and clears it', () => {
    const cue = beginCareCue({ now: 1000, calm: false, moment: 'kiss' })
    expect(cue.id).toBe(1)
    expect(sampleCare(1000)?.frame.contact).toBe(false)
    expect(sampleCare(1000 + CARE_CONTACT_MS)?.frame.contact).toBe(true)
    expect(sampleCare(1000 + CARE_REACTION_MS)?.frame.done).toBe(true)
    clearCareCue(cue.id)
    expect(sampleCare(1000)).toBeNull()
  })

  it('ignores stale clear ids', () => {
    const cue = beginCareCue({ now: 0, calm: true, moment: 'carry' })
    clearCareCue(cue.id + 1)
    expect(sampleCare(0)?.cue.id).toBe(cue.id)
    clearCareCue()
    expect(sampleCare(0)).toBeNull()
  })
})
