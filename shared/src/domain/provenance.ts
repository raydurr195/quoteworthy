import type { Range } from './range';
import { stalenessOf } from './staleness';

/** Where a value came from. Drives the "assumed vs stated" rendering. */
export type Provenance =
  | { kind: 'stated'; quote: string | null }
  | { kind: 'assumed'; rationale: string }
  | { kind: 'preference'; rationale: string }
  | { kind: 'answered'; questionId: string }
  | { kind: 'corrected'; at: string; previous: Provenance | null };

export interface Field<T> {
  value: T;
  provenance: Provenance;
}

export const stated = <T>(value: T, quote: string | null = null): Field<T> => ({
  value,
  provenance: { kind: 'stated', quote },
});
export const assumed = <T>(value: T, rationale: string): Field<T> => ({
  value,
  provenance: { kind: 'assumed', rationale },
});
export const corrected = <T>(value: T, previous: Provenance | null, at: string): Field<T> => ({
  value,
  provenance: { kind: 'corrected', at, previous },
});

export const isSoft = (p: Provenance): boolean => p.kind === 'assumed' || p.kind === 'preference';
export const isCorrected = (p: Provenance): boolean => p.kind === 'corrected';

export type Confidence = 'high' | 'medium' | 'low';

export interface PriceSourceRef {
  url: string;
  title: string;
  retailer: string | null;
  /** Price seen at this source, in minor units, or null if the page gave a range only. */
  price: number | null;
}

export type PriceSource =
  | { kind: 'memory'; recordedAt: string; supplier: string | null; origin: 'corrected' | 'quoted' | 'lookup' }
  | { kind: 'lookup'; fetchedAt: string; sources: PriceSourceRef[] }
  | { kind: 'estimated'; rationale: string }
  | { kind: 'user'; at: string };

export interface PricedValue {
  /** Per-unit price in minor units (pence / cents). */
  value: Range;
  source: PriceSource;
  confidence: Confidence;
}

/** Confidence is derived from the source; the model never chooses it. */
export function confidenceFor(source: PriceSource, now: Date = new Date()): Confidence {
  switch (source.kind) {
    case 'user':
      return 'high';
    case 'memory': {
      // Your own corrections are trusted longest; looked-up and quoted prices age faster.
      const staleness = stalenessOf(source.origin, source.recordedAt, now);
      if (source.origin === 'corrected') return staleness === 'fresh' ? 'high' : staleness === 'aging' ? 'medium' : 'low';
      return staleness === 'fresh' ? 'medium' : 'low';
    }
    case 'lookup': {
      const prices = source.sources.map((s) => s.price).filter((p): p is number => p !== null && p > 0);
      if (prices.length >= 2) {
        const min = Math.min(...prices);
        const max = Math.max(...prices);
        if ((max - min) / ((max + min) / 2) <= 0.15) return 'high';
        return 'medium';
      }
      return source.sources.length >= 1 ? 'medium' : 'low';
    }
    case 'estimated':
      return 'low';
  }
}

export const priced = (value: Range, source: PriceSource, now?: Date): PricedValue => ({
  value,
  source,
  confidence: confidenceFor(source, now),
});
