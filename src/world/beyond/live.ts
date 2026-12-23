/**
 * Mochi's live position while underwater, shared between the controller, the creatures and the
 * journal without going through React. Mirrors `useIslandStore.live` for the land world.
 */
export const underwaterLive = {
  x: 28.4,
  y: 2,
  z: -9,
  heading: Math.PI,
  pitch: 0,
  /** Whether the underwater controller currently owns Mochi. */
  present: false,
  /** Depth below the pond surface, for the HUD. */
  depth: 0,
  listeners: new Set<() => void>(),
}
