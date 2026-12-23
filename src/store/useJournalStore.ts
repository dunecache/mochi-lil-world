import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { safeStorage } from '../store'

interface JournalState {
  /** Journal entry ids discovered so far (creatures + points of interest). */
  discovered: string[]
  discover: (id: string) => void
}

/** Persisted separately from the main save so older saves keep their schema. */
export const useJournalStore = create<JournalState>()(
  persist(
    (set, get) => ({
      discovered: [],
      discover: (id) => {
        if (get().discovered.includes(id)) return
        set((s) => ({ discovered: [...s.discovered, id] }))
      },
    }),
    {
      name: 'mochi-journal',
      storage: createJSONStorage(() => safeStorage),
      partialize: (s) => ({ discovered: s.discovered }),
    },
  ),
)
