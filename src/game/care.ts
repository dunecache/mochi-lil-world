import { mulberry32 } from './rng'

/** Mochiko's daily care — pure rules, deal, progress, rollover and reaction timeline. */

export type CareMomentId = 'berry' | 'flower' | 'kiss' | 'carry' | 'stroll' | 'cozy'
export type CareActionId = 'berry' | 'flower'
export type CareTogetherId = 'kiss' | 'carry' | 'stroll' | 'cozy'
export type CareTimedId = 'carry' | 'stroll' | 'cozy'

export interface CareState {
  careDay: number
  careMoments: CareMomentId[]
  careDone: CareMomentId[]
}

export interface CareMomentDef {
  id: CareMomentId
  title: string
  blurb: string
  hint: string
}

export const CARE_MOMENT_IDS: readonly CareMomentId[] = ['berry', 'flower', 'kiss', 'carry', 'stroll', 'cozy']
export const CARE_ACTIONS: readonly CareActionId[] = ['berry', 'flower']
export const CARE_TOGETHER: readonly CareTogetherId[] = ['kiss', 'carry', 'stroll', 'cozy']
export const CARE_DAY_SIZE = 3

export const CARE_MOMENTS: Record<CareMomentId, CareMomentDef> = {
  berry: { id: 'berry', title: 'Share a berry', blurb: 'A little snack from the bag', hint: 'Share berry' },
  flower: { id: 'flower', title: 'Give her a wildflower', blurb: 'Something pretty from the meadow', hint: 'Give flower' },
  kiss: { id: 'kiss', title: 'Give her a kiss', blurb: 'A soft smooch', hint: 'Kiss' },
  carry: { id: 'carry', title: 'Carry her a little while', blurb: 'Ride along with Mochi', hint: 'Carry' },
  stroll: { id: 'stroll', title: 'Take a gentle walk together', blurb: 'Wander side by side', hint: 'Walk together' },
  cozy: { id: 'cozy', title: 'Sit with her by the cottage', blurb: 'Rest a moment together', hint: 'Rest near her' },
}

/** Timed moment thresholds and gates. */
export const CARE_CARRY_SECONDS = 8
export const CARE_STROLL_METERS = 20
export const CARE_COZY_SECONDS = 4
export const CARE_COZY_RADIUS = 3

/** Day rollover: in-game sunrise, plus reduced-motion playing-minutes fallback. */
export const CARE_ROLL_DAY_T = 0.25
export const CARE_REDUCED_DAY_SECONDS = 480

/** Reaction timeline timings. */
export const CARE_REACTION_MS = 900
export const CARE_CALM_REACTION_MS = 550
export const CARE_CONTACT_MS = 220
export const CARE_CALM_CONTACT_MS = 150

/** Gentle in-world need bubble cadence. */
export const CARE_BUBBLE_FIRST_MS = 12_000
export const CARE_BUBBLE_SHOW_MS = 4_000
export const CARE_BUBBLE_GAP_MS = 25_000
export const CARE_BUBBLE_RADIUS = 7

const TIMED_THRESHOLDS: Record<CareTimedId, number> = {
  carry: CARE_CARRY_SECONDS,
  stroll: CARE_STROLL_METERS,
  cozy: CARE_COZY_SECONDS,
}

export function isCareMomentId(value: unknown): value is CareMomentId {
  return typeof value === 'string' && (CARE_MOMENT_IDS as readonly string[]).includes(value)
}

export function sanitizeCare(input: {
  careDay?: unknown
  careMoments?: unknown
  careDone?: unknown
}): CareState {
  const careDay =
    typeof input.careDay === 'number' && Number.isFinite(input.careDay) && input.careDay >= 0
      ? Math.floor(input.careDay)
      : 0
  const careMoments: CareMomentId[] = []
  if (Array.isArray(input.careMoments)) {
    for (const value of input.careMoments) {
      if (isCareMomentId(value) && !careMoments.includes(value)) careMoments.push(value)
      if (careMoments.length === CARE_DAY_SIZE) break
    }
  }
  const careDone: CareMomentId[] = []
  if (Array.isArray(input.careDone)) {
    for (const value of input.careDone) {
      if (isCareMomentId(value) && careMoments.includes(value) && !careDone.includes(value)) careDone.push(value)
    }
  }
  return { careDay, careMoments, careDone }
}

export function dealCareDay(day: number): CareMomentId[] {
  const rand = mulberry32(Math.max(0, Math.floor(day)))
  const action = CARE_ACTIONS[Math.floor(rand() * CARE_ACTIONS.length)]
  const together = [...CARE_TOGETHER]
  for (let i = together.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1))
    ;[together[i], together[j]] = [together[j], together[i]]
  }
  return [together[0], together[1], action]
}

