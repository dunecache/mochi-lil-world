import { createStarRun, STAR_DEFS, STAR_BY_ID, type StarId, type StarRunState } from '../game/stars'
import { useGameStore } from '../store'
import { STAR_SPOTS } from './starSpots'

/** How long the keepsake star takes to fly from its spot to Mochi. */
export const STAR_PICKUP_TIME = 0.9

export interface SkipAnim {
  from: [number, number, number]
  to: [number, number, number]
  t: number
  landed: boolean
}

export const starLive = {
  /** Live deed progress for the uncollected stars. Completed deeds stay recorded here. */
  run: createStarRun(useGameStore.getState().stars) as StarRunState,
  pickup: null as { id: StarId; t: number } | null,
  /** Small pulse used by deed props after a bounce or splash. */
  pulse: {} as Partial<Record<StarId, number>>,
  skips: [] as SkipAnim[],
}

/** Bring live progress back in line with the save (e.g. after a reset). */
export function resetStarLive(stars: readonly string[]) {
  starLive.run = createStarRun(stars)
  starLive.pickup = null
  starLive.pulse = {}
  starLive.skips = []
}

export function deedProgressOf(id: StarId, stars: readonly string[]): number {
  if (stars.includes(id)) return STAR_BY_ID[id].deed.need
  return starLive.run.progress[id] ?? 0
}

if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, {
    __stars: { live: starLive, spots: STAR_SPOTS, defs: STAR_DEFS, reset: resetStarLive },
  })
}
