import { computeTotals, priced, quoteTotal, type Estimate } from '../src';
import { vanityEstimate } from './helpers';

describe('computeTotals', () => {
  it('prices ranged labour against a point rate and materials from hints while pending', () => {
    const e = vanityEstimate();
    const t = computeTotals(e);
    // 6h x $45 = $270
    expect(t.labour).toEqual({ low: 45000, high: 45000 });
    // materials sum of hint ranges x quantities
    expect(t.materials.low).toBe(18000 + 4000 + 2 * 400 + 800 + 500);
    expect(t.materials.high).toBe(45000 + 12000 + 2 * 900 + 2500 + 1200);
    expect(t.pendingCount).toBe(5);
    expect(t.containsRange).toBe(true);
    expect(t.lowConfidenceShare).toBe(1);
  });

  it('applies margin and rounds the total', () => {
    const e = vanityEstimate();
    const t = computeTotals(e);
    const expectLow = Math.round(((45000 + t.materials.low) * 1.15) / 100) * 100;
    expect(t.total.low).toBe(expectLow);
    expect(t.margin.low).toBeCloseTo((45000 + t.materials.low) * 0.15);
  });

  it('collapses to a single number without mutating stored ranges', () => {
    const e = vanityEstimate();
    const single: Estimate = { ...e, pricing: { ...e.pricing, collapseMode: 'single' } };
    const t = computeTotals(single);
    expect(t.containsRange).toBe(false);
    expect(t.total.low).toBe(t.total.high);
    expect(single.materials[0].priceHint).toEqual({ low: 18000, high: 45000 });
    expect(quoteTotal(e)).toBe(t.total.low);
  });

  it('honours a per-line collapse override', () => {
    const e = vanityEstimate();
    const withOverride: Estimate = {
      ...e,
      pricing: { ...e.pricing, collapseMode: 'single', marginPct: { ...e.pricing.marginPct, value: 0 }, roundTotalTo: 0 },
      materials: e.materials.map((m) => (m.id === 'mat_vanity' ? { ...m, collapse: 'high' as const } : { ...m, collapse: 'low' as const })),
    };
    const t = computeTotals(withOverride);
    expect(t.materials.low).toBe(45000 + 4000 + 800 + 800 + 500);
  });

  it('uses resolved prices over hints and tracks confidence share', () => {
    const e = vanityEstimate();
    const resolved: Estimate = {
      ...e,
      materials: e.materials.map((m) =>
        m.id === 'mat_vanity'
          ? { ...m, pricingStatus: 'resolved', unitPrice: priced({ low: 25000, high: 25000 }, { kind: 'lookup', fetchedAt: '2026-09-05', sources: [{ url: 'u', title: 't', retailer: 'r', price: 25000 }, { url: 'v', title: 't2', retailer: 'r2', price: 26000 }] }) }
          : m,
      ),
    };
    const t = computeTotals(resolved);
    expect(t.materials.low).toBe(25000 + 4000 + 800 + 800 + 500);
    expect(t.pendingCount).toBe(4);
    expect(t.lowConfidenceShare).toBeLessThan(1);
    expect(t.lowConfidenceShare).toBeGreaterThan(0);
  });

  it('never produces NaN on an empty estimate', () => {
    const e = vanityEstimate({ labour: [], materials: [] });
    const t = computeTotals(e);
    expect(t.total).toEqual({ low: 0, high: 0 });
    expect(t.assumedShare).toBe(0);
    expect(t.lowConfidenceShare).toBe(0);
  });

  it('reports the assumed share of the total', () => {
    const e = vanityEstimate();
    const t = computeTotals(e);
    // labour is stated; all materials have at least one assumed field (brand) -> materials.high / subtotal.high
    expect(t.assumedShare).toBeCloseTo(t.materials.high / t.subtotal.high);
  });
});
