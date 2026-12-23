import { createBerryField } from '../game/berries'
import { BERRY_SPOT_COUNT } from '../game/progression'
import { terrain } from './layout'

/** Ten ripe spots along the strawberry beds. Every one is within reach of a walkable row. */
export const BERRY_SPOTS = [
  { x: 2.2, z: -30.7 },
  { x: 4.6, z: -30.7 },
  { x: 7.0, z: -30.7 },
  { x: 10.4, z: -30.7 },
  { x: 12.8, z: -30.7 },
  { x: 15.2, z: -30.7 },
  { x: 3.4, z: -32.8 },
  { x: 5.8, z: -32.8 },
  { x: 11.6, z: -32.8 },
  { x: 14.0, z: -32.8 },
] as const satisfies readonly { x: number; z: number }[]

if (BERRY_SPOTS.length !== BERRY_SPOT_COUNT) throw new Error('berry spots out of sync')

export const BERRY_PICK_RADIUS = 1.45
export const BERRY_HOVER = 0.62

export const berryY = (x: number, z: number) => terrain(x, z) + BERRY_HOVER

/** Live patch state for the open page; the save keeps the lifetime tally, not the patch. */
export const berries = createBerryField(BERRY_SPOTS.length)

if (import.meta.env.DEV && typeof window !== 'undefined') Object.assign(window, { __berries: berries })
