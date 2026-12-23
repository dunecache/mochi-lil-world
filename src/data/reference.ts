import type { ViewName } from './views'

export interface ReferenceCrop {
  src: string
  /** Crop size in sheet pixels. */
  size: [number, number]
  /** Sheet pixels per world unit. */
  scale: number
  /** World origin (between the feet, on the floor) inside the crop, in sheet pixels from the top left. */
  origin: [number, number]
}

/** Registration of each sheet drawing against the model, solved by maximising silhouette overlap. */
export const REFERENCE: Record<ViewName, ReferenceCrop> = {
  Front: { src: '/reference/front.webp', size: [201, 264], scale: 98.3, origin: [108, 247.6] },
  Side: { src: '/reference/side.webp', size: [138, 164], scale: 60.8, origin: [70.3, 152.4] },
  Back: { src: '/reference/back.webp', size: [142, 164], scale: 64.2, origin: [70.3, 156] },
  '3/4': { src: '/reference/three-quarter.webp', size: [152, 164], scale: 62.8, origin: [74.2, 153.1] },
}
