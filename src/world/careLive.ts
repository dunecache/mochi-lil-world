import { careTimeline, type CareFrame, type CareMomentId } from '../game/care'

export interface CareCue {
  id: number
  startedAt: number
  calm: boolean
  moment: CareMomentId
}

export const careLive: { cue: CareCue | null; nextId: number } = {
  cue: null,
  nextId: 1,
}

export function beginCareCue(input: {
  now: number
  calm: boolean
  moment: CareMomentId
}): CareCue {
  const { now, ...rest } = input
  const cue: CareCue = { id: careLive.nextId++, startedAt: now, ...rest }
  careLive.cue = cue
  return cue
}

export function sampleCare(now = performance.now()): { cue: CareCue; frame: CareFrame } | null {
  const cue = careLive.cue
  if (!cue) return null
  return { cue, frame: careTimeline(now - cue.startedAt, { calm: cue.calm }) }
}

export function clearCareCue(id?: number): void {
  if (id === undefined || careLive.cue?.id === id) careLive.cue = null
}
