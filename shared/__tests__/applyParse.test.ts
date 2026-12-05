import { applyParse, listAssumptions, newEstimate, unusableFixture, vanityFixture } from '../src';
import { NOW, profile } from './helpers';

describe('applyParse', () => {
  it('maps parse output into lines with provenance and pending pricing', () => {
    const e = applyParse(newEstimate(profile, [], NOW), vanityFixture.output, {}, NOW);
    expect(e.status).toBe('pricing');
    expect(e.jobType).toBe('bathroom_vanity_replace');
    expect(e.labour[0].hours).toEqual({ value: { low: 6, high: 6 }, provenance: { kind: 'stated', quote: 'maybe six hours' } });
    const supply = e.materials.find((m) => m.id === 'mat_supply')!;
    expect(supply.quantity.provenance.kind).toBe('assumed');
    expect(supply.pricingStatus).toBe('pending');
    expect(supply.unitPrice).toBeNull();
    expect(e.parseVersion).toBe(1);
    expect(e.followUps[0].status).toBe('candidate');
  });

  it('marks unusable recordings plainly', () => {
    const e = applyParse(newEstimate(profile, [], NOW), unusableFixture.output, {}, NOW);
    expect(e.status).toBe('unusable');
    expect(e.unusableReason).toMatch(/couldn't hear a job/);
  });

  it('back-fills brand and supplier from preferences', () => {
    const e = applyParse(newEstimate(profile, [], NOW), vanityFixture.output, {
      'basin mixer tap': {
        key: 'basin mixer tap', displayName: 'Basin mixer tap', preferredBrand: 'Bristan', preferredSupplier: 'Screwfix',
        typicalQuantity: { byJobType: {}, overall: null }, timesUsed: 3, lastUsedAt: NOW,
      },
    }, NOW);
    const tap = e.materials.find((m) => m.id === 'mat_tap')!;
    expect(tap.brand).toEqual({ value: 'Bristan', provenance: { kind: 'preference', rationale: 'You usually use Bristan' } });
    expect(tap.supplier.value).toBe('Screwfix');
  });

  it('lists every assumption for the strip', () => {
    const e = applyParse(newEstimate(profile, [], NOW), vanityFixture.output, {}, NOW);
    const a = listAssumptions(e);
    expect(a.some((x) => x.target.kind === 'material' && x.target.lineId === 'mat_supply' && x.target.field === 'quantity')).toBe(true);
    expect(a.some((x) => x.target.kind === 'scope' && x.target.lineId === 'scope_1')).toBe(true);
    expect(a.some((x) => x.target.kind === 'labour')).toBe(false);
  });
});
