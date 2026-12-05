import type { PriceObservation } from '@estimate/shared';
import type { Database, StoredJob } from './types';

export interface MemorySnapshot {
  jobs: StoredJob[];
  prices: PriceObservation[];
  flags: Record<string, string>;
  quoteCounter: number;
}

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

/**
 * The repositories held in memory. Used directly by tests, and by web with
 * `onChange` mirroring every change to browser storage.
 */
export function createMemoryDatabase(initial: Partial<MemorySnapshot> = {}, onChange?: (snapshot: MemorySnapshot) => void): Database {
  const state: MemorySnapshot = {
    jobs: clone(initial.jobs ?? []),
    prices: clone(initial.prices ?? []),
    flags: { ...(initial.flags ?? {}) },
    quoteCounter: initial.quoteCounter ?? 0,
  };
  const changed = () => onChange?.(state);

  return {
    jobs: {
      loadAll: async () => clone([...state.jobs].sort((a, b) => b.meta.createdAt.localeCompare(a.meta.createdAt))),
      save: async (job) => {
        const i = state.jobs.findIndex((j) => j.meta.id === job.meta.id);
        if (i >= 0) state.jobs[i] = clone(job);
        else state.jobs.push(clone(job));
        changed();
      },
      delete: async (id) => {
        state.jobs = state.jobs.filter((j) => j.meta.id !== id);
        changed();
      },
      nextQuoteNumber: async () => {
        state.quoteCounter += 1;
        changed();
        return state.quoteCounter;
      },
    },
    prices: {
      loadAll: async () => clone(state.prices),
      add: async (observation) => {
        const i = state.prices.findIndex((o) => o.id === observation.id);
        if (i >= 0) state.prices[i] = clone(observation);
        else state.prices.push(clone(observation));
        changed();
      },
      forget: async (materialKey, region) => {
        state.prices = state.prices.filter((o) => !(o.materialKey === materialKey && o.region === region));
        changed();
      },
    },
    getFlag: async (key) => state.flags[key] ?? null,
    setFlag: async (key, value) => {
      state.flags[key] = value;
      changed();
    },
  };
}
