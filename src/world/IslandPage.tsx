import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { FaceIcon } from '../components/icons'
import { WebGL2UnavailableError, clearSafeMode, markSafeMode, readSafeMode } from '../quality/manager'
import IslandScene from './IslandScene'
import { IslandUI } from './IslandUI'
import { useIslandStore } from './useIslandStore'
import { getWorld } from './world'

/** Signs are painted with Fredoka, so the font has to arrive before the island is grown. */
const fonts = () => Promise.race([document.fonts.load('600 48px Fredoka'), new Promise((r) => setTimeout(r, 2500))])

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

function isEmbeddedFrame(): boolean {
  try {
    return typeof window !== 'undefined' && window.self !== window.top
  } catch {
    return true
  }
}

type FailureState = {
  kind: 'no-webgl2' | 'memory' | 'blocked'
  message: string
  /** When Chromium's post-context-loss WebGL cooldown expires. */
  retryAt?: number
}

class SceneBoundary extends Component<{ onFail: (error: unknown) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(error)
    this.props.onFail(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function SceneFallback({
  failure,
  safe,
  onSafeMode,
  onRetry,
}: {
  failure: FailureState
  safe: boolean
  onSafeMode: () => void
  onRetry: () => void
}) {
  const noWebGL2 = failure.kind === 'no-webgl2'
  const blocked = failure.kind === 'blocked'
  const framed = noWebGL2 && isEmbeddedFrame()
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!blocked || !failure.retryAt) return
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [blocked, failure.retryAt])
  const secondsLeft = blocked && failure.retryAt ? Math.max(0, Math.ceil((failure.retryAt - now) / 1000)) : 0
  const countdown = `${Math.floor(secondsLeft / 60)}:${String(secondsLeft % 60).padStart(2, '0')}`
  const bodyCopy = blocked
    ? 'The browser paused 3D for a moment after a graphics reset. This usually clears within about 2 minutes — Mochi will retry automatically. Refreshing from the browser’s reload button can also help.'
    : noWebGL2
      ? framed
        ? 'This embedded preview frame did not allow WebGL 2, which Mochi’s 3D island needs. Opening the island in its own browser tab usually fixes this right away.'
        : 'This browser couldn’t start a WebGL 2 3D context. Turning on hardware acceleration, closing other tabs, or using a recent Chrome, Edge, Firefox, or Safari usually fixes it.'
      : safe
        ? 'Lightweight mode already ran out of graphics memory or the browser blocked 3D. Closing other tabs can help — then try again.'
        : 'This device may be out of graphics memory for the full island. Lightweight mode uses a smaller, simpler island that most phones can handle.'
  return (
    <div role="alert" className="fixed inset-0 grid place-items-center bg-[#c6e9f4] p-4">
      <div className="panel max-w-sm p-6 text-center">
        <FaceIcon mood="Sleepy" className="mx-auto w-16" />
        <h1 className="pt-3 font-display text-xl font-semibold">
          {blocked ? 'Mochi’s island is taking a breather' : 'Mochi’s island couldn’t start'}
        </h1>
        <p className="pt-1.5 text-[14px] leading-snug text-cocoa-soft">{bodyCopy}</p>
        {blocked && failure.retryAt && (
          <p className="pt-2 font-display text-[14px] font-semibold text-cocoa">
            Retrying in {countdown}
          </p>
        )}
        <p className="pt-2 break-words text-[12px] leading-snug text-cocoa-soft/80">{failure.message}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {framed && typeof window !== 'undefined' && (
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="coral-btn px-5 py-2.5 font-display text-[16px] font-semibold"
            >
              Open in a new tab
            </a>
          )}
          {!noWebGL2 && !blocked && !safe && (
            <button type="button" onClick={onSafeMode} className="coral-btn px-5 py-2.5 font-display text-[16px] font-semibold">
              Try lightweight mode
            </button>
          )}
          <button type="button" onClick={onRetry} className="key px-5 py-2.5 font-display text-[16px] font-semibold">
            {blocked ? 'Try again now' : 'Try again'}
          </button>
        </div>
      </div>
    </div>
  )
}

const SAFE_TRIED_KEY = 'mochi-safe-tried'
const GPU_BLOCK_KEY = 'mochi-gpu-blocked-until'
/** Small buffer past Chromium's 2-minute domain cooldown before retrying. */
const GPU_BLOCK_BUFFER_MS = 3_000

function storedGpuBlockedUntil(): number {
  try {
    const value = Number(sessionStorage.getItem(GPU_BLOCK_KEY))
    return Number.isFinite(value) && value > 0 ? value : 0
  } catch {
    return 0
  }
}

