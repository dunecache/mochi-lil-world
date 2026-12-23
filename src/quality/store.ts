import { create } from 'zustand'
import {
  EMPTY_STATS,
  PROFILES,
  QualityGovernor,
  detectInitialLevel,
  deviceSignals,
  readSafeMode,
  type PerfStats,
  type QualityLevel,
  type QualityProfile,
} from './manager'

export type QualityMode = 'auto' | QualityLevel

const STORAGE_KEY = 'mochi-quality'

function storedMode(): QualityMode | null {
  try {
    const v = localStorage.getItem(STORAGE_KEY)
    return v === 'auto' || v === 'low' || v === 'medium' || v === 'high' ? v : null
  } catch {
    return null
  }
}

const governor = new QualityGovernor(detectInitialLevel(deviceSignals()))

interface QualityState {
  mode: QualityMode
  /** Effective level after detection/governor/manual choice. */
  level: QualityLevel
  profile: QualityProfile
  stats: PerfStats
  setMode: (mode: QualityMode) => void
  /** Called by the in-canvas probe with each frame; stats publish is throttled inside. */
  sampleFrame: (frameMs: number, now: number, drawCalls: number, triangles: number, loadedRegions: number) => void
}

let lastPublish = 0
let frames = 0
let frameMsAccum = 0

export const useQualityStore = create<QualityState>((set, get) => {
  // Safe mode (set after a startup/context failure) always wins for this load:
  // lowest level, and the governor stays manual so it cannot climb back up.
  const safe = readSafeMode(globalThis as unknown as Parameters<typeof readSafeMode>[0])
  const saved = safe ? 'low' : storedMode()
  const initialLevel: QualityLevel = saved && saved !== 'auto' ? saved : governor.level
  if (saved && saved !== 'auto') governor.force(initialLevel)
  return {
    mode: saved ?? 'auto',
    level: initialLevel,
    profile: PROFILES[initialLevel],
    stats: { ...EMPTY_STATS, level: initialLevel },
    setMode: (mode) => {
      try {
        localStorage.setItem(STORAGE_KEY, mode)
      } catch {
        /* private mode: choice lasts for the session only */
      }
      if (mode !== 'auto') governor.force(mode, performance.now())
      set({ mode, level: governor.level, profile: PROFILES[governor.level] })
    },
    sampleFrame: (frameMs, now, drawCalls, triangles, loadedRegions) => {
      frames++
      frameMsAccum += Math.min(frameMs, 100)
      let changed: QualityLevel | null = null
      if (get().mode === 'auto') changed = governor.sample(frameMs, now)
      if (now - lastPublish < 500 && !changed) return
      lastPublish = now
      const avgMs = frames > 0 ? frameMsAccum / frames : frameMs
      frames = 0
      frameMsAccum = 0
      const level = governor.level
      set({
        level,
        profile: PROFILES[level],
        stats: {
          fps: Math.round(1000 / Math.max(avgMs, 0.01)),
          frameMs: Math.round(avgMs * 10) / 10,
          drawCalls,
          triangles,
          level,
          loadedRegions,
        },
      })
    },
  }
})
