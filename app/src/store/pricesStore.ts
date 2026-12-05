import { create } from 'zustand';
import { currentPrice, observationKey, recentlyNotFound, type CurrentPrice, type PriceObservation } from '@estimate/shared';
import { getDatabase } from '@/db';

interface PricesState {
  /** True once saved prices have been loaded from the database. */
  hydrated: boolean;
  /** Every observation, grouped by `${materialKey}|${region}` (the same shape as memoryKey()), oldest first. */
  byKey: Record<string, PriceObservation[]>;
  hydrate: () => Promise<void>;
  /** Append an observation; null (a name with no usable key) is ignored. */
  record: (observation: PriceObservation | null) => void;
  /** Drop a material's whole history. */
  forget: (key: string) => void;
}

function group(list: PriceObservation[]): Record<string, PriceObservation[]> {
  const out: Record<string, PriceObservation[]> = {};
  for (const o of list) (out[observationKey(o)] ??= []).push(o);
  return out;
}

export const usePricesStore = create<PricesState>()((set, get) => ({
  hydrated: false,
  byKey: {},

  hydrate: async () => {
    try {
      const stored = group(await (await getDatabase()).prices.loadAll());
      set((s) => {
        // Keep anything recorded while loading.
        for (const [key, list] of Object.entries(s.byKey)) {
          const saved = stored[key] ?? [];
          stored[key] = [...saved, ...list.filter((o) => !saved.some((x) => x.id === o.id))];
        }
        return { byKey: stored, hydrated: true };
      });
    } catch (err) {
      console.warn('Could not load saved prices:', err);
      set({ hydrated: true });
    }
  },

  record: (observation) => {
    if (!observation) return;
    const key = observationKey(observation);
    set((s) => ({ byKey: { ...s.byKey, [key]: [...(s.byKey[key] ?? []), observation] } }));
    void getDatabase()
      .then((db) => db.prices.add(observation))
      .catch((err: unknown) => console.warn('Could not save the price:', err));
  },

  forget: (key) => {
    const list = get().byKey[key];
    if (!list || list.length === 0) return;
    const { [key]: _drop, ...rest } = get().byKey;
    set({ byKey: rest });
    const { materialKey, region } = list[0];
    void getDatabase()
      .then((db) => db.prices.forget(materialKey, region))
      .catch((err: unknown) => console.warn('Could not forget the price:', err));
  },
}));

export const priceFor = (key: string, now?: Date): CurrentPrice | null => currentPrice(usePricesStore.getState().byKey[key] ?? [], now);

export const notFoundRecently = (key: string, now?: Date): boolean => recentlyNotFound(usePricesStore.getState().byKey[key] ?? [], now);

/** Resolves once saved prices are loaded, so pricing never runs against an empty memory. */
export function pricesReady(): Promise<void> {
  if (usePricesStore.getState().hydrated) return Promise.resolve();
  return new Promise((resolve) => {
    const unsubscribe = usePricesStore.subscribe((s) => {
      if (s.hydrated) {
        unsubscribe();
        resolve();
      }
    });
  });
}
