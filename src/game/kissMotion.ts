/** Pure motion helpers shared by the characters during a kiss cue. */

/** Horizontal velocity while kissing: instant stop so Mochi holds the captured kiss spot. */
export function holdForKiss(active: boolean, body: { vx: number; vz: number }): void {
  if (active) {
    body.vx = 0
    body.vz = 0
  }
}

/** Yaw toward a point on the XZ plane, keeping `fallback` when the point coincides. */
export function faceToward(
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number,
  fallback: number,
): number {
  const dx = toX - fromX
  const dz = toZ - fromZ
  return Math.hypot(dx, dz) > 1e-4 ? Math.atan2(dx, dz) : fallback
}
