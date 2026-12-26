import { describe, expect, it } from 'vitest'
import {
  CARE_ACTIONS,
  CARE_CALM_CONTACT_MS,
  CARE_CALM_REACTION_MS,
  CARE_CARRY_SECONDS,
  CARE_CONTACT_MS,
  CARE_COZY_RADIUS,
  CARE_COZY_SECONDS,
  CARE_DAY_SIZE,
  CARE_MOMENT_IDS,
  CARE_MOMENTS,
  CARE_REACTION_MS,
  CARE_STROLL_METERS,
  CARE_TOGETHER,
  allDone,
  canShowCareCue,
  careTimeline,
  completeCareMoment,
  dealCareDay,
  nextCareDay,
  sanitizeCare,
  shouldDealOnOpen,
  shouldRollAtDawn,
  stepCareCounters,
  type CareState,
  type CareTimedId,
} from '../../src/game/care'

const care = (careMoments: CareState['careMoments'], careDone: CareState['careDone'] = []): CareState => ({
  careDay: 1,
  careMoments,
  careDone,
})

describe('care definitions and dealing', () => {
  it('defines every moment with title, blurb and hint', () => {
    expect(CARE_MOMENT_IDS).toHaveLength(6)
    for (const id of CARE_MOMENT_IDS) {
      expect(CARE_MOMENTS[id].id).toBe(id)
      expect(CARE_MOMENTS[id].title.length).toBeGreaterThan(0)
      expect(CARE_MOMENTS[id].blurb.length).toBeGreaterThan(0)
      expect(CARE_MOMENTS[id].hint.length).toBeGreaterThan(0)
    }
  })

  it('deals three unique moments: one care action and two together moments', () => {
    for (let day = 0; day < 30; day++) {
      const moments = dealCareDay(day)
      expect(moments).toHaveLength(CARE_DAY_SIZE)
      expect(new Set(moments).size).toBe(3)
      expect(moments.filter((id) => (CARE_ACTIONS as readonly string[]).includes(id))).toHaveLength(1)
      expect(moments.filter((id) => (CARE_TOGETHER as readonly string[]).includes(id))).toHaveLength(2)
    }
  })

  it('is deterministic for a day and varies across days', () => {
    expect(dealCareDay(4)).toEqual(dealCareDay(4))
    const sets = new Set(Array.from({ length: 10 }, (_, i) => [...dealCareDay(i + 1)].sort().join(',')))
    expect(sets.size).toBeGreaterThan(1)
    expect(dealCareDay(-3)).toEqual(dealCareDay(0))
  })
})

describe('care completion', () => {
  it('completes a pending moment once and ignores unrelated ids', () => {
    const start = care(['kiss', 'carry', 'berry'])
    const first = completeCareMoment(start, 'kiss')
    expect(first.completed).toBe(true)
    expect(first.care.careDone).toEqual(['kiss'])
    expect(start.careDone).toEqual([])
    expect(completeCareMoment(first.care, 'kiss')).toEqual({ care: first.care, completed: false })
    expect(completeCareMoment(start, 'flower').completed).toBe(false)
  })

  it('detects an all-done day only for three dealt moments', () => {
    expect(allDone(care([]))).toBe(false)
    expect(allDone(care(['kiss', 'carry']))).toBe(false)
    expect(allDone(care(['kiss', 'carry', 'berry'], ['kiss', 'carry']))).toBe(false)
    expect(allDone(care(['kiss', 'carry', 'berry'], ['kiss', 'carry', 'berry']))).toBe(true)
  })

  it('keeps incomplete complete-length days on open and redeals missing/complete days', () => {
    expect(shouldDealOnOpen(care([]))).toBe(true)
    expect(shouldDealOnOpen(care(['kiss', 'carry']))).toBe(true)
    expect(shouldDealOnOpen(care(['kiss', 'carry', 'berry'], ['kiss', 'carry', 'berry']))).toBe(true)
    expect(shouldDealOnOpen(care(['kiss', 'carry', 'berry'], ['kiss']))).toBe(false)
    expect(nextCareDay(care([]))).toBe(2)
    expect(nextCareDay({ careDay: 0, careMoments: [], careDone: [] })).toBe(1)
  })

  it('detects sunrise crossing without firing on wrap or staying past 0.25', () => {
    expect(shouldRollAtDawn(0.249, 0.251)).toBe(true)
    expect(shouldRollAtDawn(0.9, 0.01)).toBe(false)
    expect(shouldRollAtDawn(0.25, 0.26)).toBe(false)
    expect(shouldRollAtDawn(0.1, 0.2)).toBe(false)
  })
})

describe('care sanitize', () => {
  it('defaults garbage input to an empty day', () => {
    expect(sanitizeCare({})).toEqual({ careDay: 0, careMoments: [], careDone: [] })
    expect(sanitizeCare({ careDay: -4, careMoments: 'nope', careDone: null })).toEqual({
      careDay: 0,
      careMoments: [],
      careDone: [],
    })
  })

  it('filters invalid and duplicate ids and keeps done within moments', () => {
    expect(
      sanitizeCare({
        careDay: 2.9,
        careMoments: ['kiss', 'bogus', 'kiss', 'berry', 'flower', 'cozy'],
        careDone: ['bogus', 'kiss', 'kiss', 'stroll'],
      }),
    ).toEqual({ careDay: 2, careMoments: ['kiss', 'berry', 'flower'], careDone: ['kiss'] })
  })
})

