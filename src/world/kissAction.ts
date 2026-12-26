import { classifyKiss } from '../game/kiss'
import { useGameStore } from '../store'
import { beginKissCue } from './kissLive'
import { live } from './useIslandStore'

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export function triggerKiss(): { started: boolean; revived: boolean; cooled: boolean } {
  const store = useGameStore.getState()
  const result = store.kiss()
  if (result.cooled) return { started: false, revived: false, cooled: true }

  const dx = live.hx - live.x
  const dz = live.hz - live.z
  const distance = Math.hypot(dx, dz)
  const mode = classifyKiss(store.carry, distance)

  const ux = distance > 1e-4 ? dx / distance : Math.sin(live.heading)
  const uz = distance > 1e-4 ? dz / distance : Math.cos(live.heading)
  const faceHeading = Math.atan2(dx, dz)

  beginKissCue({
    now: performance.now(),
    mode,
    revived: result.revived,
    calm: prefersReducedMotion(),
    faceHeading,
    from: { x: live.x + ux * 0.28, y: live.y + 0.55, z: live.z + uz * 0.28 },
    to: mode === 'far' ? { x: live.hx, y: live.hy + 0.35, z: live.hz } : null,
    spot: mode === 'near' ? { x: live.x + ux * 0.58, z: live.z + uz * 0.58 } : null,
  })

  return { started: true, revived: result.revived, cooled: false }
}
