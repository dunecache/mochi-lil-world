import { Component, useCallback, useEffect, useState, type ReactNode } from 'react'
import { FaceIcon } from '../components/icons'
import IslandScene from './IslandScene'
import { IslandUI } from './IslandUI'
import { getWorld } from './world'
import { isSoftwareRenderer, primeGLCaps, readRenderer } from './glcaps'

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

interface WebglProbe {
  supported: boolean
  /** True when only WebGL 1 is available (three r162 falls back to it). */
  webgl1Only: boolean
  renderer: string | null
  message: string
}

const WEBGL_ATTRS: WebGLContextAttributes = {
  antialias: false,
  powerPreference: 'default',
  failIfMajorPerformanceCaveat: false,
}

/**
 * three r162 (pinned in package.json — the last release with WebGL 1 support)
 * asks for WebGL 2 first and falls back to WebGL 1, so we probe the same way:
 * prefer WebGL 2, accept WebGL 1-only environments (embedded previews,
 * Obscura's preview build) and let the scene's light pipeline handle them.
 * Context creation can also fail transiently while a GPU process is
 * starting, so retry a couple of times with the same attributes the real
 * canvas will use. Each probe context is released immediately so it doesn't
 * eat into the browser's small budget of live WebGL contexts.
 */
async function probeWebgl(): Promise<WebglProbe> {
  if (!window.WebGLRenderingContext) {
    return {
      supported: false,
      webgl1Only: false,
      renderer: null,
      message: 'This browser exposes no WebGL at all. Mochi’s island needs WebGL (1 or 2).',
    }
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const canvas = document.createElement('canvas')
      const gl2 = canvas.getContext('webgl2', WEBGL_ATTRS)
      if (gl2) {
        const renderer = readRenderer(gl2)
        gl2.getExtension('WEBGL_lose_context')?.loseContext()
        primeGLCaps({ supported: true, webgl2: true, webgl1Only: false, software: isSoftwareRenderer(renderer), renderer })
        return { supported: true, webgl1Only: false, renderer, message: '' }
      }
      const gl1 = canvas.getContext('webgl', WEBGL_ATTRS)
      if (gl1) {
        const renderer = readRenderer(gl1)
        gl1.getExtension('WEBGL_lose_context')?.loseContext()
        primeGLCaps({ supported: true, webgl2: false, webgl1Only: true, software: isSoftwareRenderer(renderer), renderer })
        return { supported: true, webgl1Only: true, renderer, message: '' }
      }
    } catch {
      /* retry below */
    }
    if (attempt < 2) await new Promise((r) => setTimeout(r, 250))
  }
  return {
    supported: false,
    webgl1Only: false,
    renderer: null,
    message:
      'WebGL is unavailable in this browser (blocked, hardware acceleration off, or the GPU process failed to start). Mochi’s island needs WebGL.',
  }
}

