import {
  MAX_AUTO_LOOKUPS, PRICE_CONCURRENCY, memoryKey, observationFrom, priced, pricedFromObservation,
  type Currency, type Estimate, type MaterialLine, type PricedValue, type Region,
} from '@estimate/shared';
import { api } from '@/api/client';
import { useEstimatesStore } from '@/store/estimatesStore';
import { notFoundRecently, priceFor, pricesReady, usePricesStore } from '@/store/pricesStore';
import { usePricingProgressStore } from '@/store/pricingProgressStore';

const inFlight = new Set<string>();

const keyFor = (m: MaterialLine, region: Region): string => memoryKey(m.normalizedName || m.name, region);

/**
 * Tier 1: remembered prices, applied synchronously. A fresh one settles the
 * line; an aging or stale one is shown, but the line stays pending so it is
 * looked up again.
 */
export function applyMemoryPrices(e: Estimate, region: Region, now: Date = new Date()): Estimate {
  const materials = e.materials.map((m) => {
    if (m.pricingStatus !== 'pending') return m;
    const hit = priceFor(keyFor(m, region), now);
    if (!hit) return m;
    const unitPrice = pricedFromObservation(hit.observation, now);
    return hit.staleness === 'fresh' ? { ...m, unitPrice, pricingStatus: 'resolved' as const } : { ...m, unitPrice };
  });
  return { ...e, materials };
}

/** Tier 3 fallback from the LLM hint (low confidence). */
export function hintPrice(m: MaterialLine): PricedValue | null {
  if (!m.priceHint) return null;
  return priced(m.priceHint, { kind: 'estimated', rationale: m.priceHintRationale ?? 'Rough estimate; no price looked up yet.' });
}

async function lookupOne(estimateId: string, m: MaterialLine, region: Region, currency: Currency, parseVersion: number, preferredSuppliers: string[]): Promise<void> {
  const store = useEstimatesStore.getState();
  const prices = usePricesStore.getState();
  // A stale remembered price still beats a guess if the lookup comes back empty.
  const remembered = m.unitPrice?.source.kind === 'memory' ? m.unitPrice : null;
  store.setMaterialPrice(estimateId, m.id, null, 'resolving', parseVersion);
  try {
    const res = await api.price({
      material: { name: m.name, normalizedName: m.normalizedName, spec: m.spec, brand: m.brand.value, unit: m.unit },
      region,
      currency,
      preferredSuppliers,
    });
    let value: PricedValue | null;
    if (res.source === 'lookup') {
      value = priced(res.unitPrice, { kind: 'lookup', fetchedAt: res.fetchedAt, sources: res.sources });
      prices.record(observationFrom({ material: m, region, currency, unitPrice: res.unitPrice, source: 'lookup', sourceUrl: res.sources[0]?.url ?? null, jobId: estimateId }));
    } else {
      // A settled "nothing found" is remembered for a day; transient failures are retried next time.
      if (!res.retryable) prices.record(observationFrom({ material: m, region, currency, unitPrice: { low: 0, high: 0 }, source: 'not_found', jobId: estimateId }));
      const range = res.unitPrice.high > 0 ? res.unitPrice : m.priceHint;
      value = remembered ?? (range ? priced(range, { kind: 'estimated', rationale: res.rationale }) : hintPrice(m));
    }
    useEstimatesStore.getState().setMaterialPrice(estimateId, m.id, value, 'resolved', parseVersion);
  } catch {
    useEstimatesStore.getState().setMaterialPrice(estimateId, m.id, remembered ?? hintPrice(m), 'failed', parseVersion);
  }
}

/**
 * Tier 2: web lookups, biggest money first, a few at a time, so the total
 * firms up quickly. Materials beyond MAX_AUTO_LOOKUPS keep their hint until the
 * user asks for a lookup, and a material whose search found nothing today is
 * not searched again.
 */
export async function startPricing(estimateId: string, region: Region): Promise<void> {
  if (inFlight.has(estimateId)) return;
  inFlight.add(estimateId);
  try {
    await pricesReady();
    const store = useEstimatesStore.getState();
    const e = store.byId[estimateId];
    if (!e) return;
    const withMemory = applyMemoryPrices(e, region);
    store.update(estimateId, () => withMemory);
    const version = withMemory.parseVersion;

    const preferredSuppliers = [...new Set(withMemory.materials.map((m) => m.supplier.value).filter((s): s is string => !!s))];
    const pending = withMemory.materials.filter((m) => m.pricingStatus === 'pending');
    const skipped = pending.filter((m) => notFoundRecently(keyFor(m, region)));
    const candidates = pending
      .filter((m) => !skipped.includes(m))
      .sort((a, b) => (b.priceHint?.high ?? 0) * b.quantity.value.high - (a.priceHint?.high ?? 0) * a.quantity.value.high);

    const auto = candidates.slice(0, MAX_AUTO_LOOKUPS);
    // The pricing screen counts these and only these: the lines below keep their hint and settle
    // immediately, so counting them would make the bar jump to nearly full before any lookup ran.
    usePricingProgressStore.getState().start(estimateId, auto.map((m) => m.id));
    for (const m of [...skipped, ...candidates.slice(MAX_AUTO_LOOKUPS)]) {
      store.setMaterialPrice(estimateId, m.id, m.unitPrice ? null : hintPrice(m), 'resolved', version);
    }

    const queue = [...auto];
    const workers = Array.from({ length: Math.min(PRICE_CONCURRENCY, queue.length) }, async () => {
      while (queue.length) {
        const m = queue.shift()!;
        await lookupOne(estimateId, m, region, e.pricing.currency, version, preferredSuppliers);
      }
    });
    await Promise.all(workers);
    const done = useEstimatesStore.getState().byId[estimateId];
    if (done && done.parseVersion === version && done.status === 'pricing') {
      useEstimatesStore.getState().update(estimateId, (x) => ({ ...x, status: 'ready' }));
    }
  } finally {
    inFlight.delete(estimateId);
  }
}

/** Manual "look up" on a single line; always searches, even after a recent miss. */
export async function lookupMaterial(estimateId: string, lineId: string, region: Region): Promise<void> {
  const e = useEstimatesStore.getState().byId[estimateId];
  const m = e?.materials.find((x) => x.id === lineId);
  if (!e || !m) return;
  await lookupOne(estimateId, m, region, e.pricing.currency, e.parseVersion, []);
}
