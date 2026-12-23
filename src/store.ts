import { create } from "zustand";
import { createJSONStorage, persist, type StateStorage } from "zustand/middleware";
import {
  SAVE_KEY,
  SAVE_VERSION,
  defaultSave,
  migrateSave,
  type SaveData,
  type SaveSettings,
} from "./game/save";

const safeStorage: StateStorage = {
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
  setSetting: <K extends keyof SaveSettings>(key: K, value: SaveSettings[K]) => void;
  addPet: (amount?: number) => void;
}

export const useGameStore = create<GameStore>()(
  persist(
    (set) => ({
      ...defaultSave(),
      reset: () => set(defaultSave()),
      setSetting: (key, value) =>
        set((state) => ({ settings: { ...state.settings, [key]: value } })),
      addPet: (amount = 1) =>
        set((state) => ({ pets: Math.max(0, Math.floor(state.pets + amount)) })),
    }),
    {
      name: SAVE_KEY,
      version: SAVE_VERSION,
      storage: createJSONStorage(() => safeStorage),
      migrate: (persisted, version) => migrateSave(persisted, version) as GameStore,
    },
  ),
);
