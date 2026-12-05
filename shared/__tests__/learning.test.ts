import { emptyLearning, memoryKey, normalizeKey, selectPreferenceContext, updatePreference } from '../src';
import { NOW, vanityEstimate } from './helpers';

describe('normalizeKey', () => {
  it('is stable across casing, plurals and filler words', () => {
    expect(normalizeKey('Supply Lines')).toBe('supply line');
    expect(normalizeKey('new supply lines')).toBe('supply line');
    expect(normalizeKey('supply line')).toBe('supply line');
    expect(normalizeKey('Bathroom Vanity Unit, 600mm')).toBe('bathroom vanity unit 600mm');
    expect(normalizeKey('boxes')).toBe('box');
    expect(normalizeKey('glass')).toBe('glass');
    expect(memoryKey('Taps', 'US')).toBe('tap|US');
  });
});

describe('preferences', () => {
  const e = vanityEstimate();
  const tap = e.materials.find((m) => m.id === 'mat_tap')!;

  it('records brand and supplier and updates typical quantities', () => {
    let s = updatePreference(emptyLearning(), { material: tap, jobType: 'bathroom_vanity_replace', brand: 'Bristan', supplier: 'Screwfix', quantity: { low: 1, high: 1 }, now: NOW });
    expect(s.preferences['basin mixer tap']).toMatchObject({ preferredBrand: 'Bristan', preferredSupplier: 'Screwfix', timesUsed: 1 });
    s = updatePreference(s, { material: tap, jobType: 'bathroom_vanity_replace', quantity: { low: 3, high: 3 }, implicit: true, now: NOW });
    const p = s.preferences['basin mixer tap'];
    expect(p.preferredBrand).toBe('Bristan');
    expect(p.timesUsed).toBe(2);
    expect(p.typicalQuantity.byJobType.bathroom_vanity_replace.low).toBeCloseTo(2);
  });

  it('selects preferences that match the transcript first', () => {
    let s = updatePreference(emptyLearning(), { material: tap, jobType: null, brand: 'Bristan', now: NOW });
    const paint = { ...tap, name: 'Matt emulsion', normalizedName: 'matt emulsion' };
    s = updatePreference(s, { material: paint, jobType: null, brand: 'Dulux', now: NOW });
    s = updatePreference(s, { material: paint, jobType: null, brand: 'Dulux', now: NOW });
    const ctx = selectPreferenceContext('need new taps for the basin', s.preferences, 1);
    expect(ctx).toHaveLength(1);
    expect(ctx[0].key).toBe('basin mixer tap');
    const ctxAll = selectPreferenceContext('something else entirely', s.preferences, 5);
    expect(ctxAll[0].key).toBe('matt emulsion'); // most used first when nothing matches
  });
});
