import {
  NO_REPLY_SUGGEST_DAYS, computeTotals, formatMoney, formatMoneyRange,
  type Estimate, type JobMeta, type JobStatus, type RejectionReason,
} from '@estimate/shared';

const DAY_MS = 86_400_000;

export const STATUS_LABEL: Record<JobStatus, string> = {
  draft: 'Draft',
  quoted: 'Quoted',
  accepted: 'Won',
  rejected: 'Lost',
  no_response: 'No reply',
};

export const REJECTION_LABEL: Record<RejectionReason, string> = {
  too_expensive: 'Too expensive',
  went_elsewhere: 'Went with someone else',
  cancelled: 'Job cancelled',
  other: 'Other',
};

const isDead = (e: Estimate): boolean => e.status === 'unusable' || e.status === 'failed';

/** Drafts open on the breakdown, dead recordings on the retry screen, sent quotes on their job page. */
export function jobHref(e: Estimate, job: JobMeta | undefined): string {
  if (isDead(e)) return `/estimate/${e.id}/unusable`;
  if (!job || job.status === 'draft') return `/estimate/${e.id}`;
  return `/estimate/${e.id}/job`;
}

/** The total the customer was quoted once it's sent; the live estimate range before that. */
export function jobTotalLabel(e: Estimate, job: JobMeta | undefined): string {
  if (job?.snapshot) return formatMoney(job.snapshot.totalCents, job.snapshot.estimate.pricing.currency);
  if (isDead(e)) return '—';
  return formatMoneyRange(computeTotals(e).total, e.pricing.currency);
}

/** Days a sent quote has waited for a decision, once that's long enough to ask about. */
export function daysWaiting(job: JobMeta | undefined, now: Date = new Date()): number | null {
  if (!job || job.status !== 'quoted' || !job.quotedAt) return null;
  const days = Math.floor((now.getTime() - new Date(job.quotedAt).getTime()) / DAY_MS);
  return days >= NO_REPLY_SUGGEST_DAYS ? days : null;
}
