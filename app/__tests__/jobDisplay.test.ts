import { applyParse, newEstimate, newJobMeta, snapshotQuote, vanityFixture, type Estimate, type JobMeta } from '@estimate/shared';
import { daysWaiting, jobHref, jobTotalLabel } from '@/jobs/display';
import { defaultProfile } from '@/store/profileStore';

const NOW = new Date('2026-09-20T10:00:00.000Z');
const DAY_MS = 86_400_000;
const e: Estimate = { ...applyParse(newEstimate(defaultProfile(), [], NOW.toISOString()), vanityFixture.output, {}, NOW.toISOString()), status: 'ready' };

function quoted(daysAgo: number): JobMeta {
  const at = new Date(NOW.getTime() - daysAgo * DAY_MS).toISOString();
  return { ...newJobMeta(e.id, at), status: 'quoted', quoteNumber: 3, quotedAt: at, snapshot: { ...snapshotQuote(e, defaultProfile(), 3, at), totalCents: 123_400 } };
}

describe('job display', () => {
  it('opens drafts on the breakdown, sent quotes on the job page and dead recordings on retry', () => {
    expect(jobHref(e, undefined)).toBe(`/estimate/${e.id}`);
    expect(jobHref(e, newJobMeta(e.id))).toBe(`/estimate/${e.id}`);
    expect(jobHref(e, quoted(1))).toBe(`/estimate/${e.id}/job`);
    expect(jobHref({ ...e, status: 'unusable' }, undefined)).toBe(`/estimate/${e.id}/unusable`);
  });

  it('shows the quoted total once sent and the live range before', () => {
    expect(jobTotalLabel(e, quoted(1))).toBe('$1,234');
    expect(jobTotalLabel(e, newJobMeta(e.id))).toMatch(/^\$/);
    expect(jobTotalLabel({ ...e, status: 'failed' }, undefined)).toBe('—');
  });

  it('only nudges about quotes that have waited long enough for a decision', () => {
    expect(daysWaiting(quoted(3), NOW)).toBeNull();
    expect(daysWaiting(quoted(15), NOW)).toBe(15);
    expect(daysWaiting({ ...quoted(30), status: 'accepted' }, NOW)).toBeNull();
    expect(daysWaiting(undefined, NOW)).toBeNull();
  });
});
