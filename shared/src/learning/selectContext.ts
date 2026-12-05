import type { MaterialPreference } from '../domain/learning';
import type { ParseRequest } from '../schemas/parse';
import { tokens } from './normalize';

/**
 * Pick the preferences worth sending with a parse request: those whose key
 * shares a token with the transcript, then the most-used ones, capped.
 */
export function selectPreferenceContext(
  transcriptText: string,
  prefs: Record<string, MaterialPreference>,
  limit = 30,
  jobType: string | null = null,
): ParseRequest['preferences'] {
  const words = tokens(transcriptText);
  const all = Object.values(prefs);
  const matching = all.filter((p) => p.key.split(' ').some((t) => words.has(t)));
  const rest = all.filter((p) => !matching.includes(p)).sort((a, b) => b.timesUsed - a.timesUsed);
  return [...matching, ...rest].slice(0, limit).map((p) => ({
    key: p.key,
    displayName: p.displayName,
    preferredBrand: p.preferredBrand,
    preferredSupplier: p.preferredSupplier,
    typicalQuantity: (jobType && p.typicalQuantity.byJobType[jobType]) || p.typicalQuantity.overall,
  }));
}
