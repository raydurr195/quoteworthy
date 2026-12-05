import type { LearningState, MaterialPreference } from '../domain/learning';
import type { MaterialLine } from '../domain/estimate';
import type { Range } from '../domain/range';
import { normalizeKey } from './normalize';

export interface PreferenceUpdate {
  material: MaterialLine;
  jobType: string | null;
  brand?: string | null;
  supplier?: string | null;
  quantity?: Range | null;
  /** True when this is an implicit confirmation (quote generated) rather than an edit. */
  implicit?: boolean;
  now?: string;
}

const runningMid = (prev: Range | null, next: Range, n: number): Range => {
  if (!prev || n <= 1) return next;
  const w = 1 / n;
  return { low: prev.low * (1 - w) + next.low * w, high: prev.high * (1 - w) + next.high * w };
};

export function updatePreference(state: LearningState, u: PreferenceUpdate): LearningState {
  const key = normalizeKey(u.material.normalizedName || u.material.name);
  if (!key) return state;
  const existing = state.preferences[key];
  const now = u.now ?? new Date().toISOString();
  const timesUsed = (existing?.timesUsed ?? 0) + 1;
  const pref: MaterialPreference = {
    key,
    displayName: u.material.name,
    preferredBrand: u.brand !== undefined ? u.brand : existing?.preferredBrand ?? null,
    preferredSupplier: u.supplier !== undefined ? u.supplier : existing?.preferredSupplier ?? null,
    typicalQuantity: existing?.typicalQuantity ?? { byJobType: {}, overall: null },
    timesUsed,
    lastUsedAt: now,
  };
  if (u.quantity) {
    const by = { ...pref.typicalQuantity.byJobType };
    if (u.jobType) by[u.jobType] = u.implicit ? runningMid(by[u.jobType] ?? null, u.quantity, timesUsed) : u.quantity;
    pref.typicalQuantity = {
      byJobType: by,
      overall: u.implicit ? runningMid(pref.typicalQuantity.overall, u.quantity, timesUsed) : u.quantity,
    };
  }
  return { ...state, preferences: { ...state.preferences, [key]: pref } };
}

export function forgetPreference(state: LearningState, key: string): LearningState {
  const { [key]: _drop, ...rest } = state.preferences;
  return { ...state, preferences: rest };
}
