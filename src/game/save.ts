import type { AccessoryId } from "./progression";

export const SAVE_KEY = "mochi-save";
export const SAVE_VERSION = 2;

export type Quality = "low" | "medium" | "high";

export interface SaveSettings {
  sound: boolean;
  music: boolean;
  quality: Quality;
}

export interface SaveData {
  version: number;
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

  return {
    version: SAVE_VERSION,
    stars: [...new Set(stringArray(persisted.stars))],
    collectedIds: stringArray(persisted.collectedIds),
    inventory: count(persisted.inventory),
    lifetimeBerries: count(persisted.lifetimeBerries),
    fedCount: count(persisted.fedCount),
    unlocked: accessories(persisted.unlocked),
    equipped: accessories(persisted.equipped),
    pets: count(persisted.pets),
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
