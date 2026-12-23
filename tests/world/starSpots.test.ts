import { describe, expect, it } from "vitest";
import { STAR_ORDER } from "../../src/game/stars";
import { PUDDLES, STAR_SIGNS, STAR_SPOTS, SKIP_TARGETS, SANDCASTLE_AT } from "../../src/world/starSpots";
import { BRIDGE, footing, onSand, terrain } from "../../src/world/layout";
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

describe("keepsake star spots", () => {
  it("has one spot per star in matching order", () => {
    expect(STAR_SPOTS.map((s) => s.id)).toEqual([...STAR_ORDER]);
    for (const s of STAR_SPOTS) {
      expect(Number.isFinite(s.y)).toBe(true);
      expect(s.radius).toBeGreaterThan(2);
      expect(footing(s.at[0], s.at[1]).ok).toBe(true);
    }
  });

  it("every star spot can be reached by walking", () => {
    for (const spot of STAR_SPOTS) {
      let ok = walkable(spot.at[0], spot.at[1]);
      for (let r = 0.8; r <= spot.radius && !ok; r += 0.6) {
        for (let i = 0; i < 16 && !ok; i++) {
          const a = (i / 16) * Math.PI * 2;
          const x = spot.at[0] + Math.cos(a) * r;
          const z = spot.at[1] + Math.sin(a) * r;
          if (Math.abs(footing(x, z).y - spot.y) < 2.5 && walkable(x, z)) ok = true;
        }
      }
      expect(ok, spot.id).toBe(true);
    }
  });

  it("pond skip targets land on the pond and the bridge spot is on the bridge", () => {
    for (const [x, z] of SKIP_TARGETS) {
      expect(Math.hypot(x - BRIDGE.x, z - BRIDGE.z)).toBeGreaterThan(2);
    }
    const pond = STAR_SPOTS.find((s) => s.id === "pond")!;
    expect(pond.at).toEqual([BRIDGE.x, BRIDGE.z]);
  });

  it("places the sandcastle on the beach beside the patting spot", () => {
    expect(onSand(SANDCASTLE_AT[0], SANDCASTLE_AT[1])).toBe(true);
    expect(Math.abs(terrain(SANDCASTLE_AT[0], SANDCASTLE_AT[1]))).toBeLessThan(4);
  });

  it("has a hint sign for every place and puddles on the paths", () => {
    expect(STAR_SIGNS.map((s) => s.id)).toEqual([...STAR_ORDER]);
    for (const sign of STAR_SIGNS) {
      expect(footing(sign.at[0], sign.at[1]).ok).toBe(true);
    }
    expect(PUDDLES.length).toBeGreaterThanOrEqual(4);
    for (const p of PUDDLES) expect(Number.isFinite(p.y)).toBe(true);
  });
});
