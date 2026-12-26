import { describe, expect, it } from "vitest";
import {
  defaultSave,
  migrateSave,
  SAVE_VERSION,
  type SaveData,
} from "../../src/game/save";

describe("save schema", () => {
  it("defaults are empty and valid", () => {
    const save = defaultSave();
    expect(save.version).toBe(SAVE_VERSION);
    expect(save.stars).toEqual([]);
    expect(save.inventory).toBe(0);
    expect(save.pets).toBe(0);
    expect(save.settings.quality).toBe("high");
  });

  it("migrates garbage input to defaults", () => {
    expect(migrateSave(null, 0)).toEqual(defaultSave());
    expect(migrateSave("nope", 0)).toEqual(defaultSave());
  });

  it("keeps valid fields and drops invalid ones", () => {
    const persisted = {
      version: 0,
      stars: ["meadow", "meadow", 3],
      inventory: 2,
      lifetimeBerries: -5,
      unlocked: ["glasses", "cape"],
      equipped: ["glasses"],
      settings: { sound: false, music: "yes", quality: "ultra" },
      endingSeen: true,
    };
    const migrated = migrateSave(persisted, 0);
    const expected: SaveData = {
      ...defaultSave(),
      stars: ["meadow"],
      inventory: 2,
      unlocked: ["glasses"],
      equipped: ["glasses"],
      settings: { sound: false, music: true, quality: "high" },
      endingSeen: true,
    };
    expect(migrated).toEqual(expected);
  });

  it("migrates pets from older saves and sanitizes bad values", () => {
    expect(SAVE_VERSION).toBe(6);
    expect(migrateSave({ pets: 7 }, 1).pets).toBe(7);
    expect(migrateSave({ pets: 4.9 }, 1).pets).toBe(4);
    expect(migrateSave({ pets: -2 }, 0).pets).toBe(0);
    expect(migrateSave({ pets: "lots" }, 0).pets).toBe(0);
    expect(migrateSave({ version: 0 }, 0).pets).toBe(0);
  });

  it("tracks whether first-run tips were passed and infers it for older saves", () => {
    expect(defaultSave().started).toBe(false);
    expect(migrateSave({ version: 0 }, 0).started).toBe(false);
    expect(migrateSave({ started: true }, SAVE_VERSION).started).toBe(true);
    expect(migrateSave({ started: "yes" }, SAVE_VERSION).started).toBe(false);
    expect(migrateSave({ pets: 2 }, 1).started).toBe(true);
    expect(migrateSave({ lifetimeBerries: 1 }, 1).started).toBe(true);
  });

  it("always returns the current schema version", () => {
    expect(migrateSave({ version: 0 }, 0).version).toBe(SAVE_VERSION);
  });

  it("migrates v3 saves into v4 Mochiko defaults", () => {
    const migrated = migrateSave({ version: 3 }, 3);
    expect(migrated.softness).toBe(100);
    expect(migrated.smooches).toBe(0);
    expect(migrated.met).toBe(false);
    expect(migrated.revives).toBe(0);
    expect(migrated.kissedAt).toBe(0);
    expect(migrated.carry).toBe(false);
    expect(migrated.flowers).toBe(0);
    expect(migrated.flowersGiven).toBe(0);
  });

  it("migrates v4 saves with empty flower counts and sanitizes flower values", () => {
    const migrated = migrateSave({ version: 4, flowers: 3, flowersGiven: 2 }, 4);
    expect(migrated.flowers).toBe(3);
    expect(migrated.flowersGiven).toBe(2);
    const bad = migrateSave({ version: 4, flowers: -2, flowersGiven: "many" }, 4);
    expect(bad.flowers).toBe(0);
    expect(bad.flowersGiven).toBe(0);
  });

  it("migrates v5 saves with an empty care day", () => {
    const migrated = migrateSave({ version: 5, softness: 80 }, 5);
    expect(migrated.careDay).toBe(0);
    expect(migrated.careMoments).toEqual([]);
    expect(migrated.careDone).toEqual([]);
  });

  it("round-trips a valid care day and sanitizes bad care data", () => {
    const valid = migrateSave(
      {
        version: 6,
        careDay: 3,
        careMoments: ["kiss", "carry", "berry"],
        careDone: ["kiss"],
      },
      6,
    );
    expect(valid.careDay).toBe(3);
    expect(valid.careMoments).toEqual(["kiss", "carry", "berry"]);
    expect(valid.careDone).toEqual(["kiss"]);

    const bad = migrateSave(
      {
        version: 6,
        careDay: -2,
        careMoments: ["kiss", "nope", "kiss", "berry", "flower", "cozy"],
        careDone: ["nope", "kiss", "stroll"],
      },
      6,
    );
    expect(bad.careDay).toBe(0);
    expect(bad.careMoments).toEqual(["kiss", "berry", "flower"]);
    expect(bad.careDone).toEqual(["kiss"]);
  });

  it("sanitizes persisted Mochiko fields", () => {
    const migrated = migrateSave(
      {
        version: 4,
        softness: 250,
        smooches: 4.9,
        met: "yes",
        revives: -3,
        kissedAt: Number.NaN,
        carry: 1,
      },
      4,
    );
    expect(migrated.softness).toBe(100);
    expect(migrated.smooches).toBe(4);
    expect(migrated.met).toBe(false);
    expect(migrated.revives).toBe(0);
    expect(migrated.kissedAt).toBe(0);
    expect(migrated.carry).toBe(false);

    const low = migrateSave({ version: 4, softness: -12, met: true, carry: true }, 4);
    expect(low.softness).toBe(0);
    expect(low.met).toBe(true);
    expect(low.carry).toBe(true);
  });
});
