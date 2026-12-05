import {
  MAX_AUTO_LOOKUPS, applyParse, memoryKey, newEstimate, observationFrom, vanityFixture, vanityVagueFixture,
  type Estimate, type MaterialLine, type PriceObservationSource, type PriceResponse,
} from '@estimate/shared';
import { api } from '@/api/client';
import { setDatabase } from '@/db';
import { createMemoryDatabase } from '@/db/memory';
import { defaultProfile } from '@/store/profileStore';
import { routeAfterParse } from '@/pipeline/runEstimate';
import { applyMemoryPrices, startPricing } from '@/pipeline/pricing';
import { flushSaves, useEstimatesStore } from '@/store/estimatesStore';
import { usePricesStore } from '@/store/pricesStore';

const DAY_MS = 86_400_000;
const vanity = () => applyParse(newEstimate(defaultProfile(), []), vanityFixture.output);
const line = (e: Estimate, id: string) => e.materials.find((m) => m.id === id)!;

function remember(m: MaterialLine, source: PriceObservationSource, cents: number, ageDays = 0) {
  usePricesStore.getState().record(
    observationFrom({ material: m, region: 'US', currency: 'USD', unitPrice: { low: cents, high: cents }, source, now: new Date(Date.now() - ageDays * DAY_MS).toISOString() }),
  );
}

const lookupResponse = (cents: number): PriceResponse => ({
  unitPrice: { low: cents, high: cents },
  currency: 'USD',
  source: 'lookup',
  sources: [{ url: 'https://www.homedepot.com/p/1', title: 'Item', retailer: 'The Home Depot', price: cents }],
  rationale: 'Listed price.',
  fetchedAt: new Date().toISOString(),
  mode: 'mock',
  retryable: false,
});

const estimateResponse = (retryable: boolean): PriceResponse => ({
  unitPrice: { low: 0, high: 0 },
  currency: 'USD',
  source: 'estimated',
  sources: [],
  rationale: retryable ? 'Price lookup timed out.' : 'No retailer pages found for this item.',
  fetchedAt: new Date().toISOString(),
  mode: 'mock',
  retryable,
});

async function runPricing(e: Estimate): Promise<Estimate> {
  useEstimatesStore.getState().upsert({ ...e, status: 'pricing' });
  await startPricing(e.id, 'US');
  return useEstimatesStore.getState().byId[e.id];
}

let price: jest.SpiedFunction<typeof api.price>;

beforeEach(() => {
  setDatabase(createMemoryDatabase());
  useEstimatesStore.setState({ byId: {}, jobs: {}, order: [], hydrated: true });
  usePricesStore.setState({ byKey: {}, hydrated: true });
  price = jest.spyOn(api, 'price');
});

afterEach(async () => {
  price.mockRestore();
  await flushSaves();
});

describe('routeAfterParse', () => {
  it('goes straight to the breakdown when no question is worth asking', () => {
    expect(routeAfterParse(vanity()).step.kind).toBe('breakdown');
  });
  it('asks the single worthwhile question for a vague job', () => {
    const e = applyParse(newEstimate(defaultProfile(), []), vanityVagueFixture.output);
    const { estimate, step } = routeAfterParse(e);
    expect(step).toMatchObject({ kind: 'question', questionId: 'q_size' });
    expect(estimate.status).toBe('needs_answer');
  });
  it('synthesises a scale question when the parse has no size at all', () => {
    const e = applyParse(newEstimate(defaultProfile(), []), { ...vanityFixture.output, labour: [], scope: [], followUps: [] });
    expect(routeAfterParse(e).step).toMatchObject({ kind: 'question', questionId: 'q_scale_synth' });
  });
});

