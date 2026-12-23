import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { FaceIcon } from '../components/icons'
import { clearSafeMode, markSafeMode, probeWebGL2, readSafeMode } from '../quality/manager'
import IslandScene from './IslandScene'
import { IslandUI } from './IslandUI'
import { useIslandStore } from './useIslandStore'
import { getWorld } from './world'

/** Signs are painted with Fredoka, so the font has to arrive before the island is grown. */
const fonts = () => Promise.race([document.fonts.load('600 48px Fredoka'), new Promise((r) => setTimeout(r, 2500))])

const errorText = (error: unknown) => (error instanceof Error ? error.message : String(error))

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

function SceneFallback({ message, safe, onSafeMode, onRetry }: { message: string; safe: boolean; onSafeMode: () => void; onRetry: () => void }) {
  return (
    <div role="alert" className="fixed inset-0 grid place-items-center bg-[#c6e9f4] p-4">
      <div className="panel max-w-sm p-6 text-center">
        <FaceIcon mood="Sleepy" className="mx-auto w-16" />
        <h1 className="pt-3 font-display text-xl font-semibold">Mochi’s island couldn’t start</h1>
        <p className="pt-1.5 text-[14px] leading-snug text-cocoa-soft">
          {safe
            ? 'Lightweight mode already ran out of graphics memory or the browser blocked 3D. Closing other tabs can help — then try again.'
            : 'This device may be out of graphics memory for the full island. Lightweight mode uses a smaller, simpler island that most phones can handle.'}
        </p>
        <p className="pt-2 break-words text-[12px] leading-snug text-cocoa-soft/80">{message}</p>
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          {!safe && (
            <button type="button" onClick={onSafeMode} className="coral-btn px-5 py-2.5 font-display text-[16px] font-semibold">
              Try lightweight mode
            </button>
          )}
          <button
            type="button"
            onClick={onRetry}
            className="key px-5 py-2.5 font-display text-[16px] font-semibold"
          >
            Try again
          </button>
        </div>
      </div>
    </div>
  )
}

const SAFE_TRIED_KEY = 'mochi-safe-tried'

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
  const [failure, setFailure] = useState<string | null>(null)
  const safe = readSafeMode(globalThis)
  const onFail = useCallback((error: unknown) => {
    if (autoSafeReload()) return
    setFailure(errorText(error) || '3D graphics could not start.')
  }, [])
  const onLost = useCallback(() => {
    if (autoSafeReload()) return
    setFailure('The browser lost the 3D graphics context (often out of memory or a closed GPU process).')
  }, [])
  const onSafeMode = useCallback(() => {
    markSafeMode(globalThis)
    const url = new URL(window.location.href)
    url.searchParams.set('safe', '1')
    window.location.assign(url.toString())
  }, [])
  const onRetry = useCallback(() => {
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
  useEffect(() => {
    let live = true
    document.title = "Mochi's Little World"
    // Probe first, with a throwaway context we release immediately, so a
    // browser/frame without WebGL 2 gets a specific message — not a crash
    // halfway through mounting the real canvas.
    if (!probeWebGL2()) {
      setFailure('This browser or frame does not offer WebGL 2, which the island needs. Try a recent Chrome, Edge, Firefox or Safari with hardware acceleration on.')
      return
    }
    void fonts().then(() => {
      // Two frames, so the loading card is on screen before the heavy second.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!live) return
          try {
            getWorld()
          } catch (error) {
            console.error(error)
            setFailure(errorText(error))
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
  if (failure) return <SceneFallback message={failure} safe={safe} onSafeMode={onSafeMode} onRetry={onRetry} />
  return (
    <>
      <div className="fixed inset-0 bg-[#c6e9f4]" />
      <div className="fixed inset-0">
        {grown && (
          <SceneBoundary onFail={onFail}>
            <IslandScene onLost={onLost} />
          </SceneBoundary>
        )}
      </div>
      <IslandUI grown={grown} />
    </>
  )
}
