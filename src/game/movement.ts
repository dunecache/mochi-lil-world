/** Movement and camera tuning shared by the walker, tests and HUD copy. */
export const WALK_SPEED = 3
export const RUN_SPEED = 5.5
export const JUMP_APEX = 1.1
export const GRAVITY = 18
export const JUMP_SPEED = Math.sqrt(2 * GRAVITY * JUMP_APEX)
export const COYOTE_TIME = 0.12
export const JUMP_BUFFER = 0.12
/** Touch screens get a gentler pace; the thumb stick sits at its edge, which counts as running. */
export const TOUCH_PACE = 0.744
export const CAMERA_DISTANCE = 10
export const CAMERA_PITCH = (25 * Math.PI) / 180
export const CAMERA_RECENTER = 3

export interface HopState {
  /** Height above the floor. */
  height: number
  vy: number
  coyote: number
  buffer: number
}

export const createHop = (): HopState => ({ height: 0, vy: 0, coyote: COYOTE_TIME, buffer: 0 })

export interface HopInput {
  pressed: boolean
  grounded: boolean
  dt: number
}

/**
 * Small vertical physics step with a short coyote window and a buffered jump.
 * Pressing hop just before landing fires as soon as the feet touch down.
 */
export function stepHop(state: HopState, { pressed, grounded, dt }: HopInput): HopState {
  if (pressed) state.buffer = JUMP_BUFFER
  else state.buffer = Math.max(0, state.buffer - dt)
  if (grounded) state.coyote = COYOTE_TIME
  else state.coyote = Math.max(0, state.coyote - dt)
  if (state.buffer > 0 && (grounded || state.coyote > 0)) {
    state.vy = JUMP_SPEED
    state.buffer = 0
    state.coyote = 0
  }
  state.vy -= GRAVITY * dt
  state.height = Math.max(0, state.height + state.vy * dt)
  if (state.height === 0) state.vy = Math.max(state.vy, 0)
  return state
}
