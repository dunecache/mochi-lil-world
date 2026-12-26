/**
 * Adaptive quality: pure, renderer-free logic so it can be unit-tested without a GPU.
 *
 * The governor watches an exponential moving average of frame time plus a
 * sustained-good-performance counter. It steps down after a window of slow
 * frames, steps up only after several consecutive good windows, and enforces
 * a cooldown after every change — so quality cannot oscillate frame to frame.
 */

export type QualityLevel = 'low' | 'medium' | 'high'

export interface QualityProfile {
  level: QualityLevel
  /** [min, max] device-pixel-ratio range handed to the renderer. */
  dpr: readonly [number, number]
  /** Real-time shadows from the sun. Off on low: baked-looking clay shading still reads well. */
  shadows: boolean
  /** Shadow map resolution (only used when shadows are on). */
  shadowMapSize: number
  /** Bloom post-processing (desktop/high only; never on touch devices). */
  bloom: boolean
  /** How far grass tufts stay drawn, in world units. */
  tuftDistance: number
  /** Ambient pollen particles. */
  pollen: boolean
  /** Fog far-plane distance (view distance proxy). */
  fogFar: number
}

export const PROFILES: Record<QualityLevel, QualityProfile> = {
  low: { level: 'low', dpr: [0.6, 0.9], shadows: false, shadowMapSize: 1024, bloom: false, tuftDistance: 40, pollen: false, fogFar: 240 },
  medium: { level: 'medium', dpr: [0.8, 1.35], shadows: true, shadowMapSize: 1024, bloom: false, tuftDistance: 60, pollen: true, fogFar: 320 },
  high: { level: 'high', dpr: [1, 2], shadows: true, shadowMapSize: 2048, bloom: true, tuftDistance: 80, pollen: true, fogFar: 420 },
}

export const LEVEL_ORDER: QualityLevel[] = ['low', 'medium', 'high']

export interface DeviceSignals {
  coarsePointer: boolean
  maxTouchPoints: number
  /** navigator.deviceMemory (GB), when the browser exposes it. */
  deviceMemoryGb?: number
  hardwareConcurrency?: number
  devicePixelRatio: number
  /** Running inside a preview iframe, which often has a tighter GPU budget. */
  embeddedFrame?: boolean
}

function inEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top
  } catch {
    return true
  }
}

export function deviceSignals(): DeviceSignals {
  if (typeof window === 'undefined') return { coarsePointer: false, maxTouchPoints: 0, devicePixelRatio: 1, embeddedFrame: false }
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    maxTouchPoints: nav.maxTouchPoints ?? 0,
    deviceMemoryGb: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
    devicePixelRatio: window.devicePixelRatio || 1,
    embeddedFrame: inEmbeddedFrame(),
  }
}

/**
 * Starting level from capability signals only — never from user-agent sniffing,
 * which says nothing about the GPU. The governor corrects this within seconds
 * of real frame times arriving.
 */
export function detectInitialLevel(s: DeviceSignals): QualityLevel {
  const mem = s.deviceMemoryGb
  const cores = s.hardwareConcurrency
  const touchy = s.coarsePointer || s.maxTouchPoints > 0
  // Weak signals: few cores, little RAM, or a dense screen behind a touch pointer.
  const weak = (cores !== undefined && cores <= 4) || (mem !== undefined && mem <= 3)
  const strong = cores !== undefined && cores >= 8 && (mem === undefined || mem >= 6)
  // Embedded previews share a GPU with the host page; start light and let the
  // governor climb once real frame times prove there is headroom.
  if (s.embeddedFrame) return 'low'
  if (touchy && (weak || (mem !== undefined && mem <= 4))) return 'low'
  if (!touchy && strong) return 'high'
  if (!touchy && cores !== undefined && cores >= 6) return 'high'
  return 'medium'
}

const DOWNGRADE_MS = 26 // EMA above this (≈ <38 fps sustained) -> step down
const UPGRADE_MS = 13.5 // EMA below this (≈ >74 fps sustained) -> may step up
const WINDOW_MS = 2000 // evaluate at most this often
const MIN_SAMPLES = 90
const COOLDOWN_MS = 6000 // never change twice within this
const UPGRADE_STREAK = 3 // consecutive good windows before stepping up

