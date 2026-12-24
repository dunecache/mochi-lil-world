import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { newlyUnlocked, type AccessoryId } from "./game/progression";
import { isStarId, type StarId } from "./game/stars";
import {
  SAVE_KEY,
  SAVE_VERSION,
  defaultSave,
  migrateSave,
  type SaveData,
  type SaveSettings,
} from "./game/save";

export const safeStorage: StateStorage = {
  getItem: (name) => {
    try {
      return localStorage.getItem(name);
    } catch {
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, value);
    } catch {
      /* storage unavailable: keep playing without persistence */
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* storage unavailable */
    }
  },
};

interface GameStore extends SaveData {
  reset: () => void;
  /** Remember that the first-run tips are done so return visits skip them. */
  markStarted: () => void;
  setSetting: <K extends keyof SaveSettings>(key: K, value: SaveSettings[K]) => void;
  addPet: (amount?: number) => void;
  /** Add a picked strawberry. Returns any outfits this unlocked. */
  collectBerry: () => AccessoryId[];
  /** Eat one strawberry from the bag. Returns false when there is none. */
  feedBerry: () => boolean;
  /** Put an unlocked outfit on or take it off. */
  toggleEquipped: (id: AccessoryId) => void;
  /** Keep a newly found star. Returns true the first time it is collected. */
  collectStar: (id: StarId) => boolean;
  /** Record a unique collectible (e.g. underwater pearl). Returns true on first pickup. */
  collectItem: (id: string) => boolean;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...defaultSave(),
      reset: () => set(defaultSave()),
      markStarted: () =>
        set((state) => (state.started ? state : { started: true })),
      setSetting: (key, value) =>
        set((state) => ({ settings: { ...state.settings, [key]: value } })),
      addPet: (amount = 1) =>
        set((state) => ({ pets: Math.max(0, Math.floor(state.pets + amount)) })),
      collectBerry: () => {
        const previous = get().lifetimeBerries;
        const lifetime = previous + 1;
        const unlockedNow = newlyUnlocked(previous, lifetime);
        set((state) => ({
          inventory: state.inventory + 1,
          lifetimeBerries: lifetime,
          unlocked: unlockedNow.length
            ? [...state.unlocked, ...unlockedNow]
            : state.unlocked,
        }));
        return unlockedNow;
      },
      feedBerry: () => {
        if (get().inventory <= 0) return false;
        set((state) => ({
          inventory: state.inventory - 1,
          fedCount: state.fedCount + 1,
        }));
        return true;
      },
      toggleEquipped: (id) =>
        set((state) => {
          if (!state.unlocked.includes(id)) return state;
          return {
            equipped: state.equipped.includes(id)
              ? state.equipped.filter((item) => item !== id)
              : [...state.equipped, id],
          };
        }),
      collectStar: (id) => {
        if (!isStarId(id) || get().stars.includes(id)) return false;
        set((state) => ({ stars: [...state.stars, id] }));
        return true;
      },
      collectItem: (id) => {
        if (!id || get().collectedIds.includes(id)) return false;
        set((state) => ({ collectedIds: [...state.collectedIds, id] }));
        return true;
      },
    }),
    {
      name: SAVE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => safeStorage),
      migrate: (persisted, version) => migrateSave(persisted, version) as GameStore,
    },
  ),
);

if (import.meta.env.DEV && typeof window !== "undefined") Object.assign(window, { __game: useGameStore });
