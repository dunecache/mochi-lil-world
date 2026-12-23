import type { WaterVolumeId } from '../world/water'

export type PearlId =
  | 'pearl-lagoon-bed'
  | 'pearl-sunken-boat'
  | 'pearl-frog-nook'
  | 'pearl-crystal-creek'
  | 'pearl-hidden-passage'

export interface PearlSpot {
  id: PearlId
  volumeId: WaterVolumeId
  title: string
  blurb: string
  at: readonly [number, number]
  /** Height offset above the underwater floor. */
  hover: number
}

export const PEARL_PICK_RADIUS = 1.75

/**
 * Five serene underwater pearls tucked into the island's distinct water
 * environments. Collected pearls persist via `SaveData.collectedIds` and
 * appear in the Journal's Collected tab.
 */
export const PEARL_SPOTS: readonly PearlSpot[] = [
  {
    id: 'pearl-lagoon-bed',
    volumeId: 'lagoon',
    title: 'Pearl Bed pearl',
    blurb: 'A warm cream-rose pearl nestled inside the lagoon’s giant scalloped shells.',
    at: [27.8, 44.2],
    hover: 0.42,
  },
  {
    id: 'pearl-sunken-boat',
    volumeId: 'lagoon',
    title: 'Sunken Rowboat pearl',
    blurb: 'Tucked beside the old wooden oar of the lagoon’s sunken rowboat.',
    at: [34.5, 48.5],
    hover: 0.65,
  },
  {
    id: 'pearl-frog-nook',
    volumeId: 'pond',
    title: 'Frog-Hole Nook pearl',
    blurb: 'A smooth freshwater pearl gleaming inside the mossy stone nook of the pond.',
    at: [32.4, -11.4],
    hover: 0.36,
  },
  {
    id: 'pearl-crystal-creek',
    volumeId: 'crystal-creek',
    title: 'Crystal Creek pearl',
    blurb: 'A cool sea-glass pearl resting among the glowing aqua crystals of the creek.',
    at: [94.0, -25.5],
    hover: 0.36,
  },
  {
    id: 'pearl-hidden-passage',
    volumeId: 'hidden-blue',
    title: 'Hidden Blue pearl',
    blurb: 'A deep-sapphire luster pearl beneath the mossy underwater arch toward the quiet islet.',
    at: [76.8, 54.4],
    hover: 0.45,
  },
] as const

export const PEARL_IDS: readonly PearlId[] = PEARL_SPOTS.map((p) => p.id)

export const isPearlId = (id: string): id is PearlId =>
  (PEARL_IDS as readonly string[]).includes(id)

export const collectedPearlCount = (collectedIds: readonly string[]): number =>
  PEARL_IDS.filter((id) => collectedIds.includes(id)).length
