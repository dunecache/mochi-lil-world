/**
 * One shared WebGL capability probe for the whole app.
 *
 * Browsers (especially embedded previews and Obscura's WebGL preview, which
 * retains at most four contexts per document) have a small budget of live
 * WebGL contexts. IslandPage, IslandScene and HamsterScene each used to burn
 * their own probe context; now whoever probes first primes the cache and
 * everyone else reuses it. Probe contexts are always released immediately.
 */
export interface GLCaps {
  supported: boolean
  webgl2: boolean
  /** Only WebGL 1 is available — three r162 falls back to it, light pipeline applies. */
  webgl1Only: boolean
  /** SwiftShader / llvmpipe / other software renderer. */
  software: boolean
  renderer: string | null
}

let cache: GLCaps | null = null

const SOFTWARE = /swiftshader|llvmpipe|softpipe|software|basic render|vmware|virgl/i

export const isSoftwareRenderer = (renderer: string | null) => !!renderer && SOFTWARE.test(renderer)

export function readRenderer(gl: WebGLRenderingContext | WebGL2RenderingContext): string | null {
  try {
    const ext = gl.getExtension('WEBGL_debug_renderer_info')
    const value = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
    return typeof value === 'string' && value ? value : null
  } catch {
    return null
  }
}

/** First successful probe wins; later probes (e.g. IslandPage's retry loop) don't overwrite. */
export function primeGLCaps(caps: GLCaps) {
  if (!cache) cache = caps
}

export function glCaps(): GLCaps {
  if (cache) return cache
  let webgl2 = false
  let webgl1Only = false
  let renderer: string | null = null
  try {
    const canvas = document.createElement('canvas')
    const gl2 = canvas.getContext('webgl2')
    if (gl2) {
      webgl2 = true
      renderer = readRenderer(gl2)
      gl2.getExtension('WEBGL_lose_context')?.loseContext()
    } else {
      const gl1 = canvas.getContext('webgl')
      if (gl1) {
        webgl1Only = true
        renderer = readRenderer(gl1)
        gl1.getExtension('WEBGL_lose_context')?.loseContext()
      }
    }
  } catch {
    /* leave unsupported */
  }
  cache = { supported: webgl2 || webgl1Only, webgl2, webgl1Only, software: isSoftwareRenderer(renderer), renderer }
  return cache
}
