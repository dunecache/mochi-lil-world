import {
  BERRY_REGROW_COUNT,
  BERRY_REGROW_SECONDS,
  BERRY_SPOT_COUNT,
} from "./progression";

/**
 * The strawberry patch: ten spots, all ripe at first. When berries are picked,
 * every 60 seconds up to three of the oldest picked spots grow back.
 * Pure and serialisable, so it runs the same in the world loop and in tests.
 */
export interface BerryField {
  ripe: boolean[];
  /** Field time when each spot was picked, or -1 while ripe. */
  pickedAt: number[];
  /** Monotonic seconds since the field was created. */
  elapsed: number;
  /** Seconds since the last regrow batch. */
  regrowClock: number;
}

export function createBerryField(count = BERRY_SPOT_COUNT): BerryField {
  return {
    ripe: Array.from({ length: count }, () => true),
    pickedAt: Array.from({ length: count }, () => -1),
    elapsed: 0,
    regrowClock: 0,
  };
}

/** Pick a ripe berry. Returns false if the spot is empty or out of range. */
export function pickBerry(field: BerryField, index: number): boolean {
  if (!Number.isInteger(index) || index < 0 || index >= field.ripe.length) {
    return false;
  }
  if (!field.ripe[index]) return false;
  field.ripe[index] = false;
  field.pickedAt[index] = field.elapsed;
  return true;
}

/**
 * Advance the field by `dt` seconds and return the indices that grew back.
 * A batch of at most three oldest picks regrows each full 60-second interval.
 */
export function advanceBerryField(field: BerryField, dt: number): number[] {
  if (!(dt > 0)) return [];
  field.elapsed += dt;
  field.regrowClock += dt;
  const regrown: number[] = [];
  while (field.regrowClock >= BERRY_REGROW_SECONDS) {
    field.regrowClock -= BERRY_REGROW_SECONDS;
    const picked = field.ripe
      .map((ripe, i) => (ripe ? -1 : i))
      .filter((i) => i >= 0)
      .sort((a, b) => field.pickedAt[a] - field.pickedAt[b]);
    if (picked.length === 0) {
      field.regrowClock %= BERRY_REGROW_SECONDS;
      break;
    }
    for (const i of picked.slice(0, BERRY_REGROW_COUNT)) {
      field.ripe[i] = true;
      field.pickedAt[i] = -1;
      regrown.push(i);
    }
  }
  return regrown;
}

export function ripeCount(field: BerryField): number {
  return field.ripe.filter(Boolean).length;
}
