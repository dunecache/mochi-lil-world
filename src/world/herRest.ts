/** Where Mochiko waits outside the cottage, plus her rest radius (shared by Her and CareDirector). */
export const HER_REST: [number, number, number] = [0.9, 10.35, -2.7]
export const HER_REST_RADIUS = 1.8
/** How close Mochi must be to the waiting spot for Mochiko to settle there instead of following. */
export const HER_REST_APPROACH = 2.2

export function isHerResting(input: {
  px: number
  pz: number
  hx: number
  hz: number
  carry: boolean
}): boolean {
  if (input.carry) return false
  // Cottage apron: includes the doorway the player can actually reach past the cottage's collision radius.
  const nearCottage = Math.abs(input.px) < 3.2 && input.pz > -8.2 && input.pz < -0.8
  if (!nearCottage) return false
  const nearRest = Math.hypot(input.hx - HER_REST[0], input.hz - HER_REST[2]) < HER_REST_RADIUS
  const nearDoor = Math.hypot(input.px - HER_REST[0], input.pz - HER_REST[2]) < HER_REST_APPROACH
  return nearRest || nearDoor
}
