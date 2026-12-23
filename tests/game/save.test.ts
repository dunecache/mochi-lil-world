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
    expect(SAVE_VERSION).toBe(3);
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
});
