import type { Estimate, MaterialLine, PricedValue } from '@estimate/shared';

/** One row of the pricing screen: a queued material and how far along its lookup is. */
export interface PricingRow {
  id: string;
  /** What the tradesperson called it, brand first when there is one. */
  name: string;
  state: 'done' | 'active' | 'todo';
  /** The settled unit price, once there is one. Null while pending or when the lookup found nothing. */
  unitPrice: PricedValue | null;
  /** The retailer a verified lookup came from, for the caption. */
  retailer: string | null;
  /** True when the lookup finished without a verified price, so the line kept an estimate. */
  estimated: boolean;
}

export interface PricingProgress {
  rows: PricingRow[];
  done: number;
  total: number;
  /** 0–1, for the bar. 1 when nothing was queued, so an estimate with no lookups reads as finished. */
  fraction: number;
}

const titleOf = (m: MaterialLine): string => [m.brand.value, m.name].filter(Boolean).join(' ');

const stateOf = (m: MaterialLine): PricingRow['state'] => {
  if (m.pricingStatus === 'resolving') return 'active';
  if (m.pricingStatus === 'pending') return 'todo';
  return 'done';
};

/**
 * Derive the pricing screen's rows from the estimate and the ids the run queued.
 *
 * Pure so it can be tested without rendering: the ordering, the counts and the done/active/todo
 * split are the parts worth pinning. Ids with no matching material are dropped rather than
 * rendered blank, which is what happens when a re-parse replaces the line set mid-run.
 */
export function pricingProgress(e: Estimate, queuedIds: string[]): PricingProgress {
  const byId = new Map(e.materials.map((m) => [m.id, m]));
  const rows: PricingRow[] = [];
  for (const id of queuedIds) {
    const m = byId.get(id);
    if (!m) continue;
    const state = stateOf(m);
    const settled = state === 'done' ? m.unitPrice : null;
    rows.push({
      id,
      name: titleOf(m),
      state,
      unitPrice: settled,
      retailer: settled?.source.kind === 'lookup' ? (settled.source.sources[0]?.retailer ?? null) : null,
      estimated: state === 'done' && settled?.source.kind !== 'lookup',
    });
  }
  const done = rows.filter((r) => r.state === 'done').length;
  return { rows, done, total: rows.length, fraction: rows.length ? done / rows.length : 1 };
}
