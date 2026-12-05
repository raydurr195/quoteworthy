import type { Estimate, FollowUpQuestion, LabourLine, MaterialLine, ScopeItem, TranscriptTurn } from '../domain/estimate';
import type { Field, Provenance } from '../domain/provenance';
import type { ParseOutput, ParseProvenance } from '../schemas/parse';
import type { UserProfile } from '../domain/profile';
import type { MaterialPreference } from '../domain/learning';
import { normalizeKey } from '../learning/normalize';
import { range } from '../domain/range';
import { newId } from './ids';

export function toProvenance(p: ParseProvenance, fallback: string): Provenance {
  if (p.kind === 'stated') return { kind: 'stated', quote: p.quote };
  if (p.kind === 'preference') return { kind: 'preference', rationale: p.rationale ?? fallback };
  return { kind: 'assumed', rationale: p.rationale ?? fallback };
}

const field = <T>(value: T, p: ParseProvenance, fallback: string): Field<T> => ({
  value,
  provenance: toProvenance(p, fallback),
});

export function newEstimate(profile: UserProfile, transcript: TranscriptTurn[], now: string = new Date().toISOString()): Estimate {
  return {
    id: newId('est'),
    createdAt: now,
    updatedAt: now,
    status: 'parsing',
    unusableReason: null,
    transcript,
    jobTitle: 'New estimate',
    jobType: null,
    scopeSummary: '',
    scope: [],
    labour: [],
    materials: [],
    followUps: [],
    questionsAsked: 0,
    pricing: {
      currency: profile.currency,
      hourlyRate: { value: profile.hourlyRate, provenance: { kind: 'preference', rationale: 'Your configured hourly rate' } },
      marginPct: { value: profile.defaultMarginPct, provenance: { kind: 'preference', rationale: 'Your default margin' } },
      collapseMode: 'ranged',
      defaultCollapse: 'midpoint',
      roundTotalTo: 100,
      quoteDetail: 'itemized',
    },
    client: null,
    parseVersion: 0,
  };
}

export function materialFromParse(
  pm: ParseOutput['materials'][number],
  prefs: Record<string, MaterialPreference>,
): MaterialLine {
  const key = normalizeKey(pm.normalizedName || pm.name);
  const pref = prefs[key];
  let brand: Field<string | null> = field(pm.brand, pm.brandProvenance, 'Common choice for this job');
  let supplier: Field<string | null> = { value: pm.supplier, provenance: pm.supplier ? { kind: 'stated', quote: null } : { kind: 'assumed', rationale: 'No supplier given' } };
  if (!brand.value && pref?.preferredBrand) {
    brand = { value: pref.preferredBrand, provenance: { kind: 'preference', rationale: `You usually use ${pref.preferredBrand}` } };
  }
  if (!supplier.value && pref?.preferredSupplier) {
    supplier = { value: pref.preferredSupplier, provenance: { kind: 'preference', rationale: `You usually buy from ${pref.preferredSupplier}` } };
  }
  return {
    id: pm.id || newId('mat'),
    name: pm.name,
    normalizedName: pm.normalizedName || pm.name,
    spec: pm.spec,
    brand,
    supplier,
    quantity: field(range(pm.quantity.low, pm.quantity.high), pm.quantityProvenance, 'Standard quantity for this fixture'),
    unit: pm.unit,
    unitPrice: null,
    priceHint: pm.priceHint ? range(pm.priceHint.low, pm.priceHint.high) : null,
    priceHintRationale: pm.priceHintRationale,
    pricingStatus: 'pending',
    collapse: null,
  };
}

export function labourFromParse(pl: ParseOutput['labour'][number]): LabourLine {
  return {
    id: pl.id || newId('lab'),
    description: pl.description,
    hours: field(range(pl.hours.low, pl.hours.high), pl.provenance, 'Typical time for this task'),
  };
}

export function scopeFromParse(ps: ParseOutput['scope'][number]): ScopeItem {
  return {
    id: ps.id || newId('scope'),
    description: field(ps.description, ps.provenance, 'Implied by the job'),
    includeInQuote: true,
  };
}

export function followUpFromParse(pf: ParseOutput['followUps'][number]): FollowUpQuestion {
  return {
    id: pf.id || newId('q'),
    question: pf.question,
    why: pf.why,
    kind: pf.kind,
    impactPct: pf.impactPct,
    affects: pf.affects,
    options: pf.options.slice(0, 4),
    status: 'candidate',
    answer: null,
  };
}

/** First parse: build the estimate lines from the model output. */
export function applyParse(
  e: Estimate,
  parse: ParseOutput,
  prefs: Record<string, MaterialPreference> = {},
  now: string = new Date().toISOString(),
): Estimate {
  if (!parse.usable) {
    return { ...e, status: 'unusable', unusableReason: parse.unusableReason ?? "I couldn't make out a job in that recording.", updatedAt: now, parseVersion: e.parseVersion + 1 };
  }
  return {
    ...e,
    status: 'pricing',
    unusableReason: null,
    jobTitle: parse.jobTitle || e.jobTitle,
    jobType: parse.jobType === 'other' ? null : parse.jobType,
    scopeSummary: parse.scopeSummary,
    scope: parse.scope.map(scopeFromParse),
    labour: parse.labour.map(labourFromParse),
    materials: parse.materials.map((m) => materialFromParse(m, prefs)),
    followUps: parse.followUps.map(followUpFromParse),
    updatedAt: now,
    parseVersion: e.parseVersion + 1,
  };
}
