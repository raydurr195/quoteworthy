import { STALENESS_DAYS } from '../estimate/constants';

export type Staleness = 'fresh' | 'aging' | 'stale';
export type StalenessSource = keyof typeof STALENESS_DAYS;

const DAY_MS = 86_400_000;

/** How old a remembered price is for its kind of source. Derived, never stored. */
export function stalenessOf(source: StalenessSource, observedAt: string, now: Date = new Date()): Staleness {
  const ageDays = (now.getTime() - new Date(observedAt).getTime()) / DAY_MS;
  const limits = STALENESS_DAYS[source];
  if (ageDays <= limits.fresh) return 'fresh';
  if (ageDays <= limits.aging) return 'aging';
  return 'stale';
}
