import { actualsComparison, buildQuoteModel, canSetStatus, computeTotals, formatQuoteNumber, newJobMeta, snapshotQuote } from '../src';
import { NOW, profile, vanityEstimate } from './helpers';

describe('snapshotQuote', () => {
  it('freezes the numbers printed on the quote', () => {
    const e = vanityEstimate();
    const s = snapshotQuote(e, profile, 7, NOW);
    const t = computeTotals(e);
    expect(s).toMatchObject({ quoteNumber: 7, quotedAt: NOW, hourlyRateCents: e.pricing.hourlyRate.value, marginPct: e.pricing.marginPct.value });
    expect(s.totalCents).toBe(buildQuoteModel(e, profile).total);
    expect(s.labourHours).toEqual(t.labourHours);
    expect(s.materialsCost).toEqual(t.materials);
    expect(s.business.name).toBe('Dave Plumbing');
  });

  it('is unaffected by later edits to the estimate', () => {
    const e = vanityEstimate();
    const s = snapshotQuote(e, profile, 1, NOW);
    e.jobTitle = 'Changed';
    e.labour[0].hours.value.high = 99;
    expect(s.estimate.jobTitle).not.toBe('Changed');
    expect(s.estimate.labour[0].hours.value.high).not.toBe(99);
  });

  it('formats quote numbers', () => {
    expect(formatQuoteNumber(1)).toBe('Q-0001');
    expect(formatQuoteNumber(12345)).toBe('Q-12345');
  });
});

describe('job status', () => {
  it('starts as a draft', () => {
    expect(newJobMeta('est_1', NOW)).toMatchObject({ id: 'est_1', status: 'draft', quoteNumber: null, snapshot: null, createdAt: NOW, updatedAt: NOW });
  });

  it('only turns a draft into a quote by sharing, and lets decisions be changed', () => {
    expect(canSetStatus('draft', 'quoted')).toBe(false);
    expect(canSetStatus('quoted', 'draft')).toBe(false);
    expect(canSetStatus('quoted', 'accepted')).toBe(true);
    expect(canSetStatus('no_response', 'accepted')).toBe(true);
    expect(canSetStatus('rejected', 'quoted')).toBe(true);
    expect(canSetStatus('accepted', 'accepted')).toBe(false);
  });
});

describe('actualsComparison', () => {
  const s = { ...snapshotQuote(vanityEstimate(), profile, 1, NOW), totalCents: 60_000, labourHours: { low: 4, high: 6 }, materialsCost: { low: 15_000, high: 20_000 } };

  it('compares against the top of the quoted range and derives the real hourly rate', () => {
    expect(actualsComparison(s, { hours: 8, materialsCents: 18_000, completedAt: NOW, note: '' })).toEqual({
      hoursOver: 2,
      materialsOverCents: -2_000,
      effectiveHourlyCents: Math.round((60_000 - 18_000) / 8),
    });
  });

  it('uses quoted materials when spend is unknown, and needs hours for a rate', () => {
    expect(actualsComparison(s, { hours: 5, materialsCents: null, completedAt: null, note: '' })).toEqual({ hoursOver: -1, materialsOverCents: null, effectiveHourlyCents: 8_000 });
    expect(actualsComparison(s, { hours: null, materialsCents: 1, completedAt: null, note: '' }).effectiveHourlyCents).toBeNull();
  });
});
