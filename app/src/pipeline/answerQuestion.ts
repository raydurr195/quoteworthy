import { annotateSkipped, mergeParse, recordAnswer, type UserProfile } from '@estimate/shared';
import { api } from '@/api/client';
import { useEstimatesStore } from '@/store/estimatesStore';
import { useLearningStore } from '@/store/learningStore';
import { buildParseRequest, friendlyError, getLastParse, routeAfterParse, type NextStep } from './runEstimate';
import { startPricing } from './pricing';

/**
 * Record the answer (or skip), re-parse with the full transcript, merge so
 * user corrections survive, then decide whether one more question is worth it.
 */
export async function answerQuestion(estimateId: string, questionId: string, answer: string | null, profile: UserProfile): Promise<NextStep> {
  const store = useEstimatesStore.getState();
  const cur = store.byId[estimateId];
  if (!cur) return { kind: 'failed', estimateId, message: 'Estimate not found.' };
  const q = cur.followUps.find((x) => x.id === questionId);
  let e = recordAnswer(cur, questionId, answer);
  if (answer === null && q) e = annotateSkipped(e, q);
  e = { ...e, status: 'parsing' };
  store.upsert(e);

  if (answer === null) {
    const { estimate, step } = routeAfterParse(e);
    useEstimatesStore.getState().upsert(estimate);
    if (step.kind === 'breakdown') void startPricing(estimate.id, profile.region);
    return step;
  }

  try {
    const res = await api.parse(buildParseRequest(e, profile, getLastParse(estimateId)));
    const merged = mergeParse(e, res.result, questionId, useLearningStore.getState().preferences);
    const { estimate, step } = routeAfterParse(merged);
    useEstimatesStore.getState().upsert(estimate);
    if (step.kind === 'breakdown') void startPricing(estimate.id, profile.region);
    return step;
  } catch (err) {
    // The answer is recorded; fall through to the breakdown with what we have rather than blocking.
    const { estimate, step } = routeAfterParse({ ...e, status: 'pricing', followUps: e.followUps.map((x) => (x.status === 'candidate' ? { ...x, status: 'suppressed' as const } : x)) });
    useEstimatesStore.getState().upsert(estimate);
    if (step.kind === 'breakdown') void startPricing(estimate.id, profile.region);
    console.warn('re-parse failed, continuing with current estimate:', friendlyError(err));
    return step;
  }
}
