import type { CollapseStrategy, Range } from './range';
import type { Field, PricedValue } from './provenance';
import type { Currency } from '../data/regions';
import type { Unit } from '../data/units';

export interface ScopeItem {
  id: string;
  description: Field<string>;
  includeInQuote: boolean;
}

export interface LabourLine {
  id: string;
  description: string;
  hours: Field<Range>;
}

export type PricingStatus = 'pending' | 'resolving' | 'resolved' | 'failed';

export interface MaterialLine {
  id: string;
  name: string;
  normalizedName: string;
  spec: string | null;
  brand: Field<string | null>;
  supplier: Field<string | null>;
  quantity: Field<Range>;
  unit: Unit;
  /** Per-unit price. Null while pricing is in flight and no memory hit. */
  unitPrice: PricedValue | null;
  /** LLM's rough per-unit range (minor units), used until a lookup resolves. */
  priceHint: Range | null;
  priceHintRationale: string | null;
  pricingStatus: PricingStatus;
  /** Per-line override used when the estimate is collapsed to a single number. */
  collapse: CollapseStrategy | null;
}

export type FollowUpKind = 'scale' | 'ambiguity';
export type FollowUpStatus = 'candidate' | 'asked' | 'answered' | 'skipped' | 'suppressed';

export interface FollowUpOption {
  label: string;
  value: string;
}

export interface FollowUpQuestion {
  id: string;
  question: string;
  why: string;
  kind: FollowUpKind;
  /** Model's estimate of how much the total could swing (percent, 0-100+). */
  impactPct: number;
  affects: string[];
  options: FollowUpOption[];
  status: FollowUpStatus;
  answer: string | null;
}

export type TranscriptTurn =
  | { role: 'user'; text: string; at: string; via: 'voice' | 'typed' }
  | { role: 'app'; text: string; at: string; questionId: string };

export type CollapseMode = 'ranged' | 'single';

/**
 * How much of the estimate the customer's quote shows. `itemized` prints every line;
 * `summary` prints the job description and one total, for when the breakdown is the
 * tradesperson's business and not the customer's. The total is identical either way.
 */
export type QuoteDetail = 'itemized' | 'summary';

export interface EstimatePricing {
  currency: Currency;
  /** Minor units per hour. */
  hourlyRate: Field<number>;
  marginPct: Field<number>;
  collapseMode: CollapseMode;
  defaultCollapse: CollapseStrategy;
  /** Minor units to round the total to (e.g. 500 = nearest $5). 0 disables. */
  roundTotalTo: number;
  /** Set on every new estimate; absent only on ones saved before it existed, so read it through `quoteDetail()`. */
  quoteDetail?: QuoteDetail;
}

export type EstimateStatus = 'recording' | 'parsing' | 'needs_answer' | 'pricing' | 'ready' | 'unusable' | 'failed';

export interface Estimate {
  id: string;
  createdAt: string;
  updatedAt: string;
  status: EstimateStatus;
  unusableReason: string | null;
  transcript: TranscriptTurn[];
  jobTitle: string;
  jobType: string | null;
  scopeSummary: string;
  scope: ScopeItem[];
  labour: LabourLine[];
  materials: MaterialLine[];
  followUps: FollowUpQuestion[];
  questionsAsked: number;
  pricing: EstimatePricing;
  client: { name: string; address: string; contact: string } | null;
  /** Increments on every (re)parse so stale price responses can be discarded. */
  parseVersion: number;
}
