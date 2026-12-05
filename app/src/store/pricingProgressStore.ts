import { create } from 'zustand';

/**
 * Which material lines an auto-pricing run queued, per estimate, in the order it queued them.
 *
 * Deliberately not persisted and not part of `Estimate`: it is UI state for the pricing screen,
 * meaningful only while a run is in flight. It is needed because a material's `pricingStatus`
 * alone cannot say whether it was looked up — lines past `MAX_AUTO_LOOKUPS`, and ones skipped
 * after a recent `not_found`, are marked `resolved` immediately while keeping their hint price.
 * Without this list the progress bar would count them and jump straight to nearly full.
 */
interface PricingProgressState {
  queued: Record<string, string[]>;
  start: (estimateId: string, lineIds: string[]) => void;
  clear: (estimateId: string) => void;
}

export const usePricingProgressStore = create<PricingProgressState>((set) => ({
  queued: {},
  start: (estimateId, lineIds) => set((s) => ({ queued: { ...s.queued, [estimateId]: lineIds } })),
  clear: (estimateId) =>
    set((s) => {
      const { [estimateId]: _dropped, ...rest } = s.queued;
      return { queued: rest };
    }),
}));

/**
 * Shared so the fallback is one stable array. A selector that built `[]` on the spot returned a
 * new snapshot on every render, which React treats as the store having changed again — an
 * estimate with no run in flight (every restored job, since this store is not persisted) looped
 * until "Maximum update depth exceeded".
 */
const NONE: string[] = [];

export const selectQueued = (estimateId: string) => (s: PricingProgressState) => s.queued[estimateId] ?? NONE;
