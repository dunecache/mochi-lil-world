import { create } from 'zustand'
import type { AquaticState } from '../game/aquatic'
import type { AccessoryId } from '../game/progression'
import type { StarId } from '../game/stars'
import { useGameStore } from '../store'
import type { DepthZoneId } from './depth'
import { ZONES, type ZoneId } from './layout'
import type { OceanBiomeId } from './ocean'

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
  /** Current aquatic movement state (updated only on transitions, never per frame). */
  aquatic: AquaticState
  /** Rounded underwater depth in metres & active depth layer (updated only on integer changes). */
  depthMeters: number
  depthZone: DepthZoneId
  /** Active ocean biome when swimming beyond the island lagoon (null on land/inland). */
  oceanBiome: OceanBiomeId | null
  /** Contextual Return to Island availability while exploring open ocean water. */
  canReturnToIsland: boolean
  /** True while the smooth Return to Island transition veil is running. */
  returningToIsland: boolean
  /** First-run tip: hide the walk tip once Mochi has gone for a walk. */
  moved: boolean
  /** First-run tip: hide the hop tip once Mochi has hopped. */
  hopped: boolean
  /** An outfit that just unlocked, shown as a small toast. */
  announcement: AccessoryId | null
  /** The keepsake-card currently shown after a star is earned. */
  starCard: StarId | null
  starBookOpen: boolean
  /** True while the tab is hidden (auto-pause) or the player pressed Pause. Stops the render loop. */
  paused: boolean
  /** The pause came from the tab being hidden, so showing the tab may resume it. */
  autoPaused: boolean

  visit: (place: ZoneId | null) => void
  walk: () => void
  arrive: (here: ZoneId | null) => void
  setReady: () => void
  setAquatic: (aquatic: AquaticState) => void
  setDepth: (depthMeters: number, depthZone: DepthZoneId) => void
  setOceanNav: (oceanBiome: OceanBiomeId | null, canReturnToIsland: boolean) => void
  requestReturnToIsland: () => void
  completeReturnToIsland: () => void
  setMoved: () => void
  setHopped: () => void
  announce: (id: AccessoryId) => void
  dismissAnnouncement: () => void
  showStarCard: (id: StarId) => void
  dismissStarCard: () => void
  openStarBook: () => void
  closeStarBook: () => void
  setPaused: (paused: boolean, auto?: boolean) => void
  togglePaused: () => void
}

export const useIslandStore = create<IslandState>((set, get) => ({
  // The island opens straight into play; the overview is one button away.
  mode: 'walk',
  place: null,
  tick: 0,
  here: null,
  found: [],
  ready: false,
  aquatic: 'Grounded',
  depthMeters: 0,
  depthZone: 'surface',
  oceanBiome: null,
  canReturnToIsland: false,
  returningToIsland: false,
  moved: useGameStore.getState().started,
  hopped: useGameStore.getState().started,
  announcement: null,
  starCard: null,
  starBookOpen: false,
  paused: false,
  autoPaused: false,

  visit: (place) => {
    input.dive = false
    input.diveToggle = false
    input.descend = false
    input.ascend = false
    input.surface = false
    set((s) => ({
      mode: 'look',
      place,
      tick: s.tick + 1,
      aquatic: 'Grounded',
      depthMeters: 0,
      depthZone: 'surface',
      oceanBiome: null,
      canReturnToIsland: false,
      returningToIsland: false,
    }))
  },
  walk: () => set((s) => ({ mode: 'walk', tick: s.tick + 1 })),
  arrive: (here) => set((s) => ({ here, found: here && !s.found.includes(here) ? [...s.found, here] : s.found })),
  setReady: () => set({ ready: true }),
  setAquatic: (aquatic) => {
    if (get().aquatic === aquatic) return
    set({ aquatic })
  },
  setDepth: (depthMeters, depthZone) => {
    const rounded = Math.max(0, Math.round(depthMeters))
    if (get().depthMeters === rounded && get().depthZone === depthZone) return
    set({ depthMeters: rounded, depthZone })
  },
  setOceanNav: (oceanBiome, canReturnToIsland) => {
    const cur = get()
    if (cur.oceanBiome === oceanBiome && cur.canReturnToIsland === canReturnToIsland) return
    set({ oceanBiome, canReturnToIsland })
  },
  requestReturnToIsland: () => {
    if (get().returningToIsland) return
    input.dive = false
    input.diveToggle = false
    input.descend = false
    input.ascend = false
    input.surface = false
    input.glide = false
    input.plungeUntil = 0
    input.boostUntil = 0
    set({ returningToIsland: true })
  },
  completeReturnToIsland: () => {
    set({
      returningToIsland: false,
      aquatic: 'Grounded',
      depthMeters: 0,
      depthZone: 'surface',
      oceanBiome: null,
      canReturnToIsland: false,
    })
  },
  setMoved: () => {
    if (get().moved) return
    set({ moved: true })
    useGameStore.getState().markStarted()
  },
  setHopped: () => {
    if (get().hopped) return
    set({ hopped: true })
  },
  announce: (announcement) => set({ announcement }),
  dismissAnnouncement: () => set({ announcement: null }),
  showStarCard: (starCard) => set({ starCard, starBookOpen: false }),
  dismissStarCard: () => set({ starCard: null }),
  openStarBook: () => set({ starBookOpen: true, starCard: null }),
  closeStarBook: () => set({ starBookOpen: false }),
  setPaused: (paused, auto = false) => {
    if (paused) {
      // Never leave a finger/key held down across a pause.
      input.keys.clear()
      input.stick.x = 0
      input.stick.y = 0
      input.hop = false
      input.dive = false
      input.diveToggle = false
      input.descend = false
      input.ascend = false
      input.surface = false
      input.glide = false
      input.plungeUntil = 0
      input.boostUntil = 0
      input.feed = false
      input.act = false
    }
    set({ paused, autoPaused: paused && auto })
  },
  togglePaused: () => get().setPaused(!get().paused),
}))

export const allFound = (found: ZoneId[]) => found.length === ZONES.length

/** Written by keyboard and thumb stick, read every frame. */
export const input = {
  keys: new Set<string>(),
  stick: { x: 0, y: 0 },
  hop: false,
  dive: false,
  diveToggle: false,
  descend: false,
  ascend: false,
  surface: false,
  /** True while holding the mobile Glide Boost button. */
  glide: false,
  /** Timestamp (performance.now()) until which a quick surface Dive tap gently plunges Mochi under. */
  plungeUntil: 0,
  /** Timestamp (performance.now()) until which an underwater Slipstream Ring or Glide tap boosts Mochi. */
  boostUntil: 0,
  feed: false,
  act: false,
}

/** Mochi's live position for the map, outfits and particles, without going through React. */
export const live = {
  x: 0,
  y: 0,
  z: 33,
  heading: Math.PI,
  camYaw: 0,
  bx: 32.4,
  by: 1.5,
  bz: 26.4,
  /** Mochiko's live position (updated by Her each frame). */
  hx: 0.9,
  hy: 10.35,
  hz: -2.7,
  hHeading: 0,
  listeners: new Set<() => void>(),
}

if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __island: useIslandStore, __input: input, __live: live })
