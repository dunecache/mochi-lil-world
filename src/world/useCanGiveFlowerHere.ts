import { useEffect, useState } from 'react'
import { canGiveFlowerHere } from './flowers'
import { live } from './useIslandStore'

/** Reactively tracks whether Mochi and Mochiko are beside the same wildflower clump. */
export function useCanGiveFlowerHere(): boolean {
  const [near, setNear] = useState(() => canGiveFlowerHere(live.x, live.z, live.hx, live.hz))
  useEffect(() => {
    const check = () => {
      const next = canGiveFlowerHere(live.x, live.z, live.hx, live.hz)
      setNear((prev) => (prev === next ? prev : next))
    }
    check()
    live.listeners.add(check)
    return () => {
      live.listeners.delete(check)
    }
  }, [])
  return near
}
