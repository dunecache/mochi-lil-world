import { unlocksFor, type AccessoryId } from "./progression";
import { sanitizeCare, type CareMomentId } from "./care";
import { sanitizeStars } from "./stars";

export const SAVE_KEY = "mochi-save";
export const SAVE_VERSION = 6;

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
  /** Picked wildflowers in the bag. */
  flowers: number;
  /** Wildflowers given to Mochiko. */
  flowersGiven: number;
  unlocked: AccessoryId[];
  equipped: AccessoryId[];
  pets: number;
  /** Mochiko — Softness 0..100 (life bar). */
  softness: number;
  /** Affection kisses (smooches). */
  smooches: number;
  /** Has been met / greeted on first encounter. */
  met: boolean;
  /** Revive kisses performed from Dormant. */
  revives: number;
  /** Last kiss timestamp (ms), for cooldown. */
  kissedAt: number;
  /** Carry / lift state. */
  carry: boolean;
  /** Current Mochiko daily-care day counter. */
  careDay: number;
  /** Three care moments dealt for today. */
  careMoments: CareMomentId[];
  /** Today's completed care moments. */
  careDone: CareMomentId[];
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
    flowers: 0,
    flowersGiven: 0,
    unlocked: [],
    equipped: [],
    pets: 0,
    softness: 100,
    smooches: 0,
    met: false,
    revives: 0,
    kissedAt: 0,
    carry: false,
    careDay: 0,
    careMoments: [],
    careDone: [],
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
  const care = sanitizeCare(persisted);

  return {
    version: SAVE_VERSION,
    started:
      persisted.started === true ||
      (_version < 3 && (lifetimeBerries > 0 || pets > 0 || (persisted.softness !== undefined))),
    stars: sanitizeStars(persisted.stars),
    collectedIds: stringArray(persisted.collectedIds),
    inventory: count(persisted.inventory),
    lifetimeBerries,
    fedCount: count(persisted.fedCount),
    flowers: count(persisted.flowers),
    flowersGiven: count(persisted.flowersGiven),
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
    // v4 — Mochiko fields (migrate from v3: full softness, zero smooches, not met, zero revives)
    softness: typeof persisted.softness === 'number' && Number.isFinite(persisted.softness) ? Math.max(0, Math.min(100, Math.floor(persisted.softness))) : 100,
    smooches: typeof persisted.smooches === 'number' && Number.isFinite(persisted.smooches) ? Math.max(0, Math.floor(persisted.smooches)) : 0,
    met: persisted.met === true,
    revives: typeof persisted.revives === 'number' && Number.isFinite(persisted.revives) ? Math.max(0, Math.floor(persisted.revives)) : 0,
    kissedAt: typeof persisted.kissedAt === 'number' && Number.isFinite(persisted.kissedAt) ? persisted.kissedAt : 0,
    carry: persisted.carry === true,
    careDay: care.careDay,
    careMoments: care.careMoments,
    careDone: care.careDone,
  };
}
