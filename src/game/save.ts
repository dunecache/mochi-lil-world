import { unlocksFor, type AccessoryId } from "./progression";
import { sanitizeStars } from "./stars";

export const SAVE_KEY = "mochi-save";
export const SAVE_VERSION = 3;

export type Quality = "low" | "medium" | "high";

export interface SaveSettings {
  sound: boolean;
  music: boolean;
  quality: Quality;
}

export interface SaveData {
  version: number;
  /** True once first-run tips have been passed (or inferred for older saves). */
  started: boolean;
  stars: string[];
  collectedIds: string[];
  inventory: number;
  lifetimeBerries: number;
  fedCount: number;
  unlocked: AccessoryId[];
  equipped: AccessoryId[];
  pets: number;
  settings: SaveSettings;
  endingSeen: boolean;
}

export function defaultSave(): SaveData {
  return {
    version: SAVE_VERSION,
    started: false,
    stars: [],
    collectedIds: [],
    inventory: 0,
    lifetimeBerries: 0,
    fedCount: 0,
    unlocked: [],
    equipped: [],
    pets: 0,
    settings: { sound: true, music: true, quality: "high" },
    endingSeen: false,
  };
}

const QUALITIES: Quality[] = ["low", "medium", "high"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v) => typeof v === "string") : [];
}

function count(value: unknown): number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0
    ? Math.floor(value)
    : 0;
}

function accessories(value: unknown): AccessoryId[] {
  const valid: AccessoryId[] = ["flower_crown", "glasses", "wizard_hat"];
  return Array.isArray(value)
    ? value.filter((v): v is AccessoryId => valid.includes(v as AccessoryId))
    : [];
}

export function migrateSave(persisted: unknown, _version: number): SaveData {
  const base = defaultSave();
  if (!isRecord(persisted)) return base;

  const rawSettings = isRecord(persisted.settings) ? persisted.settings : {};
  const quality = QUALITIES.includes(rawSettings.quality as Quality)
    ? (rawSettings.quality as Quality)
    : base.settings.quality;

  const lifetimeBerries = count(persisted.lifetimeBerries);
  const pets = count(persisted.pets);
  const unlocked = [
    ...new Set([...accessories(persisted.unlocked), ...unlocksFor(lifetimeBerries)]),
  ];
  const equipped = accessories(persisted.equipped).filter((id) =>
    unlocked.includes(id),
  );

  return {
    version: SAVE_VERSION,
    started:
      persisted.started === true ||
      (_version < 3 && (lifetimeBerries > 0 || pets > 0)),
    stars: sanitizeStars(persisted.stars),
    collectedIds: stringArray(persisted.collectedIds),
    inventory: count(persisted.inventory),
    lifetimeBerries,
    fedCount: count(persisted.fedCount),
    unlocked,
    equipped,
    pets,
    settings: {
      sound:
        typeof rawSettings.sound === "boolean"
          ? rawSettings.sound
          : base.settings.sound,
      music:
        typeof rawSettings.music === "boolean"
          ? rawSettings.music
          : base.settings.music,
      quality,
    },
    endingSeen: persisted.endingSeen === true,
  };
}
