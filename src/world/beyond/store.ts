import { create } from 'zustand'
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware'
import { ENVIRONMENTS, type EnvironmentId } from './environments'
import { REGIONS, type RegionId } from './regions'
import { createJournal, record, type Journal, type JournalInput } from './journal'
import type { Weather } from './time'

const BEYOND_KEY = 'mochi-beyond'

const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name)
    } catch {
      return null
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value)
    } catch {
      /* storage unavailable: keep playing without persistence */
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name)
    } catch {
      /* ignore */
    }
  },
}

export interface BeyondState {
  /** The movement/lighting environment Mochi is currently in. */
  environment: EnvironmentId
  /** The region the player is exploring (drives streaming + the journal map). */
  region: RegionId
  /** Fraction of a day, 0 = midnight. */
  time01: number
  weather: Weather
  journal: Journal
  discoveredRegions: RegionId[]
  /** Bumped on every dive so the scene controller can re-seed Mochi at the surface. */
  diveNonce: number
  /** Dive into the pond: the garden becomes the Hidden Blue. */
  dive: () => void
  /** Return to the surface. */
  surface: () => void
  setEnvironment: (e: EnvironmentId) => void
  setRegion: (r: RegionId) => void
  setTime01: (t: number) => void
  advanceTime: (dt: number) => void
  setWeather: (w: Weather) => void
  discover: (d: JournalInput) => void
  markRegion: (r: RegionId) => void
  reset: () => void
}

export const useBeyondStore = create<BeyondState>()(
  persist(
    (set, get) => ({
      environment: 'garden',
      region: 'garden',
      time01: 0.3,
      weather: 'clear',
      journal: createJournal(),
      discoveredRegions: ['garden'],
      diveNonce: 0,
      dive: () => {
        const cur = get()
        const discovered: RegionId[] = cur.discoveredRegions.includes('hiddenBlue')
          ? cur.discoveredRegions
          : [...cur.discoveredRegions, 'hiddenBlue']
        set((s) => ({ environment: 'underwater', region: 'hiddenBlue', discoveredRegions: discovered, diveNonce: s.diveNonce + 1 }))
        get().discover({
          kind: 'place',
          id: 'hiddenBlue',
          name: 'The Hidden Blue',
          note: 'A pond is never just a pond — dive in and the garden becomes an ocean.',
          at: [28.4, -8, -9],
        })
      },
      surface: () => set({ environment: 'garden', region: 'garden' }),
      setEnvironment: (e) => set({ environment: e }),
      setRegion: (r) =>
        set((s) => ({
          region: r,
          environment: REGIONS[r].environment,
          discoveredRegions: s.discoveredRegions.includes(r)
            ? s.discoveredRegions
            : [...s.discoveredRegions, r],
        })),
      setTime01: (t) => set({ time01: ((t % 1) + 1) % 1 }),
      advanceTime: (dt) => set({ time01: (((get().time01 + dt) % 1) + 1) % 1 }),
      setWeather: (w) => set({ weather: w }),
      discover: (d) => set((s) => ({ journal: record(s.journal, d) })),
      markRegion: (r) =>
        set((s) => (s.discoveredRegions.includes(r) ? s : { discoveredRegions: [...s.discoveredRegions, r] })),
      reset: () =>
        set({
          environment: 'garden',
          region: 'garden',
          time01: 0.3,
          weather: 'clear',
          journal: createJournal(),
          discoveredRegions: ['garden'],
        }),
    }),
    {
      name: BEYOND_KEY,
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      // Normalize older/corrupt saves instead of trusting their shape blindly.
      migrate: (persisted) => {
        const p = (persisted ?? {}) as Record<string, unknown>
        const regions = Array.isArray(p.discoveredRegions)
          ? p.discoveredRegions.filter((r): r is RegionId => typeof r === 'string' && r in REGIONS)
          : []
        const j = p.journal as Journal | undefined
        return {
          time01: typeof p.time01 === 'number' && Number.isFinite(p.time01) ? (((p.time01 % 1) + 1) % 1) : 0.3,
          weather: p.weather === 'rain' ? 'rain' : 'clear',
          journal: j && typeof j === 'object' && j.entries && typeof j.entries === 'object' ? j : createJournal(),
          discoveredRegions: regions.length ? regions : (['garden'] as RegionId[]),
        }
      },
      partialize: (s) => ({
        time01: s.time01,
        weather: s.weather,
        journal: s.journal,
        discoveredRegions: s.discoveredRegions,
      }),
    },
  ),
)

if (import.meta.env.DEV && typeof window !== 'undefined') {
  Object.assign(window, {
    __beyond: {
      getState: () => useBeyondStore.getState(),
      dive: () => useBeyondStore.getState().dive(),
      surface: () => useBeyondStore.getState().surface(),
      setTime01: (t: number) => useBeyondStore.getState().setTime01(t),
      setWeather: (w: Weather) => useBeyondStore.getState().setWeather(w),
      discover: (d: JournalInput) => useBeyondStore.getState().discover(d),
      journal: () => useBeyondStore.getState().journal,
      environments: ENVIRONMENTS,
      regions: REGIONS,
    },
  })
}
