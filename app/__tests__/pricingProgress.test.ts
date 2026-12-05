import { applyParse, newEstimate, priced, vanityFixture, type Estimate, type MaterialLine } from '@estimate/shared';
import { defaultProfile } from '@/store/profileStore';
import { pricingProgress } from '@/pipeline/pricingProgress';
import { selectQueued, usePricingProgressStore } from '@/store/pricingProgressStore';

const base = () => applyParse(newEstimate(defaultProfile(), []), vanityFixture.output);

/** Set one material's pricing state, the way lookupOne does as it progresses. */
function setLine(e: Estimate, id: string, patch: Partial<MaterialLine>): Estimate {
  return { ...e, materials: e.materials.map((m) => (m.id === id ? { ...m, ...patch } : m)) };
}

const lookupPrice = (cents: number, retailer = 'The Home Depot') =>
  priced({ low: cents, high: cents }, { kind: 'lookup', fetchedAt: new Date().toISOString(), sources: [{ url: 'https://www.homedepot.com/p/1', title: 'Item', retailer, price: cents }] });

const estimatePrice = (cents: number) => priced({ low: cents, high: cents }, { kind: 'estimated', rationale: 'No verifiable retailer price found.' });

describe('pricingProgress', () => {
  it('counts only the queued lines, not every material', () => {
    const e = base();
    const queued = [e.materials[0].id];
    const p = pricingProgress(e, queued);
    expect(p.total).toBe(1);
    expect(e.materials.length).toBeGreaterThan(1); // the rest keep their hint and are not counted
  });

  it('keeps the queue order, which is biggest money first', () => {
    const e = base();
    const queued = [...e.materials].reverse().map((m) => m.id);
    expect(pricingProgress(e, queued).rows.map((r) => r.id)).toEqual(queued);
  });

  it('maps each pricingStatus to a row state', () => {
    let e = base();
    const [a, b, c] = e.materials;
    e = setLine(e, a.id, { pricingStatus: 'resolved', unitPrice: lookupPrice(5499) });
    e = setLine(e, b.id, { pricingStatus: 'resolving' });
    e = setLine(e, c.id, { pricingStatus: 'pending' });
    const p = pricingProgress(e, [a.id, b.id, c.id]);
    expect(p.rows.map((r) => r.state)).toEqual(['done', 'active', 'todo']);
    expect(p.done).toBe(1);
    expect(p.fraction).toBeCloseTo(1 / 3);
  });

  it('counts a failed lookup as done, so the bar cannot stall', () => {
    let e = base();
    const a = e.materials[0];
    e = setLine(e, a.id, { pricingStatus: 'failed', unitPrice: null });
    const p = pricingProgress(e, [a.id]);
    expect(p.rows[0].state).toBe('done');
    expect(p.done).toBe(1);
    expect(p.fraction).toBe(1);
  });

  it('distinguishes a verified lookup from a settled estimate', () => {
    let e = base();
    const [a, b] = e.materials;
    e = setLine(e, a.id, { pricingStatus: 'resolved', unitPrice: lookupPrice(5499, 'Lowe’s') });
    e = setLine(e, b.id, { pricingStatus: 'resolved', unitPrice: estimatePrice(4200) });
    const [rowA, rowB] = pricingProgress(e, [a.id, b.id]).rows;
    expect(rowA).toMatchObject({ estimated: false, retailer: 'Lowe’s' });
    expect(rowB).toMatchObject({ estimated: true, retailer: null });
  });

  it('shows no price for a line that is still pending, even if it has a hint', () => {
    const e = base();
    const withHint = e.materials.find((m) => m.priceHint);
    expect(withHint).toBeTruthy();
    const row = pricingProgress(e, [withHint!.id]).rows[0];
    expect(row.state).toBe('todo');
    expect(row.unitPrice).toBeNull(); // the hint is not presented as a result here
  });

  it('drops ids whose line vanished, which is what a mid-run re-parse does', () => {
    const e = base();
    const p = pricingProgress(e, [e.materials[0].id, 'gone-in-a-reparse']);
    expect(p.rows).toHaveLength(1);
    expect(p.total).toBe(1);
  });

  it('reads as finished when nothing was queued', () => {
    expect(pricingProgress(base(), [])).toMatchObject({ done: 0, total: 0, fraction: 1 });
  });
});

describe('selectQueued', () => {
  it('returns the same empty array every time, so a job with no run in flight cannot loop', () => {
    // Zustand feeds the selector's result to useSyncExternalStore; a fresh [] would read as a new
    // snapshot on every render and re-render forever. Every restored job takes this path.
    const s = usePricingProgressStore.getState();
    expect(selectQueued('est_never_priced')(s)).toBe(selectQueued('est_never_priced')(s));
  });

  it('returns the queued ids once a run has started', () => {
    usePricingProgressStore.getState().start('est_1', ['m1', 'm2']);
    expect(selectQueued('est_1')(usePricingProgressStore.getState())).toEqual(['m1', 'm2']);
    usePricingProgressStore.getState().clear('est_1');
    expect(selectQueued('est_1')(usePricingProgressStore.getState())).toEqual([]);
  });
});
