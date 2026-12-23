import { describe, expect, it } from "vitest";
import {
  AFFECTION,
  affectionTier,
  bringsTrinkets,
  greetsOnReturn,
  hasCompanion,
} from "../../src/game/personality";

describe("personality affection", () => {
  it("has ordered thresholds", () => {
    expect(AFFECTION.greetingMin).toBeLessThan(AFFECTION.companionMin);
    expect(AFFECTION.companionMin).toBeLessThan(AFFECTION.trinketMin);
  });

  it("maps pet counts to affection tiers", () => {
    expect(affectionTier(0)).toBe(0);
    expect(affectionTier(1)).toBe(1);
    expect(affectionTier(4)).toBe(1);
    expect(affectionTier(5)).toBe(2);
    expect(affectionTier(11)).toBe(2);
    expect(affectionTier(12)).toBe(3);
    expect(affectionTier(99)).toBe(3);
  });

  it("unlocks greeting, companion and trinkets at their pet counts", () => {
    expect(greetsOnReturn(0)).toBe(false);
    expect(greetsOnReturn(1)).toBe(true);
    expect(hasCompanion(4)).toBe(false);
    expect(hasCompanion(5)).toBe(true);
    expect(bringsTrinkets(11)).toBe(false);
    expect(bringsTrinkets(12)).toBe(true);
  });

  it("clamps odd pet counts", () => {
    expect(affectionTier(-3)).toBe(0);
    expect(affectionTier(5.9)).toBe(2);
    expect(greetsOnReturn(-1)).toBe(false);
    expect(hasCompanion(Number.NaN)).toBe(false);
    expect(bringsTrinkets(Number.POSITIVE_INFINITY)).toBe(true);
  });
});
