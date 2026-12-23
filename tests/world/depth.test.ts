import { describe, expect, it } from 'vitest'
import { DEPTH_LAYERS, blendHex, depthAtmosphereAt, depthZoneFor } from '../../src/world/depth'

describe('depth-dependent underwater atmosphere', () => {
  it('defines five distinct ordered depth layers from surface to luminous depths', () => {
    expect(DEPTH_LAYERS).toHaveLength(5)
    expect(DEPTH_LAYERS.map((l) => l.id)).toEqual(['surface', 'shallows', 'reef', 'deep', 'abyssal'])
    for (let i = 1; i < DEPTH_LAYERS.length; i++) {
      expect(DEPTH_LAYERS[i].depth).toBeGreaterThan(DEPTH_LAYERS[i - 1].depth)
      expect(DEPTH_LAYERS[i].sunFactor).toBeLessThan(DEPTH_LAYERS[i - 1].sunFactor)
      expect(DEPTH_LAYERS[i].biolumGlow).toBeGreaterThan(DEPTH_LAYERS[i - 1].biolumGlow)
    }
  })

  it('classifies every depth band cleanly without gaps', () => {
    expect(depthZoneFor(0).id).toBe('surface')
    expect(depthZoneFor(0.4).id).toBe('surface')
    expect(depthZoneFor(2.5).id).toBe('shallows')
    expect(depthZoneFor(8.0).id).toBe('reef')
    expect(depthZoneFor(16.0).id).toBe('deep')
    expect(depthZoneFor(28.0).id).toBe('abyssal')
  })

  it('interpolates smoothly across depth and preserves cozy readability in deep water', () => {
    const samples = [0, 1.5, 4, 8, 12, 18, 26, 36].map((d) => depthAtmosphereAt(d))
    for (let i = 1; i < samples.length; i++) {
      expect(samples[i].sunFactor).toBeLessThanOrEqual(samples[i - 1].sunFactor + 1e-6)
      expect(samples[i].biolumGlow).toBeGreaterThanOrEqual(samples[i - 1].biolumGlow - 1e-6)
      expect(samples[i].fogFar).toBeGreaterThanOrEqual(32)
      expect(samples[i].fogNear).toBeGreaterThan(2)
      expect(samples[i].fogColor).toMatch(/^#[0-9A-F]{6}$/)
    }
    // Never pitch-black even at 36 m depth.
    expect(samples[samples.length - 1].sunFactor).toBeGreaterThanOrEqual(0.3)
    expect(samples[samples.length - 1].hemiFactor).toBeGreaterThanOrEqual(0.5)
  })

  it('blends volume tint gently and applies cavern bioluminescence bonus', () => {
    const plain = depthAtmosphereAt(6)
    const tinted = depthAtmosphereAt(6, '#4E9F96')
    expect(tinted.fogColor).not.toBe(plain.fogColor)

    const cavern = depthAtmosphereAt(10, '#1D5278', 0.8)
    const open = depthAtmosphereAt(10, '#1D5278', 0)
    expect(cavern.biolumGlow).toBeGreaterThan(open.biolumGlow)
    expect(cavern.biolumGlow).toBeLessThanOrEqual(1)

    expect(blendHex('#000000', '#FFFFFF', 0.5)).toBe('#808080')
  })
})
