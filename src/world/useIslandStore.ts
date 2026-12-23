import { create } from 'zustand'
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

  visit: (place: ZoneId | null) => void
  walk: () => void
  arrive: (here: ZoneId | null) => void
  setReady: () => void
  setMoved: () => void
}

export const useIslandStore = create<IslandState>((set) => ({
  mode: 'look',
  place: null,
  tick: 0,
  here: null,
  found: [],
  ready: false,
  moved: false,

  visit: (place) => set((s) => ({ mode: 'look', place, tick: s.tick + 1 })),
  walk: () => set((s) => ({ mode: 'walk', tick: s.tick + 1 })),
  arrive: (here) => set((s) => ({ here, found: here && !s.found.includes(here) ? [...s.found, here] : s.found })),
  setReady: () => set({ ready: true }),
  setMoved: () => set({ moved: true }),
}))

export const allFound = (found: ZoneId[]) => found.length === ZONES.length

/** Written by keyboard and thumb stick, read every frame. */
export const input = { keys: new Set<string>(), stick: { x: 0, y: 0 }, hop: false }

/** Mochi's live position for the map, without going through React. */
export const live = { x: 0, z: 33, heading: Math.PI, listeners: new Set<() => void>() }

if (import.meta.env.DEV) Object.assign(window, { __island: useIslandStore, __input: input, __live: live })
