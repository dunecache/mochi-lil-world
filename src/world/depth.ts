/**
 * Depth-dependent underwater atmosphere math — pure TypeScript, zero Three.js.
 *
 * Models five smooth, cozy underwater depth zones so descending from the sunlit
 * surface through shallows, reefs, canyons, and bioluminescent depths creates a
 * distinct sensory progression without ever turning pitch-black or punishing.
 */

export type DepthZoneId = 'surface' | 'shallows' | 'reef' | 'deep' | 'abyssal'

export interface DepthLayerSpec {
  id: DepthZoneId
  label: string
  /** Representative depth in metres below water surface for interpolation. */
  depth: number
  /** Primary underwater fog / water-column colour (sRGB hex). */
  fogColor: string
  fogNear: number
  fogFar: number
  /** Multiplier applied to directional sunlight intensity (0..1). */
  sunFactor: number
  /** Multiplier applied to hemisphere fill light intensity (0..1). */
  hemiFactor: number
  /** Bioluminescence accent multiplier (0..1) for deep & cavern flora/creatures. */
  biolumGlow: number
}

export interface DepthAtmosphere {
  zoneId: DepthZoneId
  label: string
  depth: number
  /** Blended sRGB hex colour for fog and water-column tint. */
  fogColor: string
  fogNear: number
  fogFar: number
  sunFactor: number
  hemiFactor: number
  biolumGlow: number
}

export const DEPTH_LAYERS: readonly DepthLayerSpec[] = [
  {
    id: 'surface',
    label: 'Surface',
    depth: 0,
    fogColor: '#69CCE0',
    fogNear: 5.5,
    fogFar: 52,
    sunFactor: 1.0,
    hemiFactor: 1.0,
    biolumGlow: 0.05,
  },
  {
    id: 'shallows',
    label: 'Sunlit Shallows',
    depth: 2.2,
    fogColor: '#48B6C8',
    fogNear: 4.5,
    fogFar: 46,
    sunFactor: 0.92,
    hemiFactor: 0.95,
    biolumGlow: 0.14,
  },
  {
    id: 'reef',
    label: 'Reef Depths',
    depth: 8.0,
    fogColor: '#257FA2',
    fogNear: 4.0,
    fogFar: 42,
    sunFactor: 0.72,
    hemiFactor: 0.84,
    biolumGlow: 0.34,
  },
  {
    id: 'deep',
    label: 'Deep Ocean',
    depth: 16.5,
    fogColor: '#154A74',
    fogNear: 3.6,
    fogFar: 38,
    sunFactor: 0.48,
    hemiFactor: 0.7,
    biolumGlow: 0.68,
  },
  {
    id: 'abyssal',
    label: 'Luminous Depths',
    depth: 26.0,
    fogColor: '#0E294D',
    fogNear: 3.2,
    fogFar: 35,
    sunFactor: 0.32,
    hemiFactor: 0.58,
    biolumGlow: 1.0,
  },
] as const

const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b)
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smoothstep = (t: number) => {
  const c = clamp(t, 0, 1)
  return c * c * (3 - 2 * c)
}

function parseHex(hex: string): [number, number, number] {
  const clean = hex.startsWith('#') ? hex.slice(1) : hex
  const n = Number.parseInt(clean, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function toHex(r: number, g: number, b: number): string {
  const h = (v: number) => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase()
}

export function blendHex(hexA: string, hexB: string, t: number): string {
  const k = clamp(t, 0, 1)
  const [ar, ag, ab] = parseHex(hexA)
  const [br, bg, bb] = parseHex(hexB)
  return toHex(mix(ar, br, k), mix(ag, bg, k), mix(ab, bb, k))
}

/** Classify a depth in metres into one of the five named underwater layers. */
export function depthZoneFor(depthMeters: number): DepthLayerSpec {
  const d = Math.max(0, depthMeters)
  if (d < 0.8) return DEPTH_LAYERS[0]
  if (d < 5.0) return DEPTH_LAYERS[1]
  if (d < 12.0) return DEPTH_LAYERS[2]
  if (d < 21.5) return DEPTH_LAYERS[3]
  return DEPTH_LAYERS[4]
}

/**
 * Compute smoothly interpolated underwater atmosphere for a depth below the
 * water surface.
 *
 * `volumeTintHex` gently colours the shallow and mid-depth water column so each
 * local volume (Pond, Crystal Creek, Hidden Blue, Lagoon, or ocean biome) keeps
 * its own distinct personality while still deepening smoothly with depth.
 * `biolumBonus` (0..1) allows enclosed caverns or luminous gardens to glow
 * warmly even at moderate depth.
 */
export function depthAtmosphereAt(
  depthMeters: number,
  volumeTintHex?: string | null,
  biolumBonus = 0,
): DepthAtmosphere {
  const d = Math.max(0, depthMeters)
  let low = DEPTH_LAYERS[0]
  let high = DEPTH_LAYERS[DEPTH_LAYERS.length - 1]
  let t = 0

  if (d <= DEPTH_LAYERS[0].depth) {
    low = high = DEPTH_LAYERS[0]
    t = 0
  } else if (d >= DEPTH_LAYERS[DEPTH_LAYERS.length - 1].depth) {
    low = high = DEPTH_LAYERS[DEPTH_LAYERS.length - 1]
    t = 0
  } else {
    for (let i = 0; i < DEPTH_LAYERS.length - 1; i++) {
      const a = DEPTH_LAYERS[i]
      const b = DEPTH_LAYERS[i + 1]
      if (d >= a.depth && d <= b.depth) {
        low = a
        high = b
        t = smoothstep((d - a.depth) / Math.max(b.depth - a.depth, 1e-4))
        break
      }
    }
  }

  let fogColor = blendHex(low.fogColor, high.fogColor, t)
  if (volumeTintHex) {
    // Keep volume personality strong in shallow/mid water, yielding gently to deep ocean indigo below 18m.
    const tintWeight = mix(0.55, 0.24, smoothstep((d - 3) / 18))
    fogColor = blendHex(fogColor, volumeTintHex, tintWeight)
  }

  const zone = depthZoneFor(d)
  const biolumGlow = clamp(mix(low.biolumGlow, high.biolumGlow, t) + biolumBonus * 0.45, 0, 1)

  return {
    zoneId: zone.id,
    label: zone.label,
    depth: d,
    fogColor,
    fogNear: mix(low.fogNear, high.fogNear, t),
    fogFar: mix(low.fogFar, high.fogFar, t),
    sunFactor: mix(low.sunFactor, high.sunFactor, t),
    hemiFactor: mix(low.hemiFactor, high.hemiFactor, t),
    biolumGlow,
  }
}
