import type { PriceExtract } from '@estimate/shared';
import type { LookupUsage } from './usage';

/**
 * A provider's price result. `retryable` marks transient failures (timeouts,
 * API or network errors) that must not be cached or remembered as "not found".
 *
 * `usage` is what the lookup cost, summed over its API calls. Only the live provider reports it —
 * mock serves fixtures and Ollama is local, so neither has a bill to report.
 */
export type PriceOutcome = PriceExtract & { retryable: boolean; usage?: LookupUsage };