export class QualityGovernor {
  level: QualityLevel
  emaMs = 16.7
  samples = 0
  goodStreak = 0
  lastChangeAt = 0
  lastEvaluateAt = 0

  constructor(initial: QualityLevel = 'medium') {
    this.level = initial
  }

  /** Feed one rendered frame. Returns the new level when it changes, else null. */
  sample(frameMs: number, now: number): QualityLevel | null {
    if (!Number.isFinite(frameMs) || frameMs <= 0) return null
    // Clamp spikes (tab-switch hitches) so one stall cannot tank quality.
    const clamped = Math.min(frameMs, 100)
    this.emaMs += (clamped - this.emaMs) * 0.06
    this.samples++
    if (now - this.lastEvaluateAt < WINDOW_MS || this.samples < MIN_SAMPLES) return null
    this.lastEvaluateAt = now
    this.samples = 0

    const idx = LEVEL_ORDER.indexOf(this.level)
    if (this.emaMs > DOWNGRADE_MS && idx > 0 && now - this.lastChangeAt >= COOLDOWN_MS) {
      this.level = LEVEL_ORDER[idx - 1]
      this.lastChangeAt = now
      this.goodStreak = 0
      return this.level
    }
    if (this.emaMs < UPGRADE_MS) this.goodStreak++
    else this.goodStreak = 0
    if (this.goodStreak >= UPGRADE_STREAK && idx < LEVEL_ORDER.length - 1 && now - this.lastChangeAt >= COOLDOWN_MS) {
      this.level = LEVEL_ORDER[idx + 1]
      this.lastChangeAt = now
      this.goodStreak = 0
      return this.level
    }
    return null
  }

  /** Manual override: jump straight to a level and reset the adaptation history. */
  force(level: QualityLevel, now = 0) {
    this.level = level
    this.lastChangeAt = now
    this.lastEvaluateAt = now
    this.goodStreak = 0
    this.samples = 0
  }
}

export interface PerfStats {
  fps: number
  frameMs: number
  drawCalls: number
  triangles: number
  level: QualityLevel
  loadedRegions: number
}

export const EMPTY_STATS: PerfStats = { fps: 0, frameMs: 0, drawCalls: 0, triangles: 0, level: 'medium', loadedRegions: 0 }

// ---------------------------------------------------------------------------
// Safe mode: one-shot recovery when 3D startup fails (context loss, GPU OOM).
// Requested via ?safe=1 (survives the reload that applies it) and remembered
// in sessionStorage so a failing loop cannot reload forever.
// ---------------------------------------------------------------------------

export interface SafeModeEnv {
  location?: { search: string }
  sessionStorage?: { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void; removeItem: (k: string) => void } | null
}

export const SAFE_MODE_KEY = 'mochi-safe-mode'

export function readSafeMode(env: SafeModeEnv): boolean {
  try {
    if (env.location && new URLSearchParams(env.location.search).get('safe') === '1') return true
  } catch {
    /* malformed URL: fall through to storage */
  }
  try {
    return env.sessionStorage?.getItem(SAFE_MODE_KEY) === '1'
  } catch {
    return false
  }
}

export function markSafeMode(env: SafeModeEnv): void {
  try {
    env.sessionStorage?.setItem(SAFE_MODE_KEY, '1')
  } catch {
    /* storage blocked: the ?safe=1 parameter still carries this load */
  }
}

export function clearSafeMode(env: SafeModeEnv): void {
  try {
    env.sessionStorage?.removeItem(SAFE_MODE_KEY)
  } catch {
    /* nothing to clear */
  }
}

/** How long Chromium keeps a domain blocked after repeated GPU context losses. */
export const GPU_BLOCK_RETRY_MS = 120_000

/** True when Chromium's domain blocklist is refusing new WebGL contexts. */
export function isGpuContextBlockedStatus(status: string | null | undefined): boolean {
  return Boolean(status && /caused context loss and was blocked/i.test(status))
}

export class WebGL2UnavailableError extends Error {
  readonly kind = 'no-webgl2' as const
  readonly statusMessage: string | null
  readonly hasWebGL1: boolean
  /** Temporary Chromium cooldown after repeated GPU/context loss, not missing WebGL 2. */
  readonly blocked: boolean
  readonly retryAfterMs: number

