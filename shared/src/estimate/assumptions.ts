import type { Estimate } from '../domain/estimate';
import type { Provenance } from '../domain/provenance';

export type AssumptionTarget =
  | { kind: 'labour'; lineId: string; field: 'hours' }
  | { kind: 'material'; lineId: string; field: 'quantity' | 'brand' | 'supplier' }
  | { kind: 'scope'; lineId: string; field: 'description' }
  | { kind: 'pricing'; field: 'hourlyRate' | 'marginPct' };

export interface Assumption {
  target: AssumptionTarget;
  label: string;
  rationale: string;
  kind: 'assumed' | 'preference';
}

const soft = (p: Provenance): p is Extract<Provenance, { kind: 'assumed' | 'preference' }> =>
  p.kind === 'assumed' || p.kind === 'preference';

/** Everything the app decided on the user's behalf, for the assumptions strip. */
export function listAssumptions(e: Estimate): Assumption[] {
  const out: Assumption[] = [];
  for (const l of e.labour) {
    if (soft(l.hours.provenance)) {
      out.push({
        target: { kind: 'labour', lineId: l.id, field: 'hours' },
        label: `${l.description}: hours`,
        rationale: l.hours.provenance.rationale,
        kind: l.hours.provenance.kind,
      });
    }
  }
  for (const m of e.materials) {
    if (soft(m.quantity.provenance)) {
      out.push({
        target: { kind: 'material', lineId: m.id, field: 'quantity' },
        label: `${m.name}: quantity`,
        rationale: m.quantity.provenance.rationale,
        kind: m.quantity.provenance.kind,
      });
    }
    if (soft(m.brand.provenance) && m.brand.value) {
      out.push({
        target: { kind: 'material', lineId: m.id, field: 'brand' },
        label: `${m.name}: brand`,
        rationale: m.brand.provenance.rationale,
        kind: m.brand.provenance.kind,
      });
    }
  }
  for (const s of e.scope) {
    if (soft(s.description.provenance)) {
      out.push({
        target: { kind: 'scope', lineId: s.id, field: 'description' },
        label: s.description.value,
        rationale: s.description.provenance.rationale,
        kind: s.description.provenance.kind,
      });
    }
  }
  return out;
}
