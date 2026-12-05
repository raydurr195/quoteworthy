import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { forgetPreference, updatePreference, type MaterialPreference, type PreferenceUpdate } from '@estimate/shared';
import { storage } from './storage';

/** Brand, supplier and typical-quantity preferences. Prices live in pricesStore. */
interface LearningStore {
  preferences: Record<string, MaterialPreference>;
  prefer: (u: PreferenceUpdate) => void;
  forgetPreference: (key: string) => void;
  clearAll: () => void;
}

export const useLearningStore = create<LearningStore>()(
  persist(
    (set, get) => ({
      preferences: {},
      prefer: (u) => set(updatePreference({ preferences: get().preferences }, u)),
      forgetPreference: (key) => set(forgetPreference({ preferences: get().preferences }, key)),
      clearAll: () => set({ preferences: {} }),
    }),
    { name: 'quoteworthy.learning', version: 1, storage, partialize: (s) => ({ preferences: s.preferences }) },
  ),
);