describe('applyMemoryPrices', () => {
  it('settles a fresh remembered price with high confidence before any lookup', () => {
    const e = vanity();
    remember(line(e, 'mat_tap'), 'corrected', 5999);
    const out = applyMemoryPrices(e, 'US');
    expect(line(out, 'mat_tap').pricingStatus).toBe('resolved');
    expect(line(out, 'mat_tap').unitPrice).toMatchObject({ value: { low: 5999, high: 5999 }, confidence: 'high' });
    expect(line(out, 'mat_vanity').pricingStatus).toBe('pending');
  });

  it('shows a stale remembered price but leaves the line to be looked up again', () => {
    const e = vanity();
    remember(line(e, 'mat_tap'), 'lookup', 4000, 120);
    const tap = line(applyMemoryPrices(e, 'US'), 'mat_tap');
    expect(tap.pricingStatus).toBe('pending');
    expect(tap.unitPrice).toMatchObject({ value: { low: 4000, high: 4000 }, confidence: 'low' });
  });
});

describe('startPricing', () => {
  it('looks up only what memory cannot answer, and remembers verified lookups', async () => {
    const e = vanity();
    const tap = line(e, 'mat_tap');
    remember(tap, 'corrected', 5999);
    price.mockResolvedValue(lookupResponse(1234));

    const out = await runPricing(e);
    const searched = price.mock.calls.map(([req]) => req.material.normalizedName);
    expect(searched).not.toContain(tap.normalizedName);
    expect(searched).toHaveLength(Math.min(e.materials.length - 1, MAX_AUTO_LOOKUPS));
    expect(line(out, 'mat_tap').unitPrice).toMatchObject({ value: { low: 5999, high: 5999 } });
    expect(out.status).toBe('ready');

    const lookups = Object.values(usePricesStore.getState().byKey).flat().filter((o) => o.source === 'lookup');
    expect(lookups).toHaveLength(searched.length);
    expect(lookups[0]).toMatchObject({ jobId: e.id, sourceUrl: 'https://www.homedepot.com/p/1', unitPrice: { low: 1234, high: 1234 } });
  });

  it('refreshes a stale remembered price', async () => {
    const e = vanity();
    const tap = line(e, 'mat_tap');
    remember(tap, 'lookup', 4000, 120);
    price.mockResolvedValue(lookupResponse(6100));

    const out = await runPricing(e);
    expect(price.mock.calls.map(([req]) => req.material.normalizedName)).toContain(tap.normalizedName);
    expect(line(out, 'mat_tap').unitPrice).toMatchObject({ value: { low: 6100, high: 6100 }, confidence: 'medium' });
  });

  it('keeps a stale remembered price when the new search finds nothing', async () => {
    const e = vanity();
    remember(line(e, 'mat_tap'), 'corrected', 4500, 400);
    price.mockResolvedValue(estimateResponse(false));

    const out = await runPricing(e);
    expect(line(out, 'mat_tap').unitPrice).toMatchObject({ value: { low: 4500, high: 4500 }, source: { kind: 'memory' } });
  });

  it('does not repeat a search that found nothing today', async () => {
    const e = vanity();
    const tapKey = memoryKey(line(e, 'mat_tap').normalizedName, 'US');
    const misses = () => (usePricesStore.getState().byKey[tapKey] ?? []).filter((o) => o.source === 'not_found');
    price.mockResolvedValue(estimateResponse(false));
    await runPricing(e);
    expect(misses()).toHaveLength(1);

    price.mockClear();
    const again = await runPricing(vanity());
    expect(price).not.toHaveBeenCalled();
    expect(misses()).toHaveLength(1);
    expect(line(again, 'mat_tap').pricingStatus).toBe('resolved');
  });

  it('records nothing for a transient failure, so the next estimate tries again', async () => {
    price.mockResolvedValue(estimateResponse(true));
    await runPricing(vanity());
    expect(Object.values(usePricesStore.getState().byKey).flat()).toHaveLength(0);

    price.mockClear();
    await runPricing(vanity());
    expect(price).toHaveBeenCalled();
  });
});
