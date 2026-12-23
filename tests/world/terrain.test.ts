import { describe, expect, it } from "vitest";
import {
  BRIDGE,
  COTTAGE,
  MAIN_PATH,
  POND_LEVEL,
  STARS,
  ZONES,
  bridgeDeck,
  footing,
  pondDist,
  rim,
  starsGround,
  terrain,
  terrainNormal,
} from "../../src/world/layout";
import { plantIsland } from "../../src/world/scatter";

const garden = ZONES.find((zone) => zone.id === "garden")!;

describe("island terrain", () => {
  it("is finite and deterministic across the island", () => {
    for (let x = -55; x <= 55; x += 5) {
      for (let z = -55; z <= 55; z += 5) {
        const h = terrain(x, z);
        expect(Number.isFinite(h)).toBe(true);
        expect(terrain(x, z)).toBe(h);
      }
    }
  });

  it("raises Cottage Hill well above the Welcome Garden", () => {
    const hill = terrain(COTTAGE[0], COTTAGE[1]);
    const start = terrain(garden.spawn[0], garden.spawn[1]);
    expect(hill).toBeGreaterThan(start + 4);
  });

  it("carves the pond below its water level", () => {
    expect(terrain(28.4, -9)).toBeLessThan(POND_LEVEL - 0.5);
    expect(pondDist(28.4, -9)).toBeLessThan(0);
  });

  it("keeps the sandy beach above the sea in the middle", () => {
    expect(terrain(31, 24)).toBeGreaterThan(0.2);
  });

  it("lets the beach slope under the sea past the shoreline", () => {
    const theta = Math.atan2(27, 27);
    const r = rim(theta) + 3;
    expect(terrain(Math.cos(theta) * r, Math.sin(theta) * r)).toBeLessThan(0);
  });

  it("returns unit-length surface normals", () => {
    for (const [x, z] of [
      [0, 0],
      [0, -5],
      [-28, 5],
      [24, -9],
    ]) {
      const [nx, ny, nz] = terrainNormal(x, z);
      expect(Math.hypot(nx, ny, nz)).toBeCloseTo(1, 5);
      expect(ny).toBeGreaterThan(0);
    }
  });
});

describe("walkable footing", () => {
  it("marks the pond and the open sea as off limits", () => {
    expect(footing(28.4, -9).ok).toBe(false);
    expect(footing(10, 0).ok).toBe(true);
    const beyond = rim(0) + 5;
    expect(footing(beyond, 0).ok).toBe(false);
  });

  it("walks over the bridge across the pond", () => {
    const at = footing(BRIDGE.x, BRIDGE.z);
    expect(at.ok).toBe(true);
    expect(at.y).toBeGreaterThanOrEqual(bridgeDeck(BRIDGE.z));
  });

  it("stands on the Starry Island and along the main path", () => {
    const stars = footing(STARS.x, STARS.z);
    expect(stars.ok).toBe(true);
    expect(stars.y).toBe(starsGround(STARS.x, STARS.z));

    const [px, pz] = MAIN_PATH.points[40];
    expect(footing(px, pz).ok).toBe(true);
  });
});

describe("island planting", () => {
  it("is deterministic for the fixed seed", () => {
    const a = plantIsland(0.15);
    const b = plantIsland(0.15);
    const counts = (plan: ReturnType<typeof plantIsland>) =>
      Object.fromEntries(Object.entries(plan.spots).map(([kind, spots]) => [kind, spots.length]));
    expect(counts(a)).toEqual(counts(b));
    expect(a.solids).toEqual(b.solids);
    expect(a.lamps).toEqual(b.lamps);
    expect(Object.keys(a.spots).length).toBeGreaterThan(20);
    expect(a.solids.length).toBeGreaterThan(40);
  });
});
