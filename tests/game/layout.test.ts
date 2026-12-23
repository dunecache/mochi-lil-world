import { describe, expect, it } from "vitest";
import {
  DOCK,
  MAIN_PATH,
  SIDE_PATHS,
  STAIR,
  STARS,
  BIOMES,
  CREEK_CROSSING,
  CREEK_JETTY,
  CREEK_SINGING,
  FOREST_ELDEST,
  FOREST_GROVE,
  FOREST_LOG,
  FOREST_PATH,
  GATEWAYS,
  HOLLOW_LANTERNS,
  HOLLOW_PATH,
  HOLLOW_SWING,
  HOLLOW_TREE,
  LAGOON_JETTY,
  MEADOW_HERO_TREE,
  MEADOW_PATH,
  MEADOW_RIBBON_SPOTS,
  MEADOW_WINDMILL,
  ZONES,
  biomeAt,
  distToLine,
  footing,
  inland,
  rim,
  zoneById,
  type ZoneId,
} from "../../src/world/layout";

const ZONE_IDS: ZoneId[] = [
  "garden",
  "cottage",
  "meadow",
  "strawberry",
  "grove",
  "pond",
  "beach",
  "stars",
  "whispering-meadow",
  "mushroom-forest",
  "crystal-creek",
  "hidden-blue",
  "ancient-hollow",
];

