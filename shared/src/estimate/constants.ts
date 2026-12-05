/** Hard product rules; tests pin these. */
export const MAX_QUESTIONS = 2;
export const IMPACT_THRESHOLD_PCT = 30;
/** Materials beyond this count stay on the LLM hint unless the user asks for a lookup. */
export const MAX_AUTO_LOOKUPS = 8;
export const PRICE_CONCURRENCY = 3;

/** Days a remembered price stays fresh, then aging, per source. Past `aging` it is stale. */
export const STALENESS_DAYS = {
  corrected: { fresh: 90, aging: 180 },
  lookup: { fresh: 30, aging: 90 },
  quoted: { fresh: 30, aging: 90 },
} as const;
/** A failed price search is not retried for this long. */
export const NOT_FOUND_TTL_HOURS = 24;
/** Quoted jobs with no decision after this long get a "No reply?" nudge. */
export const NO_REPLY_SUGGEST_DAYS = 14;
