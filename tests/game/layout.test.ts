import { describe, expect, it } from "vitest";
import {
  ISLAND_RADIUS,
  isInsideIsland,
  LANDMARKS,
  STRAWBERRY_SPOTS,
  ZONES,
} from "../../src/world/layout";

describe("island layout", () => {
  it("has ten strawberry spots", () => {
    expect(STRAWBERRY_SPOTS).toHaveLength(10);
  });

  it("places every strawberry inside the island boundary", () => {
    for (const spot of STRAWBERRY_SPOTS) {
      expect(isInsideIsland(spot.x, spot.z)).toBe(true);
    }
  });

  it("keeps the spawn landmark at the centre", () => {
    expect(LANDMARKS.spawn).toEqual({ x: 0, z: 0 });
  });

  it("defines all eight zones", () => {
    expect(ZONES).toHaveLength(8);
    expect(ISLAND_RADIUS).toBeGreaterThan(0);
  });
});
