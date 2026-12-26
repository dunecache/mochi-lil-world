import { createFlowerField } from '../game/flowers'
import { FLOWER_SPOT_COUNT } from '../game/progression'
import { terrain } from './layout'

export type FlowerKind =
  | 'daisyWhite'
  | 'daisyYellow'
  | 'daisyPink'
  | 'daisyLilac'
  | 'tulipCoral'
  | 'spireLilac'

export const FLOWER_KINDS: readonly FlowerKind[] = [
  'daisyWhite',
  'daisyYellow',
  'daisyPink',
  'daisyLilac',
  'tulipCoral',
  'spireLilac',
]

/** Twelve clumps scattered through the garden, cottage yard, meadow, strawberry patch and pond bank. */
export const FLOWER_SPOTS = [
  { x: 3.4, z: 27.0, kind: 'daisyWhite' },
  { x: 4.5, z: 28.4, kind: 'daisyYellow' },
  { x: 2.5, z: 26.2, kind: 'tulipCoral' },
  { x: -3.4, z: 0.6, kind: 'daisyPink' },
  { x: 3.6, z: 0.7, kind: 'tulipCoral' },
  { x: -2.2, z: 3.2, kind: 'spireLilac' },
  { x: -24.2, z: 3.4, kind: 'daisyPink' },
  { x: -27.4, z: 3.8, kind: 'daisyLilac' },
  { x: 10.6, z: -26.8, kind: 'daisyWhite' },
  { x: 12.6, z: -26.2, kind: 'tulipCoral' },
  { x: 23.0, z: -5.4, kind: 'daisyYellow' },
  { x: 22.0, z: -11.0, kind: 'spireLilac' },
] as const satisfies readonly { x: number; z: number; kind: FlowerKind }[]

if (FLOWER_SPOTS.length !== FLOWER_SPOT_COUNT) throw new Error('flower spots out of sync')

export const FLOWER_PICK_RADIUS = 1.3
/** How near both Mochi and Mochiko must be to a wildflower clump to offer her a flower. */
export const FLOWER_GIFT_RADIUS = 3

/** True when Mochi and Mochiko are both beside the same wildflower clump. */
export function canGiveFlowerHere(px: number, pz: number, hx: number, hz: number): boolean {
  return FLOWER_SPOTS.some(
    (spot) =>
      Math.hypot(px - spot.x, pz - spot.z) <= FLOWER_GIFT_RADIUS &&
      Math.hypot(hx - spot.x, hz - spot.z) <= FLOWER_GIFT_RADIUS,
  )
}

export const flowerY = (x: number, z: number) => terrain(x, z)

/** Live flower field for the open page; the save keeps the bag and given count, not the patch. */
export const flowers = createFlowerField(FLOWER_SPOTS.length)

if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __flowers: flowers })
