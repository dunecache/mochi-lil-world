import { describe, expect, it } from "vitest";
import { ISLAND_RADIUS } from "../../src/world/layout";
import { LANDMARKS } from "../../src/world/layout";
import {
  BEACH,
  WATER_LEVEL,
  islandRadiusAt,
  terrainHeight,
} from "../../src/world/terrain";

const PAD_KEYS = ["spawn", "cottage", "farm", "meadow", "grove"] as const;

describe("island terrain", () => {
  it("keeps the coastline near the gameplay radius", () => {
    for (let i = 0; i < 64; i++) {
      const edge = islandRadiusAt((i / 64) * Math.PI * 2);
      expect(edge).toBeGreaterThan(ISLAND_RADIUS - 1.2);
      expect(edge).toBeLessThan(ISLAND_RADIUS + 1.2);
    }
  });

  it("is flat at each landmark pad", () => {
    for (const key of PAD_KEYS) {
      const { x, z } = LANDMARKS[key];
      const centre = terrainHeight(x, z);
      for (const [dx, dz] of [
        [0.5, 0],
        [0, 0.5],
      ]) {
        expect(Math.abs(terrainHeight(x + dx, z + dz) - centre)).toBeLessThan(0.06);
      }
    }
  });

  it("raises the cottage hill above the welcome garden", () => {
    expect(terrainHeight(LANDMARKS.cottage.x, LANDMARKS.cottage.z)).toBeGreaterThan(
      terrainHeight(LANDMARKS.spawn.x, LANDMARKS.spawn.z) + 0.4,
    );
  });

  it("sinks the pond centre below the water plane", () => {
    expect(terrainHeight(LANDMARKS.pond.x, LANDMARKS.pond.z)).toBeLessThan(WATER_LEVEL - 0.15);
  });

  it("keeps the spawn, farm and beach pads above water", () => {
    expect(terrainHeight(0, 0)).toBeGreaterThan(WATER_LEVEL + 0.2);
    expect(terrainHeight(LANDMARKS.farm.x, LANDMARKS.farm.z)).toBeGreaterThan(WATER_LEVEL + 0.2);
    expect(terrainHeight(BEACH.x, BEACH.z)).toBeGreaterThan(WATER_LEVEL + 0.1);
  });

  it("drops under water beyond the shoreline", () => {
    expect(terrainHeight(16, 0)).toBeLessThan(WATER_LEVEL);
    expect(terrainHeight(0, 16)).toBeLessThan(WATER_LEVEL);
  });

  it("returns finite heights across the island", () => {
    for (let x = -14; x <= 14; x += 2) {
      for (let z = -14; z <= 14; z += 2) {
        expect(Number.isFinite(terrainHeight(x, z))).toBe(true);
      }
    }
  });
});