export function completeCareMoment(
  care: CareState,
  id: CareMomentId,
): { care: CareState; completed: boolean } {
  if (!care.careMoments.includes(id) || care.careDone.includes(id)) return { care, completed: false }
  return { care: { ...care, careDone: [...care.careDone, id] }, completed: true }
}

export function allDone(care: CareState): boolean {
  return care.careMoments.length === CARE_DAY_SIZE && care.careMoments.every((id) => care.careDone.includes(id))
}

export function shouldDealOnOpen(care: CareState): boolean {
  return care.careMoments.length !== CARE_DAY_SIZE || allDone(care)
}

export function nextCareDay(care: CareState): number {
  return care.careMoments.length === 0 && care.careDay === 0 ? 1 : care.careDay + 1
}

export function shouldRollAtDawn(prevDayT: number, nextDayT: number): boolean {
  return prevDayT < CARE_ROLL_DAY_T && nextDayT >= CARE_ROLL_DAY_T && nextDayT >= prevDayT
}

export interface CareCounters {
  carry: number
  stroll: number
  cozy: number
}

export interface CareTickInput {
  dt: number
  paused: boolean
  carry: boolean
  following: boolean
  distance: number
  herResting: boolean
  distanceToHer: number
  active: readonly CareTimedId[]
}

export function stepCareCounters(
  counters: CareCounters,
  input: CareTickInput,
): { counters: CareCounters; completed: CareTimedId[] } {
  const next: CareCounters = { carry: 0, stroll: 0, cozy: 0 }
  const completed: CareTimedId[] = []
  const dt = Math.max(0, input.dt)
  for (const id of ['carry', 'stroll', 'cozy'] as const) {
    if (!input.active.includes(id)) continue
    if (input.paused) {
      next[id] = counters[id]
      continue
    }
    let add = 0
    if (id === 'carry' && input.carry) add = dt
    if (id === 'stroll' && input.following && !input.carry && input.distance <= 1) add = input.distance
    if (id === 'cozy' && input.herResting && input.distanceToHer <= CARE_COZY_RADIUS) add = dt
    const threshold = TIMED_THRESHOLDS[id]
    const value = Math.max(0, counters[id] + add)
    if (counters[id] < threshold && value >= threshold) completed.push(id)
    next[id] = Math.min(threshold, value)
  }
  return { counters: next, completed }
}

export interface CareFrame {
  elapsedMs: number
  done: boolean
  contact: boolean
  happy: number
  blush: number
  eyesClosed: number
  hop: number
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v))
const smooth = (v: number) => {
  const t = clamp01(v)
  return t * t * (3 - 2 * t)
}
const ramp = (t: number, from: number, to: number) =>
  to <= from ? (t >= to ? 1 : 0) : smooth((t - from) / (to - from))
const bump = (t: number, from: number, peak: number, to: number) => {
  if (t <= from || t >= to) return 0
  return t <= peak ? ramp(t, from, peak) : 1 - ramp(t, peak, to)
}

export function careTimeline(elapsedMs: number, options: { calm?: boolean } = {}): CareFrame {
  const calm = Boolean(options.calm)
  const duration = calm ? CARE_CALM_REACTION_MS : CARE_REACTION_MS
  const contactAt = calm ? CARE_CALM_CONTACT_MS : CARE_CONTACT_MS
  const t = Math.max(0, Math.min(elapsedMs, duration))
  const contact = elapsedMs >= contactAt
  const done = elapsedMs >= duration
  const happy =
    ramp(t, contactAt - 30, contactAt + 120) *
    (1 - ramp(t, duration - 300, duration))
  const blush =
    ramp(t, contactAt - 120, contactAt) *
    (1 - ramp(t, duration - 260, duration))
  const eyesClosed = bump(t, contactAt - 30, contactAt + 100, contactAt + 320)
  const hop = calm ? 0 : bump(t, contactAt, contactAt + 160, contactAt + 420)
  return {
    elapsedMs: t,
    done,
    contact,
    happy: clamp01(happy),
    blush: clamp01(blush),
    eyesClosed: clamp01(eyesClosed),
    hop: clamp01(hop),
  }
}

export function canShowCareCue(input: {
  unfinished: boolean
  nearby: boolean
  paused: boolean
  busy: boolean
}): boolean {
  return input.unfinished && input.nearby && !input.paused && !input.busy
}
