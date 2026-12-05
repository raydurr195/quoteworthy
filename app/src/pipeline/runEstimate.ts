import {
  applyParse, ensureScaleQuestion, markAsked, newEstimate, nextQuestion, selectPreferenceContext,
  type Estimate, type ParseOutput, type ParseRequest, type TranscriptTurn, type UserProfile,
} from '@estimate/shared';
import { api, ApiError } from '@/api/client';
import { useEstimatesStore } from '@/store/estimatesStore';
import { useLearningStore } from '@/store/learningStore';
import { startPricing } from './pricing';

export type NextStep =
  | { kind: 'question'; estimateId: string; questionId: string }
  | { kind: 'breakdown'; estimateId: string }
  | { kind: 'unusable'; estimateId: string }
  | { kind: 'failed'; estimateId: string; message: string };

const lastParse = new Map<string, ParseOutput>();
export const getLastParse = (id: string): ParseOutput | null => lastParse.get(id) ?? null;

export function buildParseRequest(e: Estimate, profile: UserProfile, previous: ParseOutput | null): ParseRequest {
  const text = e.transcript.map((t) => t.text).join(' ');
  return {
    transcript: e.transcript,
    profile: { trade: profile.trade, region: profile.region, currency: profile.currency, units: profile.units, hourlyRate: profile.hourlyRate },
    preferences: selectPreferenceContext(text, useLearningStore.getState().preferences, 30, e.jobType),
    previous,
  };
}

export function friendlyError(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.code === 'parse_failed' && err.reason === 'api') return `The AI model couldn't be reached. ${err.message}`;
    if (err.code === 'parse_failed') return "I couldn't work that one out. Try again, or type the job instead.";
    if (err.status === 401) return 'This app is not authorised for that server. Check its API token.';
    return `The estimate server said no (${err.status}). Check it's running and try again.`;
  }
  if (err instanceof Error && err.name === 'AbortError') return 'That took too long. Check your connection and try again.';
  return "Couldn't reach the estimate server. Check your connection and try again.";
}

/** Decide where to go after a parse: question, breakdown, or unusable. */
export function routeAfterParse(e: Estimate): { estimate: Estimate; step: NextStep } {
  if (e.status === 'unusable') return { estimate: e, step: { kind: 'unusable', estimateId: e.id } };
  const withScale = ensureScaleQuestion(e);
  const q = nextQuestion(withScale);
  if (q) return { estimate: markAsked(withScale, q.id), step: { kind: 'question', estimateId: e.id, questionId: q.id } };
  return { estimate: { ...withScale, status: 'pricing' }, step: { kind: 'breakdown', estimateId: e.id } };
}

/** Create an estimate from a transcript, parse it, and return the next screen. */
export async function runEstimate(transcript: TranscriptTurn[], profile: UserProfile): Promise<NextStep> {
  const store = useEstimatesStore.getState();
  const created = newEstimate(profile, transcript);
  store.upsert(created);
  try {
    const res = await api.parse(buildParseRequest(created, profile, null));
    lastParse.set(created.id, res.result);
    const parsed = applyParse(created, res.result, useLearningStore.getState().preferences);
    const { estimate, step } = routeAfterParse(parsed);
    useEstimatesStore.getState().upsert(estimate);
    if (step.kind === 'breakdown') void startPricing(estimate.id, profile.region);
    return step;
  } catch (err) {
    const message = friendlyError(err);
    useEstimatesStore.getState().update(created.id, (e) => ({ ...e, status: 'failed', unusableReason: message }));
    return { kind: 'failed', estimateId: created.id, message };
  }
}
