import type { MaterialLine } from '../domain/estimate';
import type { PriceObservation, PriceObservationSource } from '../domain/learning';
import { priced, type PricedValue } from '../domain/provenance';
import type { Range } from '../domain/range';
import { stalenessOf, type Staleness } from '../domain/staleness';
import type { Currency, Region } from '../data/regions';
import { NOT_FOUND_TTL_HOURS } from '../estimate/constants';
import { newId } from '../estimate/ids';
import { normalizeKey } from './normalize';

export interface ObservationInput {
  material: Pick<MaterialLine, 'name' | 'normalizedName' | 'unit' | 'brand' | 'supplier'>;
  region: Region;
  currency: Currency;
  unitPrice: Range;
  source: PriceObservationSource;
  sourceUrl?: string | null;
  jobId?: string | null;
  now?: string;
}

/** Record a price seen for a material line; null when the name has no usable key. */
export function observationFrom(input: ObservationInput): PriceObservation | null {
  const materialKey = normalizeKey(input.material.normalizedName || input.material.name);
  if (!materialKey) return null;
  return {
    id: newId('obs'),
    materialKey,
    region: input.region,
    displayName: input.material.name,
    unit: input.material.unit,
    unitPrice: { low: Math.round(input.unitPrice.low), high: Math.round(input.unitPrice.high) },
    currency: input.currency,
    supplier: input.material.supplier.value,
    brand: input.material.brand.value,
    source: input.source,
    sourceUrl: input.sourceUrl ?? null,
    observedAt: input.now ?? new Date().toISOString(),
    jobId: input.jobId ?? null,
  };
}

/** Same `${materialKey}|${region}` shape as memoryKey(). */
export const observationKey = (o: Pick<PriceObservation, 'materialKey' | 'region'>): string => `${o.materialKey}|${o.region}`;

/** An observation that carries a real price (not an estimate or a failed search). */
export type PricedObservation = PriceObservation & { source: 'corrected' | 'lookup' | 'quoted' };

export const isPricedObservation = (o: PriceObservation): o is PricedObservation =>
  o.source === 'corrected' || o.source === 'lookup' || o.source === 'quoted';

/** Freshness of an observation. Estimates and failed searches are never current, so they read as stale. */
export function stalenessFor(o: PriceObservation, now: Date = new Date()): Staleness {
  return isPricedObservation(o) ? stalenessOf(o.source, o.observedAt, now) : 'stale';
}

const newestFirst = (a: PriceObservation, b: PriceObservation): number => b.observedAt.localeCompare(a.observedAt);
const TRUST: Record<PricedObservation['source'], number> = { corrected: 0, lookup: 1, quoted: 2 };

export interface CurrentPrice {
  observation: PricedObservation;
  staleness: Staleness;
}

/**
 * The price to use for one material: the newest fresh price from the most
 * trusted source (your correction, then a lookup, then a quote). Failing that,
 * the newest real price however old, with its staleness so callers can refresh it.
 */
export function currentPrice(observations: PriceObservation[], now: Date = new Date()): CurrentPrice | null {
  const real = observations.filter(isPricedObservation).sort(newestFirst);
  if (real.length === 0) return null;
  const fresh = real.filter((o) => stalenessOf(o.source, o.observedAt, now) === 'fresh');
  if (fresh.length > 0) {
    const best = fresh.sort((a, b) => TRUST[a.source] - TRUST[b.source] || newestFirst(a, b))[0];
    return { observation: best, staleness: 'fresh' };
  }
  return { observation: real[0], staleness: stalenessOf(real[0].source, real[0].observedAt, now) };
}

/** True while a failed search is recent and no real price has been seen since. */
export function recentlyNotFound(observations: PriceObservation[], now: Date = new Date()): boolean {
  const miss = observations.filter((o) => o.source === 'not_found').sort(newestFirst)[0];
  if (!miss) return false;
  const ageHours = (now.getTime() - new Date(miss.observedAt).getTime()) / 3_600_000;
  if (ageHours > NOT_FOUND_TTL_HOURS) return false;
  return !observations.some((o) => isPricedObservation(o) && o.observedAt > miss.observedAt);
}

/** A remembered price as a line's unit price; its confidence follows its staleness. */
export function pricedFromObservation(o: PricedObservation, now: Date = new Date()): PricedValue {
  return priced(o.unitPrice, { kind: 'memory', recordedAt: o.observedAt, supplier: o.supplier, origin: o.source }, now);
}
