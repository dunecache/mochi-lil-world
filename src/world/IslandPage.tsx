import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { FaceIcon } from '../components/icons'
import IslandScene from './IslandScene'
import { IslandUI } from './IslandUI'
import { useIslandStore } from './useIslandStore'
import { getWorld } from './world'

/** Signs are painted with Fredoka, so the font has to arrive before the island is grown. */
const fonts = () => Promise.race([document.fonts.load('600 48px Fredoka'), new Promise((r) => setTimeout(r, 2500))])

class SceneBoundary extends Component<{ onFail: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error: unknown) {
    console.error(error)
    this.props.onFail()
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function SceneFallback() {
  return (
    <div role="alert" className="fixed inset-0 grid place-items-center bg-[#c6e9f4] p-4">
      <div className="panel max-w-sm p-6 text-center">
        <FaceIcon mood="Sleepy" className="mx-auto w-16" />
        <h1 className="pt-3 font-display text-xl font-semibold">Mochi’s island couldn’t start</h1>
        <p className="pt-1.5 text-[14px] leading-snug text-cocoa-soft">
          This browser blocked or ran out of memory for 3D graphics. Close other tabs, then try again.
        </p>
        <button
          type="button"
          onClick={() => window.location.reload()}
          className="key mt-4 px-5 py-2.5 font-display text-[16px] font-semibold"
        >
          Try again
        </button>
      </div>
    </div>
  )
}

export default function IslandPage() {
  const [grown, setGrown] = useState(false)
  const [failed, setFailed] = useState(false)
  const onLost = useCallback(() => setFailed(true), [])
  useEffect(() => {
    let live = true
    document.title = "Mochi's Little World"
    void fonts().then(() => {
      // Two frames, so the loading card is on screen before the heavy second.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!live) return
          try {
            getWorld()
          } catch (error) {
            console.error(error)
            setFailed(true)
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
  if (failed) return <SceneFallback />
  return (
    <>
      <div className="fixed inset-0 bg-[#c6e9f4]" />
      <div className="fixed inset-0">
        {grown && (
          <SceneBoundary onFail={onLost}>
            <IslandScene onLost={onLost} />
          </SceneBoundary>
        )}
      </div>
      <IslandUI grown={grown} />
    </>
  )
}
