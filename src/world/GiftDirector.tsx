import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import { mochiAudio } from '../audio/mochi'
import { fx } from './fx'
import { clearGiftCue, sampleGift } from './giftLive'
import { live } from './useIslandStore'

/** Owns the gift chime, hearts and petals when Mochiko accepts Mochi's flower. */
export default function GiftDirector() {
  const state = useRef({ lastCueId: 0, contactFired: false })

  useEffect(() => () => clearGiftCue(), [])

  useFrame(() => {
    const now = performance.now()
    const active = sampleGift(now)
    const s = state.current
    if (!active) {
      s.lastCueId = 0
      s.contactFired = false
      return
    }
    const { cue, frame } = active
    if (s.lastCueId !== cue.id) {
      s.lastCueId = cue.id
      s.contactFired = false
    }

    if (frame.contact && !s.contactFired) {
      s.contactFired = true
      mochiAudio.play('gift')
      const x = live.hx
      const y = live.hy + 0.62
      const z = live.hz
      fx.emit({ kind: 'heart', x, y, z, count: cue.calm ? 3 : 7, power: 1 })
      fx.emit({
        kind: 'petal',
        x: (live.x + live.hx) / 2,
        y: (live.y + live.hy) / 2 + 0.45,
        z: (live.z + live.hz) / 2,
        count: cue.calm ? 3 : 8,
        power: 1,
      })
      fx.emit({ kind: 'sparkle', x, y: y + 0.1, z, count: cue.calm ? 2 : 5, power: 0.85 })
    }

    if (frame.done) clearGiftCue(cue.id)
  })

  return null
}
