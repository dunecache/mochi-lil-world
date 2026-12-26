import { describe, expect, it } from 'vitest'
import {
  GPU_BLOCK_RETRY_MS,
  QualityGovernor,
  WebGL2UnavailableError,
  acquireWebGL2Context,
  clearSafeMode,
  detectInitialLevel,
  isGpuContextBlockedStatus,
  markSafeMode,
  probeWebGL2,
  readSafeMode,
  type DeviceSignals,
  type SafeModeEnv,
} from '../../src/quality/manager'

const sig = (p: Partial<DeviceSignals>): DeviceSignals => ({
  coarsePointer: false,
  maxTouchPoints: 0,
  devicePixelRatio: 1,
  ...p,
})

describe('detectInitialLevel', () => {
  it('starts strong desktops high and weak touch devices low', () => {
    expect(detectInitialLevel(sig({ hardwareConcurrency: 8, deviceMemoryGb: 8 }))).toBe('high')
    expect(detectInitialLevel(sig({ coarsePointer: true, maxTouchPoints: 5, hardwareConcurrency: 4, deviceMemoryGb: 3 }))).toBe('low')
    expect(detectInitialLevel(sig({ coarsePointer: true, maxTouchPoints: 5, hardwareConcurrency: 8, deviceMemoryGb: 8 }))).toBe('medium')
    expect(detectInitialLevel(sig({}))).toBe('medium')
    expect(detectInitialLevel(sig({ embeddedFrame: true, hardwareConcurrency: 8, deviceMemoryGb: 8 }))).toBe('low')
  })
})

describe('safe mode', () => {
  const env = (search = '', stored: string | null = null): SafeModeEnv => {
    const box = { v: stored }
    return {
      location: { search },
      sessionStorage: {
        getItem: () => box.v,
        setItem: (_k, v) => { box.v = v },
        removeItem: () => { box.v = null },
      },
    }
  }

  it('reads ?safe=1 and the session flag, and clears cleanly', () => {
    expect(readSafeMode(env('?safe=1'))).toBe(true)
    expect(readSafeMode(env('', '1'))).toBe(true)
    expect(readSafeMode(env(''))).toBe(false)
    const e = env()
    markSafeMode(e)
    expect(readSafeMode(e)).toBe(true)
    clearSafeMode(e)
    expect(readSafeMode(e)).toBe(false)
  })

  it('survives blocked storage', () => {
    const blocked: SafeModeEnv = { location: { search: '' }, sessionStorage: { getItem: () => { throw new Error('blocked') }, setItem: () => { throw new Error('blocked') }, removeItem: () => { throw new Error('blocked') } } }
    expect(readSafeMode(blocked)).toBe(false)
    expect(() => markSafeMode(blocked)).not.toThrow()
  })
})

describe('probeWebGL2', () => {
  it('false without a canvas/context, true (and released) with one', () => {
    expect(probeWebGL2(() => null)).toBe(false)
    let lost = false
    const fake = {
      getContext: () => ({ getExtension: () => ({ loseContext: () => { lost = true } }) }),
    } as unknown as HTMLCanvasElement
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    expect(probeWebGL2(() => fake)).toBe(true)
    expect(lost).toBe(true)
    const noGl = { getContext: () => null } as unknown as HTMLCanvasElement
    expect(probeWebGL2(() => noGl)).toBe(false)
  })
})

