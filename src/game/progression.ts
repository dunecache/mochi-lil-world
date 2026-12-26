export type AccessoryId = "flower_crown" | "glasses" | "wizard_hat";

export const STAR_COUNT = 6;
export const BERRY_SPOT_COUNT = 10;
export const BERRY_REGROW_COUNT = 3;
export const BERRY_REGROW_SECONDS = 60;

export const FLOWER_SPOT_COUNT = 12;
export const FLOWER_REGROW_COUNT = 2;
export const FLOWER_REGROW_SECONDS = 45;

export const UNLOCK_THRESHOLDS: Record<AccessoryId, number> = {
  flower_crown: 3,
  glasses: 6,
  wizard_hat: 10,
};

export const ACCESSORY_ORDER: AccessoryId[] = [
  "flower_crown",
  "glasses",
  "wizard_hat",
];

export function unlocksFor(lifetimeBerries: number): AccessoryId[] {
  return ACCESSORY_ORDER.filter((id) => lifetimeBerries >= UNLOCK_THRESHOLDS[id]);
}

export function newlyUnlocked(
  previousLifetime: number,
  nextLifetime: number,
): AccessoryId[] {
  return ACCESSORY_ORDER.filter(
    (id) =>
      previousLifetime < UNLOCK_THRESHOLDS[id] &&
      nextLifetime >= UNLOCK_THRESHOLDS[id],
  );
}
