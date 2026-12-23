import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { FaceIcon } from '../components/icons'
import IslandScene from './IslandScene'
import { IslandUI } from './IslandUI'
import { getWorld } from './world'

/** Signs are painted with Fredoka, so the font has to arrive before the island is grown. */
const fonts = () => Promise.race([document.fonts.load('600 48px Fredoka'), new Promise((r) => setTimeout(r, 2500))])

class SceneBoundary extends Component<
  { onFail: (error: unknown) => void; children: ReactNode },
  { failed: boolean; error: unknown }
> {
  state = { failed: false, error: null }
  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error }
  }
  componentDidCatch(error: unknown) {
    console.error(error)
    this.props.onFail(error)
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

function describeError(error: unknown): string {
  if (!error) return ''
  if (error instanceof Error) return error.message
  try {
    return String(error)
  } catch {
    return 'Unknown error'
  }
}

function webglAvailable(): boolean {
  try {
    if (!window.WebGLRenderingContext) return false
    const canvas = document.createElement('canvas')
    // three r188 only ever asks for WebGL 2, so that is what we probe for:
    // a WebGL-1-only renderer (some embedded previews) cannot run the island.
    const gl = canvas.getContext('webgl2')
    if (!gl) return false
    // Release the probe context straight away so it doesn't eat into the
    // browser's small budget of live WebGL contexts before three takes one.
    gl.getExtension('WEBGL_lose_context')?.loseContext()
    return true
  } catch {
    return false
  }
}

function SceneFallback({ detail }: { detail?: string }) {
  return (
    <div role="alert" className="fixed inset-0 grid place-items-center bg-[#c6e9f4] p-4">
      <div className="panel max-w-sm p-6 text-center">
        <FaceIcon mood="Sleepy" className="mx-auto w-16" />
        <h1 className="pt-3 font-display text-xl font-semibold">Mochi’s island couldn’t start</h1>
        <p className="pt-1.5 text-[14px] leading-snug text-cocoa-soft">
          This browser blocked or ran out of memory for 3D graphics. Close other tabs, then try again.
        </p>
        {detail ? (
          <p className="mt-3 break-words rounded-xl bg-cream/70 p-2 font-mono text-[12px] text-cocoa-soft">
            {detail}
          </p>
        ) : null}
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
  const [failDetail, setFailDetail] = useState('')
  const fail = useCallback((error?: unknown) => {
    setFailDetail(describeError(error) || 'WebGL context lost and could not be restored.')
    setFailed(true)
  }, [])
  const onLost = useCallback(() => fail(), [fail])
  useEffect(() => {
    let live = true
    document.title = "Mochi's Little World"
    void fonts().then(() => {
      // Two frames, so the loading card is on screen before the heavy second.
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          if (!live) return
          if (!webglAvailable()) {
            console.error('[mochi] No WebGL context available in this browser.')
            fail(
              new Error(
                'WebGL 2 is unavailable in this browser (blocked, hardware acceleration off, or a WebGL-1-only renderer). Mochi’s island needs WebGL 2.',
              ),
            )
            return
          }
          try {
            getWorld()
          } catch (error) {
            console.error(error)
            fail(error)
            return
          }
          setGrown(true)
        }),
      )
    })
    return () => {
      live = false
    }
  }, [fail])
  if (failed) return <SceneFallback detail={failDetail} />
  return (
    <>
      <div className="fixed inset-0 bg-[#c6e9f4]" />
      <div className="fixed inset-0">
        {grown && (
          <SceneBoundary onFail={fail}>
            <IslandScene onLost={onLost} />
          </SceneBoundary>
        )}
      </div>
      <IslandUI grown={grown} />
    </>
  )
}
