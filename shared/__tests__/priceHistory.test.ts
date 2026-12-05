import {
  confidenceFor, currentPrice, observationFrom, observationKey, pricedFromObservation, recentlyNotFound, stalenessFor,
  type PriceObservation, type PriceObservationSource,
} from '../src';
import { NOW, vanityEstimate } from './helpers';

const DAY_MS = 86_400_000;
const now = new Date(NOW);
const daysAgo = (d: number): string => new Date(now.getTime() - d * DAY_MS).toISOString();
const tap = vanityEstimate().materials.find((m) => m.id === 'mat_tap')!;

function obs(source: PriceObservationSource, ageDays: number, cents = 5000): PriceObservation {
  return observationFrom({ material: tap, region: 'US', currency: 'USD', unitPrice: { low: cents, high: cents }, source, now: daysAgo(ageDays) })!;
}

describe('observationFrom', () => {
  it('keys by normalized material and region', () => {
    const o = obs('lookup', 0);
    expect(o).toMatchObject({ materialKey: 'basin mixer tap', region: 'US', unit: tap.unit, source: 'lookup', jobId: null });
    expect(observationKey(o)).toBe('basin mixer tap|US');
  });

  it('rejects a name with no usable key', () => {
    expect(observationFrom({ material: { ...tap, name: 'the', normalizedName: '' }, region: 'US', currency: 'USD', unitPrice: { low: 1, high: 1 }, source: 'corrected' })).toBeNull();
  });
});

describe('stalenessFor', () => {
  it('ages lookups faster than your own corrections', () => {
    expect(stalenessFor(obs('lookup', 30), now)).toBe('fresh');
    expect(stalenessFor(obs('lookup', 31), now)).toBe('aging');
    expect(stalenessFor(obs('lookup', 91), now)).toBe('stale');
    expect(stalenessFor(obs('corrected', 90), now)).toBe('fresh');
    expect(stalenessFor(obs('corrected', 120), now)).toBe('aging');
    expect(stalenessFor(obs('corrected', 181), now)).toBe('stale');
    expect(stalenessFor(obs('not_found', 0), now)).toBe('stale');
  });
});

describe('currentPrice', () => {
  it('prefers a fresh correction over a newer lookup', () => {
    const c = currentPrice([obs('lookup', 1, 6000), obs('corrected', 20, 5500)], now)!;
    expect(c.observation.source).toBe('corrected');
    expect(c.staleness).toBe('fresh');
  });

  it('prefers the newest fresh lookup over a fresh quote', () => {
    const c = currentPrice([obs('quoted', 1, 4000), obs('lookup', 5, 6000), obs('lookup', 2, 6500)], now)!;
    expect(c.observation.unitPrice.low).toBe(6500);
  });

  it('falls back to the newest real price when nothing is fresh, ignoring estimates', () => {
    const c = currentPrice([obs('corrected', 200, 5000), obs('lookup', 60, 7000), obs('estimated', 0, 9999), obs('not_found', 0, 0)], now)!;
    expect(c.observation.source).toBe('lookup');
    expect(c.staleness).toBe('aging');
  });

  it('is null without a real price', () => {
    expect(currentPrice([obs('estimated', 0), obs('not_found', 0)], now)).toBeNull();
  });
});

describe('recentlyNotFound', () => {
  it('holds for a day after a failed search', () => {
    expect(recentlyNotFound([obs('not_found', 0.5)], now)).toBe(true);
    expect(recentlyNotFound([obs('not_found', 1.5)], now)).toBe(false);
    expect(recentlyNotFound([], now)).toBe(false);
  });

  it('is cleared by a real price seen afterwards', () => {
    expect(recentlyNotFound([obs('not_found', 0.5), obs('corrected', 0.1)], now)).toBe(false);
    expect(recentlyNotFound([obs('corrected', 0.9), obs('not_found', 0.5)], now)).toBe(true);
  });
});

describe('remembered price confidence', () => {
  const confidence = (o: PriceObservation) => pricedFromObservation(currentPrice([o], now)!.observation, now).confidence;

  it('trusts fresh corrections most and lets every source decay', () => {
    expect(confidence(obs('corrected', 10))).toBe('high');
    expect(confidence(obs('corrected', 120))).toBe('medium');
    expect(confidence(obs('corrected', 400))).toBe('low');
    expect(confidence(obs('lookup', 10))).toBe('medium');
    expect(confidence(obs('quoted', 45))).toBe('low');
    expect(confidenceFor({ kind: 'memory', recordedAt: daysAgo(1), supplier: null, origin: 'lookup' }, now)).toBe('medium');
  });
});
