export const AFFECTION = {
  greetingMin: 1,
  companionMin: 5,
  trinketMin: 12,
} as const;

export type AffectionTier = 0 | 1 | 2 | 3;

export function affectionTier(pets: number): AffectionTier {
  const p = Math.max(0, Math.floor(pets));
  if (p >= AFFECTION.trinketMin) return 3;
  if (p >= AFFECTION.companionMin) return 2;
  if (p >= AFFECTION.greetingMin) return 1;
  return 0;
}

export const greetsOnReturn = (pets: number): boolean =>
  pets >= AFFECTION.greetingMin;

export const hasCompanion = (pets: number): boolean =>
  pets >= AFFECTION.companionMin;

export const bringsTrinkets = (pets: number): boolean =>
  pets >= AFFECTION.trinketMin;
