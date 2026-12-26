import { describe, expect, it } from "vitest";
import { FLOWER_PICK_RADIUS, FLOWER_SPOTS } from "../../src/world/flowers";
import { FLOWER_SPOT_COUNT } from "../../src/game/progression";
import { footing, terrain } from "../../src/world/layout";
import { furnitureSolids, plantIsland, pushOut } from "../../src/world/scatter";

const plan = plantIsland(1);
const solids = [...plan.solids, ...furnitureSolids()];

function walkable(x: number, z: number) {
  if (!footing(x, z).ok) return false;
  const jx = x + 0.001;
  const jz = z + 0.001;
  const [px, pz] = pushOut(solids, jx, jz, 0.45);
  return Math.hypot(px - jx, pz - jz) < 0.06;
}

describe("flower spots on the island", () => {
  it("has twelve unique spots with valid flower kinds", () => {
    expect(FLOWER_SPOTS).toHaveLength(FLOWER_SPOT_COUNT);
    const keys = new Set(FLOWER_SPOTS.map((s) => `${s.x},${s.z}`));
    expect(keys.size).toBe(FLOWER_SPOT_COUNT);
    for (const spot of FLOWER_SPOTS) {
      expect(Number.isFinite(terrain(spot.x, spot.z))).toBe(true);
      expect(spot.kind.length).toBeGreaterThan(2);
    }
  });

  it("every spot can be reached from walkable ground", () => {
    const R = FLOWER_PICK_RADIUS;
    for (const spot of FLOWER_SPOTS) {
      let reachable = false;
      for (let dz = -R; dz <= R && !reachable; dz += 0.2) {
        for (let dx = -R; dx <= R; dx += 0.2) {
          if (dx * dx + dz * dz > R * R) continue;
          if (walkable(spot.x + dx, spot.z + dz)) {
            reachable = true;
            break;
          }
        }
      }
      expect(reachable, `spot ${spot.x},${spot.z}`).toBe(true);
    }
  });
});
