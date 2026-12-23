export type BurstKind = 'berry' | 'crumb' | 'heart' | 'sparkle' | 'unlock' | 'petal' | 'splash' | 'bubble'

export interface Burst {
  kind: BurstKind
  x: number
  y: number
  z: number
  count?: number
  power?: number
  color?: string
}

/** Tiny fire-and-forget queue: world code emits, the particle pools pick up next frame. */
export const fx = {
  queue: [] as Burst[],
  emit(burst: Burst) {
    this.queue.push(burst)
  },
  clear() {
    this.queue.length = 0
  },
}
