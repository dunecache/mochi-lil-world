import { kissTimeline, type KissFrame, type KissMode } from '../game/kiss'

export interface Vec3 {
  x: number
  y: number
  z: number
}

export interface Vec2 {
  x: number
  z: number
}

export interface KissCue {
  id: number
  startedAt: number
  mode: KissMode
  revived: boolean
  calm: boolean
  faceHeading: number
  from: Vec3
  to: Vec3 | null
  spot: Vec2 | null
}

export const kissLive: { cue: KissCue | null; nextId: number } = {
  cue: null,
  nextId: 1,
}

export function beginKissCue(input: {
  now: number
  mode: KissMode
  revived: boolean
  calm: boolean
  faceHeading: number
  from: Vec3
  to: Vec3 | null
  spot: Vec2 | null
}): KissCue {
  const { now, ...rest } = input
  const cue: KissCue = { id: kissLive.nextId++, startedAt: now, ...rest }
  kissLive.cue = cue
  return cue
}

export function sampleKiss(now = performance.now()): { cue: KissCue; frame: KissFrame } | null {
  const cue = kissLive.cue
  if (!cue) return null
  const frame = kissTimeline(cue.mode, now - cue.startedAt, { calm: cue.calm, revived: cue.revived })
  return { cue, frame }
}

export function clearKissCue(id?: number): void {
  if (id === undefined || kissLive.cue?.id === id) kissLive.cue = null
}
