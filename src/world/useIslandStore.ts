import { create } from 'zustand'
import type { AccessoryId } from '../game/progression'
import type { StarId } from '../game/stars'
import { ZONES, type ZoneId } from './layout'

interface IslandState {
  /** `look` = postcard camera, `walk` = following Mochi. */
  mode: 'look' | 'walk'
  /** The place on the postcard; null shows the whole island. */
  place: ZoneId | null
  /** Bumped on every camera request so the same place can be framed again. */
  tick: number
  /** Where Mochi is right now. */
  here: ZoneId | null
  found: ZoneId[]
  ready: boolean
  /** Hide the "how to move" hint once Mochi has gone for a walk. */
  moved: boolean
  /** An outfit that just unlocked, shown as a small toast. */
  announcement: AccessoryId | null
  /** The keepsake-card currently shown after a star is earned. */
  starCard: StarId | null
  starBookOpen: boolean

  visit: (place: ZoneId | null) => void
  walk: () => void
  arrive: (here: ZoneId | null) => void
  setReady: () => void
  setMoved: () => void
  announce: (id: AccessoryId) => void
  dismissAnnouncement: () => void
  showStarCard: (id: StarId) => void
  dismissStarCard: () => void
  openStarBook: () => void
  closeStarBook: () => void
}

export const useIslandStore = create<IslandState>((set) => ({
  mode: 'look',
  place: null,
  tick: 0,
  here: null,
  found: [],
  ready: false,
  moved: false,
  announcement: null,
  starCard: null,
  starBookOpen: false,

  visit: (place) => set((s) => ({ mode: 'look', place, tick: s.tick + 1 })),
  walk: () => set((s) => ({ mode: 'walk', tick: s.tick + 1 })),
  arrive: (here) => set((s) => ({ here, found: here && !s.found.includes(here) ? [...s.found, here] : s.found })),
  setReady: () => set({ ready: true }),
  setMoved: () => set({ moved: true }),
  announce: (announcement) => set({ announcement }),
  dismissAnnouncement: () => set({ announcement: null }),
  showStarCard: (starCard) => set({ starCard, starBookOpen: false }),
  dismissStarCard: () => set({ starCard: null }),
  openStarBook: () => set({ starBookOpen: true, starCard: null }),
  closeStarBook: () => set({ starBookOpen: false }),
}))

export const allFound = (found: ZoneId[]) => found.length === ZONES.length

/** Written by keyboard and thumb stick, read every frame. */
export const input = { keys: new Set<string>(), stick: { x: 0, y: 0 }, hop: false, feed: false, act: false }

/** Mochi's live position for the map, outfits and particles, without going through React. */
export const live = {
  x: 0,
  y: 0,
  z: 33,
  heading: Math.PI,
  bx: 32.4,
  by: 1.5,
  bz: 26.4,
  listeners: new Set<() => void>(),
}

if (import.meta.env.DEV) Object.assign(window, { __island: useIslandStore, __input: input, __live: live })
