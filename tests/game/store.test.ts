import { beforeEach, describe, expect, it } from "vitest";
import { useGameStore } from "../../src/store";
import { dealCareDay } from "../../src/game/care";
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
    flowers: s.flowers,
    flowersGiven: s.flowersGiven,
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
    careDay: s.careDay,
    careMoments: s.careMoments,
    careDone: s.careDone,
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
    state().collectFlower();
    state().giveFlower();
    state().toggleEquipped("flower_crown");
    state().toggleEquipped("glasses");
    state().setSetting("sound", false);

    const before = snapshot();
    const restored = migrateSave(JSON.parse(JSON.stringify(before)), SAVE_VERSION);
    expect(restored).toEqual(before);
    expect(restored.inventory).toBe(5);
    expect(restored.lifetimeBerries).toBe(7);
    expect(restored.fedCount).toBe(2);
    expect(restored.flowers).toBe(0);
    expect(restored.flowersGiven).toBe(1);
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

describe("Mochiko store actions", () => {
  it("kisses, respects cooldown, and marks her met", () => {
    useGameStore.setState({ softness: 50, kissedAt: 0, smooches: 0, met: false });
    const first = state().kiss();
    expect(first).toEqual({ softness: 85, revived: false, cooled: false });
    expect(state().smooches).toBe(1);
    expect(state().met).toBe(true);
    expect(state().softness).toBe(85);
    const second = state().kiss();
    expect(second.cooled).toBe(true);
    expect(state().smooches).toBe(1);
  });

  it("revives Mochiko from dormant with a kiss", () => {
    useGameStore.setState({ softness: 10, kissedAt: 0, revives: 0 });
    const result = state().kiss();
    expect(result).toEqual({ softness: 45, revived: true, cooled: false });
    expect(state().revives).toBe(1);
  });

  it("feeds Mochiko from the bag and refuses when empty", () => {
    useGameStore.setState({ softness: 60, met: false });
    expect(state().feedHer()).toBe(false);
    state().collectBerry();
    expect(state().feedHer()).toBe(true);
    expect(state().inventory).toBe(0);
    expect(state().softness).toBe(85);
    expect(state().fedCount).toBe(1);
    expect(state().met).toBe(true);
    expect(state().feedHer()).toBe(false);
  });

  it("collects wildflowers and gives them to Mochiko for softness", () => {
    useGameStore.setState({ softness: 60, met: false, flowers: 0, flowersGiven: 0 });
    expect(state().giveFlower()).toBe(false);
    state().collectFlower();
    state().collectFlower();
    expect(state().flowers).toBe(2);
    expect(state().giveFlower()).toBe(true);
    expect(state().flowers).toBe(1);
    expect(state().flowersGiven).toBe(1);
    expect(state().softness).toBe(75);
    expect(state().met).toBe(true);
    useGameStore.setState({ softness: 95 });
    expect(state().giveFlower()).toBe(true);
    expect(state().softness).toBe(100);
    expect(state().giveFlower()).toBe(false);
  });

  it("toggles carrying and marks her met", () => {
    expect(state().carry).toBe(false);
    state().carryHer(true);
    expect(state().carry).toBe(true);
    state().carryHer(false);
    expect(state().carry).toBe(false);
    state().meetHer();
    expect(state().met).toBe(true);
  });
});

describe("Mochiko daily care", () => {
  it("deals three moments on open and keeps an unfinished day", () => {
    state().openCareDay();
    expect(state().careDay).toBe(1);
    expect(state().careMoments).toEqual(dealCareDay(1));
    const moments = state().careMoments;
    state().openCareDay();
    expect(state().careDay).toBe(1);
    expect(state().careMoments).toEqual(moments);
  });

  it("completes instant moments only on successful matching actions", () => {
    useGameStore.setState({
      careDay: 1,
      careMoments: ["kiss", "carry", "berry"],
      careDone: [],
      kissedAt: 0,
      inventory: 0,
      softness: 60,
    });
    const first = state().kiss();
    expect(first.cooled).toBe(false);
    expect(state().careDone).toEqual(["kiss"]);
    state().kiss();
    expect(state().careDone).toEqual(["kiss"]);
    expect(state().feedHer()).toBe(false);
    expect(state().careDone).toEqual(["kiss"]);
    state().collectBerry();
    expect(state().feedHer()).toBe(true);
    expect(state().careDone).toEqual(["kiss", "berry"]);
  });

  it("ignores moments that are not part of today and never duplicates", () => {
    useGameStore.setState({
      careDay: 1,
      careMoments: ["carry", "stroll", "kiss"],
      careDone: [],
      flowers: 2,
      softness: 60,
    });
    expect(state().noteCareMoment("berry")).toBe(false);
    expect(state().careDone).toEqual([]);
    expect(state().noteCareMoment("carry")).toBe(true);
    expect(state().noteCareMoment("carry")).toBe(false);
    expect(state().giveFlower()).toBe(true);
    expect(state().careDone).toEqual(["carry"]);
  });

  it("rolls a fresh day after a complete day and clears done", () => {
    useGameStore.setState({
      careDay: 1,
      careMoments: ["carry", "stroll", "kiss"],
      careDone: [],
    });
    for (const id of ["carry", "stroll", "kiss"] as const) state().noteCareMoment(id);
    expect(state().careDone).toEqual(["carry", "stroll", "kiss"]);
    state().openCareDay();
    expect(state().careDay).toBe(2);
    expect(state().careMoments).toEqual(dealCareDay(2));
    expect(state().careDone).toEqual([]);
    state().rollCareDay();
    expect(state().careDay).toBe(3);
    expect(state().careMoments).toEqual(dealCareDay(3));
    expect(state().careDone).toEqual([]);
  });

  it("deals only one new day per open after a complete day", () => {
    useGameStore.setState({
      careDay: 4,
      careMoments: ["carry", "stroll", "kiss"],
      careDone: ["carry", "stroll", "kiss"],
    });
    state().openCareDay();
    expect(state().careDay).toBe(5);
    const moments = state().careMoments;
    state().openCareDay();
    expect(state().careDay).toBe(5);
    expect(state().careMoments).toEqual(moments);
    expect(state().careDone).toEqual([]);
  });
});