  constructor(options: { statusMessage?: string | null; hasWebGL1?: boolean } = {}) {
    const status = options.statusMessage?.trim() || null
    const hasWebGL1 = Boolean(options.hasWebGL1)
    const detail = status
      ? `Browser details: ${status}`
      : hasWebGL1
        ? 'This browser exposes WebGL 1 only; Mochi’s 3D island requires WebGL 2.'
        : 'No WebGL 2 context was returned by this browser or embedded frame.'
    super(detail)
    this.name = 'WebGL2UnavailableError'
    this.statusMessage = status
    this.hasWebGL1 = hasWebGL1
    this.blocked = isGpuContextBlockedStatus(status)
    this.retryAfterMs = this.blocked ? GPU_BLOCK_RETRY_MS : 0
  }
}

const WEBGL2_ATTEMPTS: readonly (readonly [string, WebGLContextAttributes | undefined])[] = [
  ['webgl2', { alpha: false, depth: true, stencil: false, antialias: false, powerPreference: 'default', failIfMajorPerformanceCaveat: false }],
  ['webgl2', { alpha: false, depth: true, stencil: false, antialias: false, powerPreference: 'low-power', failIfMajorPerformanceCaveat: false }],
  ['webgl2', { failIfMajorPerformanceCaveat: false }],
  ['webgl2', undefined],
  ['experimental-webgl2', undefined],
]

/**
 * Acquire a WebGL 2 context directly on the target canvas without ever creating
 * and force-losing a throwaway probe context first. Tries progressively simpler
 * attribute sets so quirky mobile GPUs/WebViews still bind cleanly, and captures
 * `webglcontextcreationerror` status details if every attempt fails.
 */
export function acquireWebGL2Context(canvas: HTMLCanvasElement): WebGL2RenderingContext {
  let statusMessage: string | null = null
  const onCreationError = (ev: Event) => {
    const msg = (ev as Event & { statusMessage?: string }).statusMessage
    if (typeof msg === 'string' && msg.trim()) statusMessage = msg.trim()
  }
  const hasEvents = typeof canvas.addEventListener === 'function' && typeof canvas.removeEventListener === 'function'
  if (hasEvents) canvas.addEventListener('webglcontextcreationerror', onCreationError)
  try {
    for (const [name, attrs] of WEBGL2_ATTEMPTS) {
      try {
        const ctx = (attrs ? canvas.getContext(name, attrs) : canvas.getContext(name)) as WebGL2RenderingContext | null
        if (ctx) return ctx
      } catch {
        /* try next fallback tier */
      }
    }
  } finally {
    if (hasEvents) canvas.removeEventListener('webglcontextcreationerror', onCreationError)
  }

  // Chromium's context-loss blocklist refuses every new context for a couple
  // of minutes. Don't probe/lose another context while blocked; the caller
  // handles this as a temporary wait instead of a missing-WebGL error.
  if (isGpuContextBlockedStatus(statusMessage)) {
    throw new WebGL2UnavailableError({ statusMessage, hasWebGL1: false })
  }

  let hasWebGL1 = false
  try {
    const probe = typeof document !== 'undefined' ? document.createElement('canvas') : null
    if (probe) {
      const gl1 = (probe.getContext('webgl') ?? probe.getContext('experimental-webgl')) as WebGLRenderingContext | null
      if (gl1) hasWebGL1 = true
    }
  } catch {
    /* ignore */
  }
  throw new WebGL2UnavailableError({ statusMessage, hasWebGL1 })
}

/** True when a throwaway WebGL 2 context can be created (released immediately). */
export function probeWebGL2(makeCanvas: () => HTMLCanvasElement | null = () => (typeof document === 'undefined' ? null : document.createElement('canvas'))): boolean {
  try {
    const canvas = makeCanvas()
    if (!canvas) return false
    const gl =
      (canvas.getContext('webgl2', { failIfMajorPerformanceCaveat: false }) as WebGL2RenderingContext | null) ??
      (canvas.getContext('webgl2') as WebGL2RenderingContext | null)
    if (!gl) return false
    try {
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    } catch {
      /* ignore */
    }
    return true
  } catch {
    return false
  }
}
