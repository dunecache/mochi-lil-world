import { useGameStore } from '../store'
import { beginGiftCue, giftLive, sampleGift } from './giftLive'
import { sampleKiss } from './kissLive'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

/** Offer one picked flower from the bag to Mochiko and start her reaction cue. */
export function giveFlowerToHer(): boolean {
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
