import { collapse, isPoint, mul, point, roundRange, scale, sum, type Range } from '../domain/range';
import type { Estimate, LabourLine, MaterialLine } from '../domain/estimate';
import { isSoft } from '../domain/provenance';

export interface Totals {
  labourHours: Range;
  labour: Range;
  materials: Range;
  subtotal: Range;
  margin: Range;
  total: Range;
  /** Fraction (0-1) of total.high attributable to lines with an assumed/preference field. */
  assumedShare: number;
  /** Fraction (0-1) of materials.high coming from low-confidence prices. */
  lowConfidenceShare: number;
  containsRange: boolean;
  pendingCount: number;
  materialCount: number;
}

export function effectiveHours(line: LabourLine, e: Estimate): Range {
  const r = line.hours.value;
  if (e.pricing.collapseMode === 'ranged') return r;
  return point(collapse(r, e.pricing.defaultCollapse));
}

export function effectiveUnitPrice(m: MaterialLine): Range | null {
  if (m.unitPrice) return m.unitPrice.value;
  if (m.priceHint) return m.priceHint;
  return null;
}

export function effectiveMaterialCost(m: MaterialLine, e: Estimate): Range {
  const unit = effectiveUnitPrice(m) ?? point(0);
  const raw = mul(m.quantity.value, unit);
  if (e.pricing.collapseMode === 'ranged') return raw;
  return point(collapse(raw, m.collapse ?? e.pricing.defaultCollapse));
}

export function lineIsSoft(m: MaterialLine): boolean {
  return isSoft(m.quantity.provenance) || isSoft(m.brand.provenance) || isSoft(m.supplier.provenance);
}

export function computeTotals(e: Estimate): Totals {
  const rate = e.pricing.hourlyRate.value;
  const hours = sum(e.labour.map((l) => effectiveHours(l, e)));
  const labourLines = e.labour.map((l) => scale(effectiveHours(l, e), rate));
  const labour = sum(labourLines);

  const materialLines = e.materials.map((m) => effectiveMaterialCost(m, e));
  const materials = sum(materialLines);

  const subtotal = { low: labour.low + materials.low, high: labour.high + materials.high };
  const marginPct = e.pricing.marginPct.value;
  const margin = scale(subtotal, marginPct / 100);
  const total = roundRange({ low: subtotal.low + margin.low, high: subtotal.high + margin.high }, e.pricing.roundTotalTo);

  let softHigh = 0;
  e.labour.forEach((l, i) => {
    if (isSoft(l.hours.provenance)) softHigh += labourLines[i].high;
  });
  let lowConfHigh = 0;
  e.materials.forEach((m, i) => {
    if (lineIsSoft(m)) softHigh += materialLines[i].high;
    const conf = m.unitPrice?.confidence ?? 'low';
    if (conf === 'low') lowConfHigh += materialLines[i].high;
  });

  const assumedShare = subtotal.high > 0 ? Math.min(1, softHigh / subtotal.high) : 0;
  const lowConfidenceShare = materials.high > 0 ? Math.min(1, lowConfHigh / materials.high) : 0;

  const containsRange =
    e.pricing.collapseMode === 'ranged' && (!isPoint(hours) || !isPoint(materials) || !isPoint(total));

  const pendingCount = e.materials.filter((m) => m.pricingStatus === 'pending' || m.pricingStatus === 'resolving').length;

  return {
    labourHours: hours,
    labour,
    materials,
    subtotal,
    margin,
    total,
    assumedShare,
    lowConfidenceShare,
    containsRange,
    pendingCount,
    materialCount: e.materials.length,
  };
}

/** Single quotable number for the client, respecting collapse settings. */
export function quoteTotal(e: Estimate): number {
  const t = computeTotals({ ...e, pricing: { ...e.pricing, collapseMode: 'single' } });
  return t.total.low;
}
