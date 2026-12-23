import { describe, expect, it } from "vitest";
import { BERRY_PICK_RADIUS, BERRY_SPOTS } from "../../src/world/berries";
import { BERRY_SPOT_COUNT } from "../../src/game/progression";
import { footing, terrain, zoneById } from "../../src/world/layout";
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

describe("berry spots on the island", () => {
  it("has ten unique spots in the strawberry garden", () => {
    expect(BERRY_SPOTS).toHaveLength(BERRY_SPOT_COUNT);
    const keys = new Set(BERRY_SPOTS.map((s) => `${s.x},${s.z}`));
    expect(keys.size).toBe(BERRY_SPOT_COUNT);
    const zone = zoneById.strawberry;
    for (const spot of BERRY_SPOTS) {
      const d = Math.hypot(spot.x - zone.at[0], spot.z - zone.at[1]);
      expect(d, `${spot.x},${spot.z}`).toBeLessThan(zone.radius + 1);
      expect(Number.isFinite(terrain(spot.x, spot.z))).toBe(true);
    }
  });

  it("every spot can be reached from walkable ground", () => {
    const R = BERRY_PICK_RADIUS;
    for (const spot of BERRY_SPOTS) {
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
