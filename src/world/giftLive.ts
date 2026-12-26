import { giftTimeline, type GiftFrame } from '../game/gift'

export interface GiftCue {
  id: number
  startedAt: number
  calm: boolean
}

export const giftLive: { cue: GiftCue | null; nextId: number } = {
  cue: null,
  nextId: 1,
}

export function beginGiftCue(input: { now: number; calm: boolean }): GiftCue {
  const { now, ...rest } = input
  const cue: GiftCue = { id: giftLive.nextId++, startedAt: now, ...rest }
  giftLive.cue = cue
  return cue
}

export function sampleGift(now = performance.now()): { cue: GiftCue; frame: GiftFrame } | null {
  const cue = giftLive.cue
  if (!cue) return null
  return { cue, frame: giftTimeline(now - cue.startedAt, { calm: cue.calm }) }
}

export function clearGiftCue(id?: number): void {
  if (id === undefined || giftLive.cue?.id === id) giftLive.cue = null
}
