import { describe, expect, it } from 'vitest'
import { QualityGovernor, detectInitialLevel, type DeviceSignals } from '../../src/quality/manager'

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
