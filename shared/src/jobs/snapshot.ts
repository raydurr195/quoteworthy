import type { Estimate } from '../domain/estimate';
import type { JobActuals, JobMeta, JobStatus, QuoteSnapshot } from '../domain/job';
import type { UserProfile } from '../domain/profile';
import { computeTotals } from '../estimate/totals';
import { buildQuoteModel } from '../pdf/renderQuoteHtml';

export function newJobMeta(id: string, now: string = new Date().toISOString()): JobMeta {
  return {
    id,
    status: 'draft',
    quoteNumber: null,
    createdAt: now,
    updatedAt: now,
    quotedAt: null,
    decidedAt: null,
    rejectionReason: null,
    rejectionNote: '',
    actuals: null,
    snapshot: null,
  };
}

/** Freeze the numbers behind a quote at the moment it is sent. */
export function snapshotQuote(e: Estimate, profile: UserProfile, quoteNumber: number, now: string = new Date().toISOString()): QuoteSnapshot {
  const totals = computeTotals(e);
  return {
    quoteNumber,
    quotedAt: now,
    // The number actually printed on the quote, not a recomputation of it.
    totalCents: buildQuoteModel(e, profile, new Date(now), quoteNumber).total,
    labourHours: totals.labourHours,
    hourlyRateCents: e.pricing.hourlyRate.value,
    marginPct: e.pricing.marginPct.value,
    materialsCost: totals.materials,
    estimate: JSON.parse(JSON.stringify(e)) as Estimate,
    business: { ...profile.business },
  };
}

/** Status changes allowed from the job page. A draft only becomes quoted by sharing its quote. */
export function canSetStatus(from: JobStatus, to: JobStatus): boolean {
  return from !== to && from !== 'draft' && to !== 'draft';
}

export interface ActualsComparison {
  /** Actual hours minus the top of the quoted hours range. */
  hoursOver: number | null;
  /** Actual material spend minus the top of the quoted materials range, minor units. */
  materialsOverCents: number | null;
  /** What the job really paid per hour: (quoted total − materials) ÷ actual hours, using quoted materials when actuals are missing. */
  effectiveHourlyCents: number | null;
}

export function actualsComparison(snapshot: QuoteSnapshot, actuals: JobActuals): ActualsComparison {
  const hoursOver = actuals.hours === null ? null : actuals.hours - snapshot.labourHours.high;
  const materialsOverCents = actuals.materialsCents === null ? null : actuals.materialsCents - snapshot.materialsCost.high;
  const materials = actuals.materialsCents ?? snapshot.materialsCost.high;
  const effectiveHourlyCents = actuals.hours && actuals.hours > 0 ? Math.round((snapshot.totalCents - materials) / actuals.hours) : null;
  return { hoursOver, materialsOverCents, effectiveHourlyCents };
}
