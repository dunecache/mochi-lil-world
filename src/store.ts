import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import { newlyUnlocked, type AccessoryId } from "./game/progression";
import {
  CRACKED_THRESH,
  FEED_GAIN,
  FLOWER_GAIN,
  KISS_COOLDOWN,
  KISS_GAIN,
  MAX_SOFTNESS,
} from "./game/herMachine";
import {
  completeCareMoment,
  dealCareDay,
  nextCareDay,
  shouldDealOnOpen,
  type CareMomentId,
  type CareState,
} from "./game/care";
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
  /** Kiss Mochiko — +35 Softness (20 s cooldown), revives Dormant, +smooches. */
  kiss: () => { softness: number; revived: boolean; cooled: boolean };
  /** Feed a strawberry — +25 Softness (requires inventory > 0). Returns true if fed. */
  feedHer: () => boolean;
  /** Add a picked wildflower to the bag. */
  collectFlower: () => void;
  /** Give a wildflower to Mochiko — +15 Softness (requires flowers > 0). Returns true if given. */
  giveFlower: () => boolean;
  /** Carry her (follower toggle / lift state). */
  carryHer: (carried: boolean) => void;
  /** Record that Mochi has greeted Mochiko (unlocks her journal entry). */
  meetHer: () => void;
  /** Deal the next care day if today's moments are missing or complete. */
  openCareDay: () => void;
  /** Deal a fresh 3-moment care day, clearing done moments. */
  rollCareDay: () => void;
  /** Mark a care moment complete if it is pending. Returns true when newly completed. */
  noteCareMoment: (id: CareMomentId) => boolean;
}

const careOf = (s: SaveData): CareState => ({
  careDay: s.careDay,
  careMoments: s.careMoments,
  careDone: s.careDone,
});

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
      kiss: () => {
        const s = get();
        if (Date.now() - (s.kissedAt ?? 0) < KISS_COOLDOWN) return { softness: s.softness, revived: false, cooled: true };
        const wasDormant = s.softness <= CRACKED_THRESH;
        const newSoft = Math.min(MAX_SOFTNESS, s.softness + KISS_GAIN);
        const revived = wasDormant && newSoft > CRACKED_THRESH;
        set((state) => ({
          softness: newSoft,
          smooches: state.smooches + 1,
          revives: revived ? state.revives + 1 : state.revives,
          kissedAt: Date.now(),
          met: true,
        }));
        get().noteCareMoment("kiss");
        return { softness: newSoft, revived, cooled: false };
      },
      feedHer: () => {
        if (get().inventory <= 0) return false;
        set((state) => ({
          inventory: state.inventory - 1,
          softness: Math.min(MAX_SOFTNESS, state.softness + FEED_GAIN),
          fedCount: state.fedCount + 1,
          met: true,
        }));
        get().noteCareMoment("berry");
        return true;
      },
      collectFlower: () =>
        set((state) => ({ flowers: state.flowers + 1 })),
      giveFlower: () => {
        if (get().flowers <= 0) return false;
        set((state) => ({
          flowers: state.flowers - 1,
          flowersGiven: state.flowersGiven + 1,
          softness: Math.min(MAX_SOFTNESS, state.softness + FLOWER_GAIN),
          met: true,
        }));
        get().noteCareMoment("flower");
        return true;
      },
      carryHer: (carried) => set({ carry: carried }),
      meetHer: () => {
        if (!get().met) set({ met: true });
      },
      rollCareDay: () => {
        const day = nextCareDay(careOf(get()));
        set({ careDay: day, careMoments: dealCareDay(day), careDone: [] });
      },
      openCareDay: () => {
        if (shouldDealOnOpen(careOf(get()))) get().rollCareDay();
      },
      noteCareMoment: (id) => {
        const result = completeCareMoment(careOf(get()), id);
        if (!result.completed) return false;
        set({
          careDay: result.care.careDay,
          careMoments: result.care.careMoments,
          careDone: result.care.careDone,
        });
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
