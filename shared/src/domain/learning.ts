import type { Range } from './range';
import type { Currency, Region } from '../data/regions';
import type { Unit } from '../data/units';

export const PRICE_OBSERVATION_SOURCES = ['corrected', 'lookup', 'quoted', 'estimated', 'not_found'] as const;
export type PriceObservationSource = (typeof PRICE_OBSERVATION_SOURCES)[number];

/** One price seen for a material at one moment. Append-only; the current price is derived. */
export interface PriceObservation {
  id: string;
  /** normalizeKey(name), region independent */
  materialKey: string;
  region: Region;
  displayName: string;
  unit: Unit;
  /** Per-unit price in minor units; a zero range for not_found. */
  unitPrice: Range;
  currency: Currency;
  supplier: string | null;
  brand: string | null;
  source: PriceObservationSource;
  sourceUrl: string | null;
  observedAt: string;
  jobId: string | null;
}

export interface MaterialPreference {
  /** normalizeKey(name), region independent */
  key: string;
  displayName: string;
  preferredBrand: string | null;
  preferredSupplier: string | null;
  typicalQuantity: { byJobType: Record<string, Range>; overall: Range | null };
  timesUsed: number;
  lastUsedAt: string;
}

export interface LearningState {
  preferences: Record<string, MaterialPreference>;
}

export const emptyLearning = (): LearningState => ({ preferences: {} });
