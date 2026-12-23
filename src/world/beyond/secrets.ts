import type { JournalInput } from './journal'

/** The pond is the gateway; the underwater world hangs beneath it. */
export const POND: [number, number] = [28.4, -9]
export const UNDERWATER_RADIUS = 16
export const UNDERWATER_FLOOR = -38
export const SURFACE_Y = 2.5

export interface SecretSpot {
  id: string
  at: [number, number, number]
  radius: number
  discovery: JournalInput
}

/** Hidden places to stumble on beneath the pond. */
export const UNDERWATER_SECRETS: SecretSpot[] = [
  {
    id: 'lilyGardens',
    at: [28.4, -6, -14],
    radius: 3.5,
    discovery: {
      kind: 'place',
      id: 'lilyGardens',
      name: 'The Lily Gardens',
      note: 'Vast underwater meadows of aquatic flowers that close as Mochi drifts past.',
      at: [28.4, -6, -14],
    },
  },
  {
    id: 'blueCaves',
    at: [36, -14, -6],
    radius: 3.5,
    discovery: {
      kind: 'place',
      id: 'blueCaves',
      name: 'The Blue Caves',
      note: 'Dark stone passages lit by glowing crystals and luminous algae.',
      at: [36, -14, -6],
    },
  },
  {
    id: 'sunkenTeacup',
    at: [24, -10, -2],
    radius: 3,
    discovery: {
      kind: 'curio',
      id: 'sunkenTeacup',
      name: 'The Forgotten Teacup',
      note: 'An enormous sunken teacup, now home to small curious things. A photograph waits inside.',
      at: [24, -10, -2],
    },
  },
  {
    id: 'glowingDepths',
    at: [30, -22, -16],
    radius: 4,
    discovery: {
      kind: 'place',
      id: 'glowingDepths',
      name: 'The Glowing Depths',
      note: 'A deeper hush of floating lights, jellyfish and enormous slow plants.',
      at: [30, -22, -16],
    },
  },
]

export const UNDERWATER_PLANTS: [number, number, number][] = [
  [24, -4, -12], [27, -5, -16], [30, -3, -10], [33, -6, -13], [25, -7, -6],
  [31, -4, -4], [35, -9, -10], [22, -5, -8], [29, -8, -18], [34, -10, -16],
  [26, -12, -10], [30, -14, -8], [32, -16, -14], [28, -18, -12], [36, -12, -4],
]

export const UNDERWATER_CRYSTALS: [number, number, number][] = [
  [36, -13, -6], [37, -15, -8], [35, -12, -3], [38, -16, -10], [33, -16, -12],
  [39, -14, -5], [34, -18, -9],
]