function markGpuBlocked(retryAfterMs: number): number {
  const now = Date.now()
  const existing = storedGpuBlockedUntil()
  if (existing > now) return existing
  const until = now + retryAfterMs + GPU_BLOCK_BUFFER_MS
  try {
    sessionStorage.setItem(GPU_BLOCK_KEY, String(until))
  } catch {
    /* storage blocked */
  }
  return until
}

function clearGpuBlockedMark() {
  try {
    sessionStorage.removeItem(GPU_BLOCK_KEY)
  } catch {
    /* storage blocked */
  }
}

/** Once per session: reload into lightweight mode instead of showing the error screen. */
function autoSafeReload(): boolean {
  try {
    if (readSafeMode(globalThis) || sessionStorage.getItem(SAFE_TRIED_KEY)) return false
    sessionStorage.setItem(SAFE_TRIED_KEY, '1')
  } catch {
    return false
  }
  markSafeMode(globalThis)
  const url = new URL(window.location.href)
  url.searchParams.set('safe', '1')
  window.location.assign(url.toString())
  return true
}

export default function IslandPage() {
  const [grown, setGrown] = useState(false)
  const [failure, setFailure] = useState<FailureState | null>(null)
  const safe = readSafeMode(globalThis)
  const onFail = useCallback((error: unknown) => {
    if (error instanceof WebGL2UnavailableError) {
      if (error.blocked) {
        // Chromium temporarily blocks WebGL for the domain after repeated GPU
        // context loss. Wait it out in-page instead of reloading into the block.
        setFailure({
          kind: 'blocked',
          message: error.message,
          retryAt: markGpuBlocked(error.retryAfterMs),
        })
        return
      }
      setFailure({ kind: 'no-webgl2', message: error.message })
      return
    }
    if (autoSafeReload()) return
    setFailure({ kind: 'memory', message: errorText(error) || '3D graphics could not start.' })
  }, [])
  const onLost = useCallback(() => {
    if (autoSafeReload()) return
    setFailure({
      kind: 'memory',
      message: 'The browser lost the 3D graphics context (often out of memory or a closed GPU process).',
    })
  }, [])
  const onSafeMode = useCallback(() => {
    markSafeMode(globalThis)
    const url = new URL(window.location.href)
    url.searchParams.set('safe', '1')
    window.location.assign(url.toString())
  }, [])
  const onRetry = useCallback((kind: FailureState['kind']) => {
    if (kind === 'blocked') {
      // The error screen unmounted the canvas, so clearing the failure mounts a
      // fresh Canvas/context without a script-driven page navigation.
      setFailure(null)
      return
    }
    clearSafeMode(globalThis)
    try {
      sessionStorage.removeItem(SAFE_TRIED_KEY)
    } catch {
      /* storage blocked */
    }
    const url = new URL(window.location.href)
    url.searchParams.delete('safe')
    window.location.assign(url.toString())
  }, [])
  const onStarted = useCallback(() => clearGpuBlockedMark(), [])
  useEffect(() => {
    if (!failure || failure.kind !== 'blocked' || !failure.retryAt) return
    const delay = Math.max(0, failure.retryAt - Date.now())
    const timer = window.setTimeout(() => setFailure(null), delay)
    return () => window.clearTimeout(timer)
  }, [failure])
  useEffect(() => {
    let live = true
    document.title = "Mochi's Little World"
    // Do NOT allocate and lose a throwaway WebGL 2 context before mounting the
    // real canvas: on mobile Chromium/WebView, calling loseContext() before the
    // main Canvas binds can trigger GPU context throttling or waste a context slot.
    // IslandScene acquires the single WebGL 2 context directly with progressive
    // fallback attribute tiers and surfaces WebGL2UnavailableError via SceneBoundary.
    void fonts().then(() => {
      // Two frames, so the loading card is on screen before the heavy second.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!live) return
          try {
            getWorld()
          } catch (error) {
            console.error(error)
            setFailure({ kind: 'memory', message: errorText(error) })
            return
          }
          setGrown(true)
        }),
      )
    })
    return () => {
      live = false
    }
  }, [])
  // Backgrounding the tab pauses the render loop (saves battery, stops input
  // leaking across the gap); returning resumes only if we paused it ourselves.
  useEffect(() => {
    const onVis = () => {
      const s = useIslandStore.getState()
      if (document.hidden) s.setPaused(true, true)
      else if (s.autoPaused) s.setPaused(false)
    }
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])
  if (failure)
    return (
      <SceneFallback
        failure={failure}
        safe={safe}
        onSafeMode={onSafeMode}
        onRetry={() => onRetry(failure.kind)}
      />
    )
  return (
    <>
      <div className="fixed inset-0 bg-[#c6e9f4]" />
      <div className="fixed inset-0">
        {grown && (
          <SceneBoundary onFail={onFail}>
            <IslandScene onLost={onLost} onStarted={onStarted} />
          </SceneBoundary>
        )}
      </div>
      <IslandUI grown={grown} />
    </>
  )
}