function SceneFallback({
  detail,
  webglMissing = false,
  onTryAnyway,
}: {
  detail?: string
  webglMissing?: boolean
  onTryAnyway?: () => void
}) {
  const [copied, setCopied] = useState(false)
  const diagnostics = [
    'Mochi’s island could not start.',
    detail ? `Detail: ${detail}` : '',
    `WebGL: ${webglMissing ? 'unavailable' : 'unknown'}`,
    `User agent: ${navigator.userAgent}`,
  ]
    .filter(Boolean)
    .join('\n')
  const copyDetails = async () => {
    try {
      await navigator.clipboard.writeText(diagnostics)
      setCopied(true)
    } catch {
      setCopied(false)
    }
  }
  return (
    <div role="alert" className="fixed inset-0 grid place-items-center overflow-y-auto bg-[#c6e9f4] p-4">
      <div className="panel max-w-sm p-6 text-center">
        <FaceIcon mood="Sleepy" className="mx-auto w-16" />
        <h1 className="pt-3 font-display text-xl font-semibold">Mochi’s island couldn’t start</h1>
        <p className="pt-1.5 text-[14px] leading-snug text-cocoa-soft">
          {webglMissing
            ? 'This browser or embedded preview is not providing a WebGL graphics context, which the 3D island needs.'
            : 'The 3D island ran into a problem while starting. The technical detail below says what failed.'}
        </p>
        {webglMissing ? (
          <ul className="mx-auto mt-3 max-w-xs list-disc space-y-1 pl-5 text-left text-[13px] leading-snug text-cocoa-soft">
            <li>
              Turn on <strong>hardware acceleration</strong> in your browser settings (often under
              System), restart the browser, then try again.
            </li>
            <li>Open this page directly in a current Chrome, Edge, Firefox or Safari instead of an embedded or in-app preview.</li>
            <li>Update the browser and operating system, and close GPU-heavy tabs or apps.</li>
          </ul>
        ) : null}
        {detail ? (
          <p className="mt-3 break-words rounded-xl bg-cream/70 p-2 font-mono text-[12px] text-cocoa-soft">
            {detail}
          </p>
        ) : null}
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="key px-5 py-2.5 font-display text-[16px] font-semibold"
          >
            Try again
          </button>
          {onTryAnyway ? (
            <button type="button" onClick={onTryAnyway} className="key px-5 py-2.5 font-display text-[16px] font-semibold">
              Try starting anyway
            </button>
          ) : null}
          <button type="button" onClick={() => void copyDetails()} className="key px-5 py-2.5 font-display text-[16px] font-semibold">
            {copied ? 'Copied' : 'Copy details'}
          </button>
        </div>
      </div>
    </div>
  )
}

export default function IslandPage() {
  const [grown, setGrown] = useState(false)
  const [failed, setFailed] = useState(false)
  const [failDetail, setFailDetail] = useState('')
  const [webglMissing, setWebglMissing] = useState(false)
  const [bypassTried, setBypassTried] = useState(false)
  const fail = useCallback((error?: unknown, missingWebgl = false) => {
    const message = describeError(error) || 'WebGL context lost and could not be restored.'
    // A lost context often means a wedged GPU process; one clean reload usually
    // revives it (loop-guarded via sessionStorage, cleared on successful mount).
    if (/context lost/i.test(message)) {
      try {
        if (!window.sessionStorage.getItem('mochi-ctx-reloaded')) {
          window.sessionStorage.setItem('mochi-ctx-reloaded', '1')
          window.location.reload()
          return
        }
      } catch {
        /* storage unavailable — fall through to the fallback screen */
      }
    }
    setFailDetail(message)
    setWebglMissing(missingWebgl || /Error creating WebGL context|no WebGL|WebGL is unavailable|needs WebGL/i.test(message))
    setFailed(true)
  }, [])
  const onLost = useCallback(() => fail(), [fail])
  const tryAnyway = useCallback(() => {
    setBypassTried(true)
    setFailed(false)
    setWebglMissing(false)
    setFailDetail('')
    try {
      getWorld()
    } catch (error) {
      console.error(error)
      fail(error)
      return
    }
    setGrown(true)
    try {
      window.sessionStorage.removeItem('mochi-ctx-reloaded')
    } catch {
      /* ignore */
    }
  }, [fail])
  useEffect(() => {
    let live = true
    document.title = "Mochi's Little World"
    void (async () => {
      await fonts()
      if (!live) return
      // Two frames, so the loading card is on screen before the heavy second.
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      )
      if (!live) return
      const probe = await probeWebgl()
      if (!live) return
      if (!probe.supported) {
        console.error(`[mochi] ${probe.message}`)
        fail(new Error(probe.message), true)
        return
      }
      if (probe.webgl1Only) {
        console.info(`[mochi] WebGL 1-only renderer${probe.renderer ? ` (${probe.renderer})` : ''} — using the light pipeline.`)
      }
      try {
        getWorld()
      } catch (error) {
        console.error(error)
        fail(error)
        return
      }
      if (!live) return
      setGrown(true)
      try {
        window.sessionStorage.removeItem('mochi-ctx-reloaded')
      } catch {
        /* ignore */
      }
    })()
    return () => {
      live = false
    }
  }, [fail])
  if (failed)
    return (
      <SceneFallback
        detail={failDetail}
        webglMissing={webglMissing}
        onTryAnyway={webglMissing && !bypassTried ? tryAnyway : undefined}
      />
    )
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
