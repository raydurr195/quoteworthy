import { matchParseFixture, matchPriceFixture, type ParseOutput, type ParseRequest, type PriceRequest } from '@estimate/shared';
import type { PriceOutcome } from './types';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Keyword-matched fixture responses so the app runs end-to-end with no API key. */
export async function mockParse(req: ParseRequest, delayMs: number): Promise<ParseOutput> {
  await sleep(delayMs);
  const text = req.transcript.map((t) => t.text).join(' ');
  const fixture = matchParseFixture(text);
  const out: ParseOutput = JSON.parse(JSON.stringify(fixture.output));
  // Apply learned preferences the way the live model would.
  for (const m of out.materials) {
    const pref = req.preferences.find((p) => p.key === m.normalizedName);
    if (pref?.preferredBrand && !m.brand) {
      m.brand = pref.preferredBrand;
      m.brandProvenance = { kind: 'preference', quote: null, rationale: `You usually use ${pref.preferredBrand}` };
    }
    if (pref?.preferredSupplier && !m.supplier) m.supplier = pref.preferredSupplier;
  }
  return out;
}

export async function mockPrice(req: PriceRequest, delayMs: number): Promise<PriceOutcome> {
  // Stagger so the breakdown visibly assembles.
  await sleep(delayMs + Math.floor(Math.random() * delayMs));
  const hit = matchPriceFixture(req.material.normalizedName);
  if (hit) return { ...hit, retryable: false };
  return {
    found: false,
    low: 0,
    high: 0,
    sources: [],
    rationale: 'No retailer price found for this item in mock mode.',
    retryable: false,
  };
}
