/**
 * Region definitions and nearby-region logic — pure data and functions, no renderer.
 *
 * The current island's zones are its first regions. `world.ts` already lays
 * furniture out per zone and chunks wide vegetation by compass sector; this
 * module is the shared vocabulary those systems (and future biomes beyond the
 * island) use to decide what should be loaded near the player.
 */
import { ZONES, type XZ } from './layout'

export type RegionId = (typeof ZONES)[number]['id'] | 'whispering-meadow' | 'mushroom-forest' | 'crystal-creek' | 'hidden-blue' | 'ancient-hollow'

export interface RegionDef {
  id: RegionId
  name: string
  center: XZ
  /** Radius in which the region counts as "current" (zone arrival). */
  radius: number
  /** Region ids reachable without passing through another region first. */
  neighbours: RegionId[]
  /** Built and playable now, or a planned biome in data only (no geometry yet). */
  built: boolean
}

const zoneRegion = (z: (typeof ZONES)[number]): RegionDef => ({
  id: z.id,
  name: z.name,
  center: z.at,
  radius: z.radius,
  neighbours: [],
  built: true,
})

/** Neighbours follow the main path order in layout.ts. */
const NEIGHBOURS: Partial<Record<RegionId, RegionId[]>> = {
  garden: ['cottage', 'beach'],
  cottage: ['garden', 'meadow', 'strawberry'],
  meadow: ['cottage', 'grove'],
  strawberry: ['cottage', 'pond', 'grove'],
  grove: ['meadow', 'strawberry', 'stars'],
  pond: ['strawberry', 'beach'],
  beach: ['garden', 'pond'],
  stars: ['grove'],
}

/** Planned biomes "beyond" the island (Phase 4). Data only — not yet reachable in play. */
const PLANNED: RegionDef[] = [
  { id: 'whispering-meadow', name: 'Whispering Meadow', center: [-90, 10], radius: 14, neighbours: ['garden'], built: false },
  { id: 'mushroom-forest', name: 'Mushroom Forest', center: [-95, -40], radius: 14, neighbours: ['whispering-meadow'], built: false },
  { id: 'crystal-creek', name: 'Crystal Creek', center: [95, -20], radius: 14, neighbours: ['pond'], built: false },
  { id: 'hidden-blue', name: 'Hidden Blue', center: [80, 60], radius: 16, neighbours: ['crystal-creek', 'beach'], built: false },
  { id: 'ancient-hollow', name: 'Ancient Hollow', center: [-70, -85], radius: 16, neighbours: ['mushroom-forest', 'stars'], built: false },
]

export const REGIONS: RegionDef[] = [
  ...ZONES.map((z) => ({ ...zoneRegion(z), neighbours: NEIGHBOURS[z.id] ?? [] })),
  ...PLANNED.map((r) => ({ ...r, neighbours: [...r.neighbours, ...(PLANNED.find((p) => p.neighbours.includes(r.id))?.id ? [PLANNED.find((p) => p.neighbours.includes(r.id))!.id] : [])] })),
]

export const regionById = Object.fromEntries(REGIONS.map((r) => [r.id, r])) as Record<RegionId, RegionDef>

const dist = (x: number, z: number, r: RegionDef) => Math.hypot(x - r.center[0], z - r.center[1])

/** Region whose arrival radius contains the point, or null (prefer the nearest containing region). */
export function regionAt(x: number, z: number): RegionDef | null {
  let best: RegionDef | null = null
  for (const r of REGIONS) {
    if (dist(x, z, r) < r.radius && (!best || dist(x, z, r) < dist(x, z, best))) best = r
  }
  return best
}

/**
 * Built regions to keep loaded: everything within `loadRadius` of the point,
 * plus direct neighbours of the current region (so a doorway never opens onto
 * unloaded ground). Planned regions are never loaded until they are built.
 */
export function regionsToLoad(x: number, z: number, loadRadius = 55): RegionDef[] {
  const here = regionAt(x, z)
  const keep = new Map<RegionId, RegionDef>()
  for (const r of REGIONS) {
    if (!r.built) continue
    if (dist(x, z, r) <= loadRadius + r.radius) keep.set(r.id, r)
  }
  if (here) for (const n of here.neighbours) {
    const r = regionById[n]
    if (r?.built) keep.set(r.id, r)
  }
  return [...keep.values()].sort((a, b) => dist(x, z, a) - dist(x, z, b))
}

/** A loaded region may unload only beyond this distance from the player. */
export function shouldUnload(regionId: RegionId, x: number, z: number, unloadRadius = 90): boolean {
  const r = regionById[regionId]
  if (!r) return true
  return dist(x, z, r) > unloadRadius + r.radius
}

// ---------------------------------------------------------------------------
// Streaming lifecycle with hysteresis
// ---------------------------------------------------------------------------

export type StreamState = 'loaded' | 'far'

export interface StreamRadii {
  /** A far region loads inside this distance from the camera. */
  load: number
  /** A loaded region stays loaded until beyond this farther distance. */
  unload: number
}

export const DEFAULT_STREAM_RADII: StreamRadii = { load: 90, unload: 125 }

/**
 * One hysteresis step: the band between `load` and `unload` keeps whichever
 * state the region already had, so hovering at the boundary cannot thrash
 * load/unload (and pop geometry) every frame.
 */
export function nextStreamState(prev: StreamState, distance: number, radii: StreamRadii = DEFAULT_STREAM_RADII): StreamState {
  if (prev === 'loaded') return distance > radii.unload ? 'far' : 'loaded'
  return distance < radii.load ? 'loaded' : 'far'
}
