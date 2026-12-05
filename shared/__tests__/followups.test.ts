import {
  IMPACT_THRESHOLD_PCT, MAX_QUESTIONS, annotateSkipped, applyParse, ensureScaleQuestion, newEstimate, nextQuestion,
  recordAnswer, vanityFixture, vanityVagueFixture, type Estimate, type FollowUpQuestion,
} from '../src';
import { NOW, profile, vanityEstimate } from './helpers';

const q = (over: Partial<FollowUpQuestion>): FollowUpQuestion => ({
  id: 'q', question: 'Q?', why: 'w', kind: 'ambiguity', impactPct: 10, affects: [], options: [], status: 'candidate', answer: null, ...over,
});

describe('nextQuestion', () => {
  it('pins the product constants', () => {
    expect(MAX_QUESTIONS).toBe(2);
    expect(IMPACT_THRESHOLD_PCT).toBe(30);
  });

  it('asks nothing when every candidate is below the threshold', () => {
    expect(nextQuestion(vanityEstimate())).toBeNull();
  });

  it('applies the threshold at exactly 30 percent', () => {
    expect(nextQuestion(vanityEstimate({ followUps: [q({ id: 'a', impactPct: 29.9 })] }))).toBeNull();
    expect(nextQuestion(vanityEstimate({ followUps: [q({ id: 'b', impactPct: 30 })] }))?.id).toBe('b');
  });

  it('always asks a scale question and prefers it over higher-impact ambiguity', () => {
    const e = vanityEstimate({ followUps: [q({ id: 'amb', impactPct: 90 }), q({ id: 'scale', kind: 'scale', impactPct: 5 })] });
    expect(nextQuestion(e)?.id).toBe('scale');
  });

  it('asks the vague vanity fixture exactly one question', () => {
    const e = applyParse(newEstimate(profile, [], NOW), vanityVagueFixture.output, {}, NOW);
    expect(nextQuestion(e)?.id).toBe('q_size');
    const answered = recordAnswer(e, 'q_size', 'a standard 600 to 800mm vanity', NOW);
    expect(answered.questionsAsked).toBe(1);
    expect(answered.transcript.at(-1)).toMatchObject({ role: 'user', text: 'a standard 600 to 800mm vanity' });
    expect(nextQuestion(answered)).toBeNull(); // q_disposal is 8%
  });

  it('caps at two questions across rounds and suppresses the rest', () => {
    let e: Estimate = vanityEstimate({ followUps: [q({ id: 'a', impactPct: 50 }), q({ id: 'b', impactPct: 40 }), q({ id: 'c', impactPct: 35 })] });
    expect(nextQuestion(e)?.id).toBe('a');
    e = recordAnswer(e, 'a', 'yes', NOW);
    expect(nextQuestion(e)?.id).toBe('b');
    e = recordAnswer(e, 'b', null, NOW);
    expect(e.followUps.find((x) => x.id === 'b')?.status).toBe('skipped');
    expect(e.followUps.find((x) => x.id === 'c')?.status).toBe('suppressed');
    expect(nextQuestion(e)).toBeNull();
  });

  it('synthesises a scale question when the parse has no sense of size', () => {
    const e = ensureScaleQuestion(vanityEstimate({ labour: [], scope: [], followUps: [] }));
    expect(nextQuestion(e)?.kind).toBe('scale');
    expect(ensureScaleQuestion(vanityEstimate()).followUps).toHaveLength(vanityFixture.output.followUps.length);
  });

  it('annotates assumptions affected by a skipped question', () => {
    const e = vanityEstimate();
    const skipQ = q({ id: 's', affects: ['mat_supply'] });
    const out = annotateSkipped(e, skipQ);
    const supply = out.materials.find((m) => m.id === 'mat_supply')!;
    expect(supply.quantity.provenance).toMatchObject({ kind: 'assumed', rationale: expect.stringMatching(/^You skipped the question/) });
  });
});
