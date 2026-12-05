import type { Range } from './range';
import type { Estimate } from './estimate';
import type { BusinessDetails } from './profile';

export const JOB_STATUSES = ['draft', 'quoted', 'accepted', 'rejected', 'no_response'] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export const REJECTION_REASONS = ['too_expensive', 'went_elsewhere', 'cancelled', 'other'] as const;
export type RejectionReason = (typeof REJECTION_REASONS)[number];

export interface JobActuals {
  hours: number | null;
  /** Actual material spend, minor units. */
  materialsCents: number | null;
  completedAt: string | null;
  note: string;
}

/** The quote exactly as it was sent. Later edits and price changes never touch it. */
export interface QuoteSnapshot {
  quoteNumber: number;
  quotedAt: string;
  /** The single total printed on the customer quote, minor units. */
  totalCents: number;
  labourHours: Range;
  hourlyRateCents: number;
  marginPct: number;
  materialsCost: Range;
  estimate: Estimate;
  business: BusinessDetails;
}

export interface JobMeta {
  /** Same id as the estimate. */
  id: string;
  status: JobStatus;
  quoteNumber: number | null;
  createdAt: string;
  updatedAt: string;
  quotedAt: string | null;
  decidedAt: string | null;
  rejectionReason: RejectionReason | null;
  rejectionNote: string;
  actuals: JobActuals | null;
  snapshot: QuoteSnapshot | null;
}

export const formatQuoteNumber = (n: number): string => `Q-${String(n).padStart(4, '0')}`;