describe('acquireWebGL2Context', () => {
  it('returns lean Tier-1 context on first try without allocating throwaway contexts', () => {
    const calls: [string, unknown][] = []
    const fakeCtx = { isFake: true } as unknown as WebGL2RenderingContext
    const canvas = {
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: (name: string, attrs?: unknown) => {
        calls.push([name, attrs])
        return fakeCtx
      },
    } as unknown as HTMLCanvasElement
    expect(acquireWebGL2Context(canvas)).toBe(fakeCtx)
    expect(calls.length).toBe(1)
    expect(calls[0][0]).toBe('webgl2')
    expect((calls[0][1] as WebGLContextAttributes).alpha).toBe(false)
    expect((calls[0][1] as WebGLContextAttributes).stencil).toBe(false)
  })

  it('falls back to bare getContext("webgl2") when custom attributes are rejected', () => {
    const fakeCtx = { isBare: true } as unknown as WebGL2RenderingContext
    const canvas = {
      addEventListener: () => {},
      removeEventListener: () => {},
      getContext: (name: string, attrs?: unknown) => (name === 'webgl2' && attrs === undefined ? fakeCtx : null),
    } as unknown as HTMLCanvasElement
    expect(acquireWebGL2Context(canvas)).toBe(fakeCtx)
  })

  it('throws WebGL2UnavailableError with browser webglcontextcreationerror details when all tiers fail', () => {
    let listener: ((ev: Event) => void) | null = null
    let removed = false
    const canvas = {
      addEventListener: (_type: string, fn: (ev: Event) => void) => {
        listener = fn
      },
      removeEventListener: () => {
        removed = true
      },
      getContext: () => {
        listener?.({ statusMessage: 'GPU process blocked' } as unknown as Event)
        return null
      },
    } as unknown as HTMLCanvasElement
    let caught: unknown = null
    try {
      acquireWebGL2Context(canvas)
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(WebGL2UnavailableError)
    expect((caught as WebGL2UnavailableError).statusMessage).toBe('GPU process blocked')
    expect((caught as WebGL2UnavailableError).message).toContain('GPU process blocked')
    expect((caught as WebGL2UnavailableError).blocked).toBe(false)
    expect(removed).toBe(true)
  })

  it('flags Chromium context-loss blocking as a temporary cooldown', () => {
    const status = 'Web page caused context loss and was blocked'
    expect(isGpuContextBlockedStatus(status)).toBe(true)
    expect(isGpuContextBlockedStatus('GPU process blocked')).toBe(false)
    const names: string[] = []
    let listener: ((ev: Event) => void) | null = null
    const canvas = {
      addEventListener: (_type: string, fn: (ev: Event) => void) => {
        listener = fn
      },
      removeEventListener: () => {},
      getContext: (name: string) => {
        names.push(name)
        listener?.({ statusMessage: status } as unknown as Event)
        return null
      },
    } as unknown as HTMLCanvasElement
    let caught: unknown = null
    try {
      acquireWebGL2Context(canvas)
    } catch (err) {
      caught = err
    }
    expect(caught).toBeInstanceOf(WebGL2UnavailableError)
    const error = caught as WebGL2UnavailableError
    expect(error.blocked).toBe(true)
    expect(error.retryAfterMs).toBe(GPU_BLOCK_RETRY_MS)
    expect(error.statusMessage).toBe(status)
    expect(names.includes('webgl2')).toBe(true)
    expect(names.includes('webgl')).toBe(false)
  })
})

describe('QualityGovernor', () => {
  const feed = (g: QualityGovernor, ms: number, from: number, to: number) => {
    let changed: string | null = null
    for (let t = from; t <= to; t += 16) {
      const c = g.sample(ms, t)
      if (c) changed = c
    }
    return changed
  }

  it('ignores single spikes but steps down on sustained slow frames', () => {
    const g = new QualityGovernor('high')
    // One 90ms hitch, then fast frames: no downgrade.
    expect(g.sample(90, 0)).toBeNull()
    expect(feed(g, 12, 16, 4000)).toBeNull()
    expect(g.level).toBe('high')
    // Sustained ~33ms frames: step down once, respect cooldown.
    expect(feed(g, 33, 4016, 9000)).toBe('medium')
    expect(feed(g, 33, 9016, 12000)).toBeNull() // cooldown still active
    expect(g.level).toBe('medium')
  })

  it('steps up only after sustained good windows, one level at a time', () => {
    const g = new QualityGovernor('low')
    let now = 0
    // Drive ~14s of fast frames: evaluations happen every 2s.
    for (let i = 0; i < 40 && g.level === 'low'; i++, now += 2000) {
      feed(g, 9, now, now + 1984)
    }
    expect(g.level).not.toBe('low')
    expect(g.level).toBe('medium') // never jumps low -> high in one go
  })

  it('force() jumps immediately and resets adaptation', () => {
    const g = new QualityGovernor('low')
    g.force('high', 5000)
    expect(g.level).toBe('high')
    expect(g.goodStreak).toBe(0)
    expect(g.sample(50, 5001)).toBeNull()
  })
})
