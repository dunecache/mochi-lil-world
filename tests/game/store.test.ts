import { beforeEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../src/store";
import {
  migrateSave,
  SAVE_VERSION,
  type SaveData,
} from "../../src/game/save";

const state = () => useGameStore.getState();

const snapshot = (): SaveData => {
  const s = state();
  return {
    version: SAVE_VERSION,
    started: s.started,
    stars: s.stars,
    collectedIds: s.collectedIds,
    inventory: s.inventory,
    lifetimeBerries: s.lifetimeBerries,
    fedCount: s.fedCount,
    unlocked: s.unlocked,
    equipped: s.equipped,
    pets: s.pets,
    settings: s.settings,
    endingSeen: s.endingSeen,
    softness: s.softness,
    smooches: s.smooches,
    met: s.met,
    revives: s.revives,
    kissedAt: s.kissedAt,
    carry: s.carry,
  };
};

beforeEach(() => {
  state().reset();
});

describe("game store berries and wardrobe", () => {
  it("unlocks outfits at 3, 6 and 10 lifetime berries", () => {
    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual(["flower_crown"]);
    expect(state().inventory).toBe(3);
    expect(state().lifetimeBerries).toBe(3);
    expect(state().unlocked).toEqual(["flower_crown"]);

    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual(["glasses"]);

    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual([]);
    expect(state().collectBerry()).toEqual(["wizard_hat"]);
    expect(state().inventory).toBe(10);
    expect(state().lifetimeBerries).toBe(10);
    expect(state().unlocked).toEqual(["flower_crown", "glasses", "wizard_hat"]);
  });

  it("feeds Mochi from the bag and refuses when empty", () => {
    expect(state().feedBerry()).toBe(false);
    state().collectBerry();
    state().collectBerry();
    expect(state().feedBerry()).toBe(true);
    expect(state().inventory).toBe(1);
    expect(state().fedCount).toBe(1);
    expect(state().feedBerry()).toBe(true);
    expect(state().inventory).toBe(0);
    expect(state().fedCount).toBe(2);
    expect(state().feedBerry()).toBe(false);
    expect(state().lifetimeBerries).toBe(2);
  });

  it("equips and takes off only unlocked outfits", () => {
    state().toggleEquipped("flower_crown");
    expect(state().equipped).toEqual([]);

    for (let i = 0; i < 3; i++) state().collectBerry();
    state().toggleEquipped("flower_crown");
    expect(state().equipped).toEqual(["flower_crown"]);
    state().toggleEquipped("glasses");
    expect(state().equipped).toEqual(["flower_crown"]);
    state().toggleEquipped("flower_crown");
    expect(state().equipped).toEqual([]);
  });

  it("round trips progress through JSON and migrateSave", () => {
    for (let i = 0; i < 7; i++) state().collectBerry();
    state().feedBerry();
    state().feedBerry();
    state().toggleEquipped("flower_crown");
    state().toggleEquipped("glasses");
    state().setSetting("sound", false);

    const before = snapshot();
    const restored = migrateSave(JSON.parse(JSON.stringify(before)), SAVE_VERSION);
    expect(restored).toEqual(before);
    expect(restored.inventory).toBe(5);
    expect(restored.lifetimeBerries).toBe(7);
    expect(restored.fedCount).toBe(2);
    expect(restored.unlocked).toEqual(["flower_crown", "glasses"]);
    expect(restored.equipped).toEqual(["flower_crown", "glasses"]);
    expect(restored.settings.sound).toBe(false);
  });

  it("migrateSave fills in earned outfits and drops locked ones", () => {
    const migrated = migrateSave(
      {
        lifetimeBerries: 6,
        unlocked: [],
        equipped: ["glasses", "wizard_hat"],
      },
      0,
    );
    expect(migrated.unlocked).toEqual(["flower_crown", "glasses"]);
    expect(migrated.equipped).toEqual(["glasses"]);
  });

  it("counts pets and persists affection", () => {
    expect(state().pets).toBe(0);
    state().addPet();
    expect(state().pets).toBe(1);
    state().addPet(4.9);
    expect(state().pets).toBe(5);
    state().addPet(-10);
    expect(state().pets).toBe(0);
    state().addPet(7);

    const restored = migrateSave(
      JSON.parse(JSON.stringify(snapshot())),
      SAVE_VERSION,
    );
    expect(restored.pets).toBe(7);
    expect(snapshot().pets).toBe(7);
  });

  it("remembers that the first-run tips are done", () => {
    expect(state().started).toBe(false);
    state().markStarted();
    expect(state().started).toBe(true);
  });
});
