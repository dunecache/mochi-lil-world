import { describe, expect, it } from "vitest";
import {
  newlyUnlocked,
  unlocksFor,
  STAR_COUNT,
  UNLOCK_THRESHOLDS,
} from "../../src/game/progression";

describe("progression", () => {
  it("has six stars", () => {
    expect(STAR_COUNT).toBe(6);
  });

  it("matches the spec thresholds", () => {
    expect(UNLOCK_THRESHOLDS).toEqual({
      flower_crown: 3,
      glasses: 6,
      wizard_hat: 10,
    });
  });

  it("unlocks accessories at their lifetime berry thresholds", () => {
    expect(unlocksFor(0)).toEqual([]);
    expect(unlocksFor(2)).toEqual([]);
    expect(unlocksFor(3)).toEqual(["flower_crown"]);
    expect(unlocksFor(6)).toEqual(["flower_crown", "glasses"]);
    expect(unlocksFor(10)).toEqual(["flower_crown", "glasses", "wizard_hat"]);
  });

  it("reports only newly unlocked accessories", () => {
    expect(newlyUnlocked(2, 3)).toEqual(["flower_crown"]);
    expect(newlyUnlocked(5, 10)).toEqual(["glasses", "wizard_hat"]);
    expect(newlyUnlocked(3, 5)).toEqual([]);
  });
});
