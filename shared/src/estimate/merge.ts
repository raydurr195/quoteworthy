import type { Estimate, FollowUpQuestion, MaterialLine } from '../domain/estimate';
import type { Field, Provenance } from '../domain/provenance';
import type { MaterialPreference } from '../domain/learning';
import type { ParseOutput } from '../schemas/parse';
import { followUpFromParse, labourFromParse, materialFromParse, scopeFromParse } from './applyParse';

const keep = <T>(current: Field<T>, incoming: Field<T>, answeredBy: string | null): Field<T> => {
  if (current.provenance.kind === 'corrected') return current;
  const changed = JSON.stringify(current.value) !== JSON.stringify(incoming.value);
  if (changed && answeredBy) {
    return { value: incoming.value, provenance: { kind: 'answered', questionId: answeredBy } as Provenance };
  }
  return incoming;
};

/**
 * Re-parse after a follow-up answer. User corrections always win; changed values
 * are attributed to the answered question; resolved prices survive when the
 * material is materially the same.
 */
export function mergeParse(
  e: Estimate,
  parse: ParseOutput,
  answeredQuestionId: string | null,
  prefs: Record<string, MaterialPreference> = {},
  now: string = new Date().toISOString(),
): Estimate {
  if (!parse.usable) {
    // A follow-up answer should never make a usable job unusable; keep what we had.
    return { ...e, updatedAt: now };
  }
  const labourById = new Map(e.labour.map((l) => [l.id, l]));
  const materialsById = new Map(e.materials.map((m) => [m.id, m]));
  const scopeById = new Map(e.scope.map((s) => [s.id, s]));

  const labour = parse.labour.map((pl) => {
    const incoming = labourFromParse(pl);
    const cur = labourById.get(incoming.id);
    if (!cur) return incoming;
    return { ...incoming, hours: keep(cur.hours, incoming.hours, answeredQuestionId) };
  });
  for (const cur of e.labour) {
    if (!labour.find((l) => l.id === cur.id) && cur.hours.provenance.kind === 'corrected') labour.push(cur);
  }

  const materials: MaterialLine[] = parse.materials.map((pm) => {
    const incoming = materialFromParse(pm, prefs);
    const cur = materialsById.get(incoming.id);
    if (!cur) return incoming;
    const same = cur.normalizedName === incoming.normalizedName && (cur.brand.value ?? null) === (incoming.brand.value ?? null);
    const priceKept = same || cur.unitPrice?.source.kind === 'user';
    return {
      ...incoming,
      quantity: keep(cur.quantity, incoming.quantity, answeredQuestionId),
      brand: keep(cur.brand, incoming.brand, answeredQuestionId),
      supplier: keep(cur.supplier, incoming.supplier, answeredQuestionId),
      unitPrice: priceKept ? cur.unitPrice : null,
      pricingStatus: priceKept ? cur.pricingStatus : 'pending',
      collapse: cur.collapse,
    };
  });
  for (const cur of e.materials) {
    const wasCorrected = [cur.quantity, cur.brand, cur.supplier].some((f) => f.provenance.kind === 'corrected') || cur.unitPrice?.source.kind === 'user';
    if (!materials.find((m) => m.id === cur.id) && wasCorrected) materials.push(cur);
  }

  const scope = parse.scope.map((ps) => {
    const incoming = scopeFromParse(ps);
    const cur = scopeById.get(incoming.id);
    if (!cur) return incoming;
    return { ...incoming, description: keep(cur.description, incoming.description, answeredQuestionId), includeInQuote: cur.includeInQuote };
  });

  // Follow-ups: keep the status of questions we already asked; add new candidates.
  const existingQ = new Map(e.followUps.map((q) => [q.id, q]));
  const followUps: FollowUpQuestion[] = parse.followUps.map((pf) => {
    const incoming = followUpFromParse(pf);
    const cur = existingQ.get(incoming.id);
    return cur && cur.status !== 'candidate' ? { ...incoming, status: cur.status, answer: cur.answer } : incoming;
  });
  for (const cur of e.followUps) {
    if (cur.status !== 'candidate' && !followUps.find((q) => q.id === cur.id)) followUps.push(cur);
  }

  return {
    ...e,
    status: 'pricing',
    jobTitle: parse.jobTitle || e.jobTitle,
    jobType: parse.jobType === 'other' ? null : parse.jobType,
    scopeSummary: parse.scopeSummary || e.scopeSummary,
    scope,
    labour,
    materials,
    followUps,
    updatedAt: now,
    parseVersion: e.parseVersion + 1,
  };
}
