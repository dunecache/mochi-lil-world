import { mochiAudio } from '../audio/mochi'
import { useGameStore } from '../store'
import { fx } from './fx'
import { live } from './useIslandStore'

/** Share one berry from the bag with Mochiko (existing feedHer action + feedback). */
export function shareBerryWithHer(): boolean {
  if (!useGameStore.getState().feedHer()) return false
  mochiAudio.play('munch')
  fx.emit({ kind: 'berry', x: live.hx, y: live.hy + 0.7, z: live.hz, count: 6, power: 0.9 })
  return true
}
