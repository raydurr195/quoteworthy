import { applyParse, mergeParse, newEstimate, priced, vanityVagueAnsweredFixture, vanityVagueFixture, type Estimate } from '../src';
import { NOW, profile } from './helpers';

const start = (): Estimate => applyParse(newEstimate(profile, [], NOW), vanityVagueFixture.output, {}, NOW);

describe('mergeParse', () => {
  it('attributes changed values to the answered question', () => {
    const merged = mergeParse(start(), vanityVagueAnsweredFixture.output, 'q_size', {}, NOW);
    expect(merged.labour[0].hours.value).toEqual({ low: 4, high: 6 });
    expect(merged.labour[0].hours.provenance).toEqual({ kind: 'answered', questionId: 'q_size' });
    expect(merged.parseVersion).toBe(2);
  });

  it('keeps user corrections over the new parse', () => {
    const e = start();
    const edited: Estimate = {
      ...e,
      labour: [{ ...e.labour[0], hours: { value: { low: 5, high: 5 }, provenance: { kind: 'corrected', at: NOW, previous: e.labour[0].hours.provenance } } }],
    };
    const merged = mergeParse(edited, vanityVagueAnsweredFixture.output, 'q_size', {}, NOW);
    expect(merged.labour[0].hours.value).toEqual({ low: 5, high: 5 });
    expect(merged.labour[0].hours.provenance.kind).toBe('corrected');
  });

  it('preserves resolved prices for unchanged materials and re-prices changed ones', () => {
    const e = start();
    const withPrices: Estimate = {
      ...e,
      materials: e.materials.map((m) => ({
        ...m,
        pricingStatus: 'resolved',
        unitPrice: priced({ low: 1000, high: 1000 }, { kind: 'estimated', rationale: 'x' }),
      })),
    };
    const merged = mergeParse(withPrices, vanityVagueAnsweredFixture.output, 'q_size', {}, NOW);
    const tap = merged.materials.find((m) => m.id === 'mat_tap')!;
    expect(tap.unitPrice?.value).toEqual({ low: 1000, high: 1000 });
    expect(tap.pricingStatus).toBe('resolved');
    // vanity unchanged in name/brand, so price kept even though spec changed
    const vanity = merged.materials.find((m) => m.id === 'mat_vanity')!;
    expect(vanity.pricingStatus).toBe('resolved');
  });

  it('drops lines the new parse removed unless corrected, and keeps asked question status', () => {
    const e = start();
    const asked: Estimate = { ...e, followUps: e.followUps.map((q) => (q.id === 'q_size' ? { ...q, status: 'answered', answer: 'standard' } : q)), questionsAsked: 1 };
    const output = { ...vanityVagueAnsweredFixture.output, materials: vanityVagueAnsweredFixture.output.materials.filter((m) => m.id !== 'mat_sealant') };
    const merged = mergeParse(asked, output, 'q_size', {}, NOW);
    expect(merged.materials.find((m) => m.id === 'mat_sealant')).toBeUndefined();
    expect(merged.followUps.find((q) => q.id === 'q_size')?.status).toBe('answered');
  });

  it('ignores an unusable re-parse', () => {
    const e = start();
    const merged = mergeParse(e, { ...vanityVagueAnsweredFixture.output, usable: false }, 'q_size', {}, NOW);
    expect(merged.labour).toEqual(e.labour);
  });
});
