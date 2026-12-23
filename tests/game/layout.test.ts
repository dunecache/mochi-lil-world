import { describe, expect, it } from "vitest";
import { ZONES, footing, inland, rim, zoneById, type ZoneId } from "../../src/world/layout";

const ZONE_IDS: ZoneId[] = [
  "garden",
  "cottage",
  "meadow",
  "strawberry",
  "grove",
  "pond",
  "beach",
  "stars",
];

describe("island layout", () => {
  it("defines all eight zones once", () => {
    expect(ZONES).toHaveLength(8);
    expect(ZONES.map((zone) => zone.id).sort()).toEqual([...ZONE_IDS].sort());
  });

  it("places every land zone inside the coastline", () => {
    for (const zone of ZONES) {
      if (zone.id === "stars") continue;
      expect(inland(zone.at[0], zone.at[1])).toBeGreaterThan(zone.radius * 0.5);
      expect(zone.radius).toBeGreaterThan(0);
    }
    // The secret Starry Island floats offshore, reached by the cloud stairs.
    expect(inland(zoneById.stars.at[0], zoneById.stars.at[1])).toBeLessThan(0);
  });

  it("has a walkable spawn for every zone", () => {
    for (const zone of ZONES) {
      const stand = footing(zone.spawn[0], zone.spawn[1]);
      expect(stand.ok).toBe(true);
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
});
