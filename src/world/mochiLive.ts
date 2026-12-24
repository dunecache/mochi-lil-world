import type { AquaticState } from '../game/aquatic'
import type { MochiActivity, MochiState } from '../game/mochiMachine'
import type { SleepPose } from './mochiSpots'

export const mochiLive = {
  state: 'idle' as MochiState,
  activity: 'none' as MochiActivity,
  pose: 'curl' as SleepPose,
  stateTime: 0,
  blush: 0,
  held: false,
  speed: 0,
  wonderYaw: Number.NaN,
  aquatic: 'Grounded' as AquaticState,
  swimStride: 0,
  swimPitch: 0,
  swimGlide: 0,
  waterSurfaceY: 0,
}
