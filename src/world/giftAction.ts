import { useGameStore } from '../store'
import { canGiveFlowerHere } from './flowers'
import { beginGiftCue, giftLive, sampleGift } from './giftLive'
import { sampleKiss } from './kissLive'
import { live } from './useIslandStore'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Offer one picked flower from the bag to Mochiko and start her reaction cue. */
export function giveFlowerToHer(): boolean {
  if (!canGiveFlowerHere(live.x, live.z, live.hx, live.hz)) return false
  const now = performance.now()
  const gift = sampleGift(now)
  if (gift && !gift.frame.done) return false
  if (giftLive.cue === gift?.cue) giftLive.cue = null
  const kiss = sampleKiss(now)
  if (kiss && !kiss.frame.done) return false
  if (!useGameStore.getState().giveFlower()) return false
  beginGiftCue({ now, calm: prefersReducedMotion() })
  return true
}
