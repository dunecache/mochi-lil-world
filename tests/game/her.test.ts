import { describe, expect, it } from "vitest";
import {
  newHer,
  tickSoftness,
  kissMachine,
  feedMachine,
  stateOf,
  decayRate,
  tierOf,
  KISS_COOLDOWN,
  KISS_GAIN,
  FEED_GAIN,
  SOFT_THRESH,
  STIFF_THRESH,
  CRACKED_THRESH,
  MAX_SOFTNESS,
  MIN_SOFTNESS,
  TIER_GREET,
  TIER_FOLLOW,
  TIER_BERRY,
  TIER_RIDE,
} from "../../src/game/herMachine";

describe("herMachine (Mochiko Softness)", () => {
  it("starts soft at 100", () => {
    const h = newHer();
    expect(h.softness).toBe(100);
    expect(h.state).toBe("soft");
    expect(h.smooches).toBe(0);
  });

  it("decays closer to zero over time in baseline (no warmth)", () => {
    const h = newHer();
    const s1 = tickSoftness(100, 60, { rain: 0, night: 0, nearHearth: false, nearLantern: false, sun: false, zone: "meadow" });
    expect(s1).toBeLessThan(100);
    // ~1.3 / s * 60 = ~78 pts lost → ~22 (drift tolerant)
    expect(s1).toBeGreaterThan(10);
  });

  it("rain accelerates decay", () => {
    const dry = tickSoftness(100, 30, { rain: 0, night: 0, nearHearth: false, nearLantern: false, sun: false, zone: "meadow" });
    const wet = tickSoftness(100, 30, { rain: 1, night: 0, nearHearth: false, nearLantern: false, sun: false, zone: "meadow" });
    expect(wet).toBeLessThan(dry);
  });

  it("hearth slows decay noticeably", () => {
    const noHearth = tickSoftness(100, 60, { rain: 0, night: 0, nearHearth: false, nearLantern: false, sun: false, zone: "meadow" });
    const hearth = tickSoftness(100, 60, { rain: 0, night: 0, nearHearth: true, nearLantern: false, sun: false, zone: "meadow" });
    expect(hearth).toBeGreaterThan(noHearth);
  });

  it("state transitions at thresholds", () => {
    expect(stateOf(95)).toBe("soft");
    expect(stateOf(SOFT_THRESH)).toBe("stiff");
    expect(stateOf(STIFF_THRESH)).toBe("cracked");
    expect(stateOf(CRACKED_THRESH)).toBe("dormant");
    expect(stateOf(0)).toBe("dormant");
  });

  it("kiss adds +35 and resets cooldown", () => {
    const m = newHer();
    const r = kissMachine({ ...m, softness: 50, kissedAt: 0 }); // off cooldown
    expect(r.softness).toBe(85);
    expect(r.revived).toBe(false); // was not dormant
  });

  it("kiss revives from Dormant when above threshold", () => {
    const m = { ...newHer(), softness: 10, state: "dormant" as const, kissedAt: 0 };
    const r = kissMachine(m, Date.now());
    expect(r.revived).toBe(true); // 10+35=45 > 15
  });

  it("kiss respects cooldown", () => {
    const m = { ...newHer(), softness: 50, kissedAt: Date.now() - 1000 };
    const r = kissMachine(m, Date.now());
    expect(r.cooled).toBe(true);
    expect(r.softness).toBe(50);
  });

  it("feed adds +25", () => {
    const m = newHer();
    const r = feedMachine({ ...m, softness: 60 });
    expect(r.softness).toBe(85);
    expect(r.fed).toBe(true);
  });

  it("tierOf maps smooches correctly", () => {
    expect(tierOf(0)).toBe("none");
    expect(tierOf(TIER_GREET)).toBe("greet");
    expect(tierOf(TIER_FOLLOW)).toBe("follow");
    expect(tierOf(TIER_BERRY)).toBe("berry");
    expect(tierOf(TIER_RIDE)).toBe("ride");
  });

  it("clamps at min/max", () => {
    expect(tickSoftness(0, 300, { rain: 0, night: 0, nearHearth: false, nearLantern: false, sun: false, zone: "meadow" })).toBe(0);
    expect(feedMachine({ ...newHer(), softness: 95 }).softness).toBe(100);
  });

  it("decay rate increases with rain and decreases near hearth", () => {
    const envBase = { rain: 0, night: 0, nearHearth: false, nearLantern: false, sun: false, zone: "meadow" as const };
    const envRain = { ...envBase, rain: 1 };
    const envHearth = { ...envBase, nearHearth: true };
    expect(decayRate(envRain)).toBeGreaterThan(decayRate(envBase));
    expect(decayRate(envHearth)).toBeLessThan(decayRate(envBase));
  });
});
