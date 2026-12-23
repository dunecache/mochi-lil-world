import type { EnvironmentId } from './environments'

/**
 * The six major environments, wired together physically rather than as separate levels.
 * Every region lists the regions it connects to, so the graph can be streamed: keep the
 * current region and its neighbours resident, unload the rest.
 */

export type RegionId =
  | 'garden'
  | 'meadow'
  | 'forest'
  | 'creek'
  | 'hiddenBlue'
  | 'ancientHollow'

export interface Region {
  id: RegionId
  name: string
  environment: EnvironmentId
  /** Physical neighbours. */
  connects: RegionId[]
  blurb: string
}

export const REGIONS: Record<RegionId, Region> = {
  garden: {
    id: 'garden',
    name: 'The Little Garden',
    environment: 'garden',
    connects: ['meadow', 'creek', 'ancientHollow'],
    blurb: 'Home, and the pond that hides a whole world.',
  },
  meadow: {
    id: 'meadow',
    name: 'The Whispering Meadow',
    environment: 'meadow',
    connects: ['garden', 'forest'],
    blurb: 'Tall grass and dandelion seeds that carry Mochi away.',
  },
  forest: {
    id: 'forest',
    name: 'The Mushroom Forest',
    environment: 'forest',
    connects: ['meadow', 'creek', 'ancientHollow'],
    blurb: 'Climbable roots, glowing mushrooms and tiny tunnels.',
  },
  creek: {
    id: 'creek',
    name: 'The Crystal Creek',
    environment: 'creek',
    connects: ['forest', 'garden', 'hiddenBlue'],
    blurb: 'A stream that spills from the forest into the great pond.',
  },
  hiddenBlue: {
    id: 'hiddenBlue',
    name: 'The Hidden Blue',
    environment: 'underwater',
    connects: ['creek', 'ancientHollow'],
    blurb: 'A pond is never just a pond.',
  },
  ancientHollow: {
    id: 'ancientHollow',
    name: 'The Ancient Hollow',
    environment: 'underground',
    connects: ['garden', 'forest', 'hiddenBlue'],
    blurb: 'An ancient tree with a whole world inside its roots.',
  },
}

export const REGION_IDS = Object.keys(REGIONS) as RegionId[]

export function neighbors(id: RegionId): RegionId[] {
  return REGIONS[id].connects
}

/** Streaming plan: the current region plus one hop of neighbours. */
export function activeRegions(current: RegionId): RegionId[] {
  const set = new Set<RegionId>([current])
  for (const n of REGIONS[current].connects) set.add(n)
  return [...set]
}

/** Either-direction link, so a secret passage works both ways. */
export function connected(a: RegionId, b: RegionId): boolean {
  return REGIONS[a].connects.includes(b) || REGIONS[b].connects.includes(a)
}

/** The on-land big region for a postcard zone (Hidden Blue is reached by diving, not walking). */
export const regionForZone = (zone: string | null | undefined): RegionId | null => {
  switch (zone) {
    case 'meadow':
      return 'meadow'
    case 'grove':
      return 'forest'
    case 'beach':
      return 'creek'
    case 'cottage':
    case 'strawberry':
    case 'pond':
    case 'stars':
      return 'garden'
    default:
      return null
  }
}

