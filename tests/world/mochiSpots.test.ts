import { describe, expect, it } from "vitest";
import {
  BUTTERFLY_ZONES,
  SLEEP_SPOTS,
  SIT_SPOTS,
  SNIFF_ZONES,
  nearestWonder,
  nearSitSpot,
  pickSleepSpot,
} from "../../src/world/mochiSpots";
import { ZONES, footing } from "../../src/world/layout";

describe("mochi spots", () => {
  it("offers three sleep spots and picks by random value", () => {
    expect(SLEEP_SPOTS).toHaveLength(3);
    expect(new Set(SLEEP_SPOTS.map((s) => s.pose)).size).toBeGreaterThan(1);
    expect(pickSleepSpot(() => 0)).toBe(SLEEP_SPOTS[0]);
    expect(pickSleepSpot(() => 0.5)).toBe(SLEEP_SPOTS[1]);
    expect(pickSleepSpot(() => 0.99)).toBe(SLEEP_SPOTS[2]);
    expect(pickSleepSpot(() => -1)).toBe(SLEEP_SPOTS[0]);
    expect(pickSleepSpot(() => 5)).toBe(SLEEP_SPOTS[2]);
  });

  it("knows benches and the dock", () => {
    expect(SIT_SPOTS.length).toBeGreaterThanOrEqual(3);
    for (const spot of SIT_SPOTS) expect(nearSitSpot(spot.x, spot.z)).toBe(true);
    expect(nearSitSpot(999, 999)).toBe(false);
  });

  it("lists sniff and butterfly zones that exist", () => {
    const ids = new Set(ZONES.map((z) => z.id));
    for (const id of [...SNIFF_ZONES, ...BUTTERFLY_ZONES]) expect(ids.has(id)).toBe(true);
    expect(SNIFF_ZONES).toContain("garden");
    expect(BUTTERFLY_ZONES).toContain("meadow");
  });

  it("keeps every sleep and sit spot on walkable ground", () => {
    for (const spot of SLEEP_SPOTS) {
      expect(footing(spot.x, spot.z).ok, `sleep ${spot.x},${spot.z}`).toBe(true);
    }
    for (const spot of SIT_SPOTS) {
      expect(footing(spot.x, spot.z).ok, `sit ${spot.x},${spot.z}`).toBe(true);
    }
  });

  it("gazes at the nearest undiscovered wonder and ignores found ones", () => {
    const garden = ZONES.find((z) => z.id === "garden")!;
    const found = ZONES.filter((z) => z.id !== "garden").map((z) => z.id);
    const hint = nearestWonder(garden.at[0] + 1, garden.at[1] + 1, found);
    expect(hint?.zone).toBe("garden");
    expect(hint!.distance).toBeCloseTo(Math.hypot(1, 1), 5);
    expect(hint!.yaw).toBeCloseTo(Math.atan2(-1, -1), 5);
    expect(nearestWonder(0, 0, ZONES.map((z) => z.id))).toBeNull();
  });
});
