import type { Estimate, FollowUpQuestion } from '../domain/estimate';
import { IMPACT_THRESHOLD_PCT, MAX_QUESTIONS } from './constants';

export const SCALE_QUESTION_ID = 'q_scale_synth';

export function synthesisedScaleQuestion(): FollowUpQuestion {
  return {
    id: SCALE_QUESTION_ID,
    question: 'Roughly how big a job is this?',
    why: "I couldn't tell how much work is involved, and that swings the price a lot.",
    kind: 'scale',
    impactPct: 100,
    affects: [],
    options: [
      { label: 'Under 2 hours', value: 'a small job, under two hours' },
      { label: 'Half a day', value: 'about half a day, three to four hours' },
      { label: 'A full day', value: 'a full day, seven to eight hours' },
      { label: 'Several days', value: 'a multi-day job, two to three days' },
    ],
    status: 'candidate',
    answer: null,
  };
}

/** Add a synthetic scale question when the parse has no sense of size at all. */
export function ensureScaleQuestion(e: Estimate): Estimate {
  const noScale = e.labour.length === 0 && e.scope.length === 0;
  if (!noScale || e.followUps.some((q) => q.id === SCALE_QUESTION_ID)) return e;
  return { ...e, followUps: [synthesisedScaleQuestion(), ...e.followUps] };
}

/**
 * The one question worth asking right now, or null.
 * Rules: at most MAX_QUESTIONS per estimate; only `scale` questions or those whose
 * impact is at least IMPACT_THRESHOLD_PCT; scale first, then biggest impact.
 */
export function nextQuestion(e: Estimate): FollowUpQuestion | null {
  if (e.questionsAsked >= MAX_QUESTIONS) return null;
  const worthy = e.followUps.filter(
    (q) => q.status === 'candidate' && (q.kind === 'scale' || q.impactPct >= IMPACT_THRESHOLD_PCT),
  );
  if (worthy.length === 0) return null;
  worthy.sort((a, b) => {
    if (a.kind !== b.kind) return a.kind === 'scale' ? -1 : 1;
    return b.impactPct - a.impactPct;
  });
  return worthy[0];
}

export function markAsked(e: Estimate, questionId: string): Estimate {
  return {
    ...e,
    status: 'needs_answer',
    followUps: e.followUps.map((q) => (q.id === questionId ? { ...q, status: 'asked' } : q)),
  };
}

/** Record an answer (or skip) and suppress remaining candidates once the cap is hit. */
export function recordAnswer(e: Estimate, questionId: string, answer: string | null, now: string = new Date().toISOString()): Estimate {
  const q = e.followUps.find((x) => x.id === questionId);
  if (!q) return e;
  const asked = e.questionsAsked + 1;
  const followUps = e.followUps.map((x) => {
    if (x.id === questionId) return { ...x, status: (answer === null ? 'skipped' : 'answered') as FollowUpQuestion['status'], answer };
    if (asked >= MAX_QUESTIONS && x.status === 'candidate') return { ...x, status: 'suppressed' as const };
    return x;
  });
  const transcript = [...e.transcript, { role: 'app' as const, text: q.question, at: now, questionId }];
  if (answer !== null) transcript.push({ role: 'user' as const, text: answer, at: now, via: 'typed' as const });
  return { ...e, followUps, questionsAsked: asked, transcript, updatedAt: now };
}

/** After a skip, make the affected assumptions say so. */
export function annotateSkipped(e: Estimate, q: FollowUpQuestion): Estimate {
  const prefix = 'You skipped the question, so I assumed: ';
  const touch = <T extends { id: string }>(lines: T[], f: (l: T) => T): T[] => lines.map((l) => (q.affects.includes(l.id) ? f(l) : l));
  return {
    ...e,
    labour: touch(e.labour, (l) =>
      l.hours.provenance.kind === 'assumed' && !l.hours.provenance.rationale.startsWith(prefix)
        ? { ...l, hours: { ...l.hours, provenance: { kind: 'assumed', rationale: prefix + l.hours.provenance.rationale } } }
        : l,
    ),
    materials: touch(e.materials, (m) =>
      m.quantity.provenance.kind === 'assumed' && !m.quantity.provenance.rationale.startsWith(prefix)
        ? { ...m, quantity: { ...m.quantity, provenance: { kind: 'assumed', rationale: prefix + m.quantity.provenance.rationale } } }
        : m,
    ),
  };
}