describe('timed care counters', () => {
  const active: CareTimedId[] = ['carry', 'stroll', 'cozy']
  const base = {
    dt: 1,
    paused: false,
    carry: false,
    following: false,
    distance: 0,
    herResting: false,
    distanceToHer: 99,
    active,
  }

  it('accumulates carry time and completes once at the threshold', () => {
    let counters = { carry: 0, stroll: 0, cozy: 0 }
    let completed: CareTimedId[] = []
    for (let i = 0; i < CARE_CARRY_SECONDS; i++) {
      const step = stepCareCounters(counters, { ...base, carry: true })
      counters = step.counters
      completed = step.completed
    }
    expect(completed).toEqual(['carry'])
    expect(counters.carry).toBe(CARE_CARRY_SECONDS)
    expect(stepCareCounters(counters, { ...base, carry: true }).completed).toEqual([])
  })

  it('accumulates land stroll distance only while following and not carried', () => {
    const step = stepCareCounters(
      { carry: 0, stroll: CARE_STROLL_METERS - 1, cozy: 0 },
      { ...base, following: true, distance: 1 },
    )
    expect(step.completed).toEqual(['stroll'])
    expect(step.counters.stroll).toBe(CARE_STROLL_METERS)
    expect(stepCareCounters({ carry: 0, stroll: 0, cozy: 0 }, { ...base, following: true, carry: true, distance: 10 }).counters.stroll).toBe(0)
    expect(stepCareCounters({ carry: 0, stroll: 0, cozy: 0 }, { ...base, following: false, distance: 10 }).counters.stroll).toBe(0)
    expect(stepCareCounters({ carry: 0, stroll: 0, cozy: 0 }, { ...base, following: true, distance: 10 }).counters.stroll).toBe(0)
  })

  it('accumulates cozy time only while she rests nearby', () => {
    let counters = { carry: 0, stroll: 0, cozy: CARE_COZY_SECONDS - 1 }
    const near = stepCareCounters(counters, { ...base, herResting: true, distanceToHer: CARE_COZY_RADIUS })
    expect(near.completed).toEqual(['cozy'])
    counters = { carry: 0, stroll: 0, cozy: 0 }
    expect(stepCareCounters(counters, { ...base, herResting: false, distanceToHer: 1 }).counters.cozy).toBe(0)
    expect(stepCareCounters(counters, { ...base, herResting: true, distanceToHer: CARE_COZY_RADIUS + 0.1 }).counters.cozy).toBe(0)
  })

  it('freezes progress while paused and resets counters for inactive moments', () => {
    const counters = { carry: 3, stroll: 5, cozy: 2 }
    const paused = stepCareCounters(counters, { ...base, paused: true, carry: true, distance: 5, herResting: true, distanceToHer: 0 })
    expect(paused.counters).toEqual(counters)
    expect(paused.completed).toEqual([])
    const dropped = stepCareCounters(counters, { ...base, active: ['cozy'], herResting: true, distanceToHer: 0 })
    expect(dropped.counters).toEqual({ carry: 0, stroll: 0, cozy: 3 })
  })
})

describe('care reaction timeline', () => {
  it('is settled at start, contacts at the beat, and ends done', () => {
    expect(careTimeline(0)).toMatchObject({ done: false, contact: false, happy: 0, blush: 0, eyesClosed: 0, hop: 0 })
    expect(careTimeline(CARE_CONTACT_MS - 1).contact).toBe(false)
    const at = careTimeline(CARE_CONTACT_MS)
    expect(at.contact).toBe(true)
    expect(at.blush).toBeGreaterThan(0.5)
    expect(careTimeline(CARE_CONTACT_MS + 130).happy).toBeGreaterThan(0.9)
    expect(careTimeline(CARE_REACTION_MS).done).toBe(true)
    expect(careTimeline(CARE_REACTION_MS + 300).done).toBe(true)
    expect(careTimeline(400).hop).toBeGreaterThan(0.1)
  })

  it('keeps calm reactions short and motionless', () => {
    expect(careTimeline(CARE_CALM_CONTACT_MS - 1, { calm: true }).contact).toBe(false)
    const at = careTimeline(CARE_CALM_CONTACT_MS, { calm: true })
    expect(at.contact).toBe(true)
    expect(at.blush).toBeGreaterThan(0.4)
    expect(careTimeline(CARE_CALM_CONTACT_MS + 130, { calm: true }).happy).toBeGreaterThan(0.9)
    expect(careTimeline(300, { calm: true }).hop).toBe(0)
    expect(careTimeline(CARE_CALM_REACTION_MS, { calm: true }).done).toBe(true)
  })
})

describe('care bubble gating', () => {
  it('shows only when unfinished, nearby, unpaused and not busy', () => {
    expect(canShowCareCue({ unfinished: true, nearby: true, paused: false, busy: false })).toBe(true)
    expect(canShowCareCue({ unfinished: false, nearby: true, paused: false, busy: false })).toBe(false)
    expect(canShowCareCue({ unfinished: true, nearby: false, paused: false, busy: false })).toBe(false)
    expect(canShowCareCue({ unfinished: true, nearby: true, paused: true, busy: false })).toBe(false)
    expect(canShowCareCue({ unfinished: true, nearby: true, paused: false, busy: true })).toBe(false)
  })
})