describe("island layout", () => {
  it("defines all thirteen zones once", () => {
    expect(ZONES).toHaveLength(13);
    expect(ZONES.map((zone) => zone.id).sort()).toEqual([...ZONE_IDS].sort());
  });

  it("places every land zone inside the coastline", () => {
    for (const zone of ZONES) {
      if (zone.id === "stars") continue;
      // Biome zones live on their own discs beyond the rim (Phase 4).
      if (BIOMES.some((b) => b.id === zone.id)) {
        expect(biomeAt(zone.at[0], zone.at[1])?.id).toBe(zone.id);
        expect(zone.radius).toBeGreaterThan(0);
        continue;
      }
      expect(inland(zone.at[0], zone.at[1])).toBeGreaterThan(zone.radius * 0.5);
      expect(zone.radius).toBeGreaterThan(0);
    }
    // The secret Starry Island floats offshore, reached by the cloud stairs.
    expect(inland(zoneById.stars.at[0], zoneById.stars.at[1])).toBeLessThan(0);
  });

  it("lands every biome gateway on dry footing", () => {
    for (const g of GATEWAYS) {
      const end = g.points[g.points.length - 1];
      const start = g.points[0];
      expect(footing(end[0], end[1]).ok, `gateway ${g.id} landing (${end})`).toBe(true);
      expect(footing(start[0], start[1]).ok, `gateway ${g.id} start (${start})`).toBe(true);
    }
  });

  it("keeps the Whispering Meadow landmarks on dry disc footing", () => {
    expect(footing(MEADOW_WINDMILL[0], MEADOW_WINDMILL[1]).ok, "windmill").toBe(true);
    expect(footing(MEADOW_HERO_TREE[0], MEADOW_HERO_TREE[1]).ok, "hero tree").toBe(true);
    for (const [x, z] of MEADOW_PATH) expect(footing(x, z).ok, `meadow path (${x}, ${z})`).toBe(true);
    for (const spot of MEADOW_RIBBON_SPOTS) expect(footing(spot.at[0], spot.at[1]).ok, `ribbon pole (${spot.at})`).toBe(true);
  });

  it("keeps the Mushroom Forest landmarks on dry disc footing", () => {
    expect(footing(FOREST_ELDEST[0], FOREST_ELDEST[1]).ok, "eldest cap").toBe(true);
    expect(footing(FOREST_LOG.at[0], FOREST_LOG.at[1]).ok, "fallen log").toBe(true);
    for (const [x, z] of FOREST_PATH) expect(footing(x, z).ok, `forest path (${x}, ${z})`).toBe(true);
    for (const [x, z] of FOREST_GROVE) expect(footing(x, z).ok, `glow grove (${x}, ${z})`).toBe(true);
  });

  it("keeps the Crystal Creek landmarks on dry disc footing", () => {
    expect(footing(CREEK_SINGING[0], CREEK_SINGING[1]).ok, "singing crystals").toBe(true);
    expect(footing(CREEK_JETTY.at[0], CREEK_JETTY.at[1]).ok, "jetty bank").toBe(true);
    expect(footing(CREEK_CROSSING[0], CREEK_CROSSING[1] - 3.4).ok, "crossing north bank").toBe(true);
    expect(footing(CREEK_CROSSING[0], CREEK_CROSSING[1] + 3.4).ok, "crossing south bank").toBe(true);
  });

  it("keeps the Hidden Blue landmarks on dry footing", () => {
    expect(footing(LAGOON_JETTY.at[0], LAGOON_JETTY.at[1]).ok, "lagoon jetty shore").toBe(true);
    const disc = BIOMES.find((b) => b.id === "hidden-blue")!;
    expect(footing(disc.center[0], disc.center[1]).ok, "quiet islet cairn").toBe(true);
    const home = Math.atan2(28 - disc.center[1], 36 - disc.center[0]);
    const lipX = disc.center[0] + Math.cos(home) * 12.2;
    const lipZ = disc.center[1] + Math.sin(home) * 12.2;
    expect(footing(lipX, lipZ).ok, "lip boardwalk").toBe(true);
  });

  it("keeps the Ancient Hollow landmarks on dry disc footing", () => {
    expect(footing(HOLLOW_TREE[0], HOLLOW_TREE[1]).ok, "first tree").toBe(true);
    expect(footing(HOLLOW_SWING[0], HOLLOW_SWING[1]).ok, "swing").toBe(true);
    for (const [x, z] of HOLLOW_PATH) expect(footing(x, z).ok, `hollow path (${x}, ${z})`).toBe(true);
    for (const l of HOLLOW_LANTERNS) expect(footing(l.at[0], l.at[1]).ok, `lantern (${l.at})`).toBe(true);
  });

  it("has a walkable spawn for every zone", () => {
    for (const zone of ZONES) {
      const stand = footing(zone.spawn[0], zone.spawn[1]);
      expect(stand.ok, `${zone.id} spawn (${zone.spawn})`).toBe(true);
      expect(stand.y).toBeGreaterThan(-0.05);
    }
  });

  it("gives every zone a postcard camera", () => {
    for (const zone of ZONES) {
      expect(zone.view.distance).toBeGreaterThan(5);
      expect(Number.isFinite(zone.view.yaw)).toBe(true);
      expect(Number.isFinite(zone.view.pitch)).toBe(true);
    }
  });

  it("keeps the coast radius in the 40–60 unit band", () => {
    for (let i = 0; i < 64; i++) {
      const edge = rim((i / 64) * Math.PI * 2);
      expect(edge).toBeGreaterThan(38);
      expect(edge).toBeLessThan(62);
    }
  });

  it("exposes zones by id", () => {
    expect(zoneById.cottage.name).toBe("Cottage Hill");
    expect(zoneById.stars.at).toEqual([-37, -51]);
  });

  it("keeps Mochi on the island unless he is on the dock or cloud stairs", () => {
    for (let i = 0; i < 64; i++) {
      const theta = (i / 64) * Math.PI * 2;
      const r = rim(theta) + 6;
      const x = Math.cos(theta) * r;
      const z = Math.sin(theta) * r;
      // The dock, the floating Starry Island, and the biome causeways are
      // the only footings past the coast (causeways sit within 6m of the rim).
      if (x > 22 && z > 31) continue;
      if (Math.hypot(x - STARS.x, z - STARS.z) < STARS.r + 4) continue;
      if (biomeAt(x, z)) continue;
      // stepping-stone causeways to the biome discs hug the coast too
      const nearGateway = GATEWAYS.some((g) => distToLine(g.points, x, z).d < 1.8);
      if (nearGateway) continue;
      expect(footing(x, z).ok, `angle ${i}: ${x.toFixed(1)}, ${z.toFixed(1)}`).toBe(false);
    }
    const dockEnd = footing(
      DOCK.from[0] + (DOCK.to[0] - DOCK.from[0]) * 0.8,
      DOCK.from[1] + (DOCK.to[1] - DOCK.from[1]) * 0.8,
    );
    expect(dockEnd.ok).toBe(true);
  });

  it("keeps every path walkable from the garden to the zones", () => {
    for (const path of [MAIN_PATH, ...SIDE_PATHS]) {
      for (let i = 0; i < path.points.length; i += 4) {
        const [x, z] = path.points[i];
        expect(footing(x, z).ok).toBe(true);
      }
    }
  });

  it("rises from the grove along the cloud stairs to the Starry Island", () => {
    const pts = STAIR.points;
    const ys: number[] = [];
    for (let i = 0; i < pts.length; i += Math.max(1, Math.floor(pts.length / 18))) {
      const [x, z] = pts[i];
      const at = footing(x, z);
      expect(at.ok).toBe(true);
      ys.push(at.y);
    }
    expect(ys[ys.length - 1]).toBeGreaterThan(ys[0] + 8);
    expect(footing(...zoneById.stars.spawn).ok).toBe(true);
    expect(footing(...zoneById.stars.spawn).y).toBeCloseTo(STARS.y + 0.9, 0);
  });
});
