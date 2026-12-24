export interface Ripple {
  x: number
  y: number
  z: number
  age: number
  life: number
  size: number
}

export interface Footprint {
  x: number
  y: number
  z: number
  heading: number
  age: number
  life: number
}

/** Shared transient effects for paths, puddles, footprints and skipped stones. */
export const tactileLive = {
  ripples: [] as Ripple[],
  footprints: [] as Footprint[],
  puddleAt: {} as Record<number, number>,
  nextPetal: 0,
  step: 0,
}

export const MAX_RIPPLES = 28

export function spawnRipple(x: number, y: number, z: number, size = 1, life = 1.05) {
  if (tactileLive.ripples.length >= MAX_RIPPLES) tactileLive.ripples.shift()
  tactileLive.ripples.push({ x, y, z, age: 0, life, size })
}
