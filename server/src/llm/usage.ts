/**
 * What a lookup actually cost, summed across its phases.
 *
 * A price lookup is several API calls (search phase, fetch phase, and the JSON fixer when the
 * trailing block is malformed), so the only way to know what one costs is to add up every call's
 * reported `usage`. Cost is derived here rather than guessed: the split in `price.ts` was designed
 * against a model of these numbers, and this is how that model gets checked against reality.
 */

/** The fields we read off an Anthropic `usage` object. Structural, so the SDK's type assigns to it. */
type ApiUsage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
  server_tool_use?: { web_search_requests?: number | null } | null;
};

export interface LookupUsage {
  /** Uncached input tokens, billed at the base rate. */
  inputTokens: number;
  outputTokens: number;
  /** Cache hits, billed at 0.1x the base input rate. */
  cacheReadTokens: number;
  /** Cache writes, billed at 1.25x the base input rate for the 5-minute TTL. */
  cacheWriteTokens: number;
  /** Web searches performed. The only per-call tool charge in a lookup; web fetch has none. */
  searches: number;
  /** How many API calls the lookup took, which is what the two-phase split is meant to keep flat. */
  calls: number;
}

export const emptyUsage = (): LookupUsage => ({
  inputTokens: 0,
  outputTokens: 0,
  cacheReadTokens: 0,
  cacheWriteTokens: 0,
  searches: 0,
  calls: 0,
});

/** Add one API call's usage into a running total. Mutates and returns `into`. */
export function addUsage(into: LookupUsage, u: ApiUsage | null | undefined): LookupUsage {
  into.calls += 1;
  if (!u) return into;
  into.inputTokens += u.input_tokens ?? 0;
  into.outputTokens += u.output_tokens ?? 0;
  into.cacheReadTokens += u.cache_read_input_tokens ?? 0;
  into.cacheWriteTokens += u.cache_creation_input_tokens ?? 0;
  into.searches += u.server_tool_use?.web_search_requests ?? 0;
  return into;
}

/** Add one total into another. Mutates and returns `into`. */
export function mergeUsage(into: LookupUsage, from: LookupUsage | undefined): LookupUsage {
  if (!from) return into;
  for (const k of Object.keys(into) as (keyof LookupUsage)[]) into[k] += from[k];
  return into;
}

export const sumUsage = (parts: (LookupUsage | undefined)[]): LookupUsage => parts.reduce(mergeUsage, emptyUsage());

/** USD per token, plus the per-search fee. */
export interface Rates {
  input: number;
  output: number;
  cacheWrite: number;
  cacheRead: number;
  perSearch: number;
}

/**
 * Published rates as of 2026-09-19. Cache writes are 1.25x base input (5-minute TTL) and reads
 * 0.1x; web search is $10 per 1,000 searches and web fetch has no per-call charge. These are a
 * bench aid, not a billing record — check the pricing page before trusting a number to the cent.
 */
export const RATES: Record<string, Rates> = {
  'claude-sonnet-5': { input: 2e-6, output: 10e-6, cacheWrite: 2.5e-6, cacheRead: 0.2e-6, perSearch: 0.01 },
  'claude-opus-5': { input: 5e-6, output: 25e-6, cacheWrite: 6.25e-6, cacheRead: 0.5e-6, perSearch: 0.01 },
  'claude-haiku-4-5': { input: 1e-6, output: 5e-6, cacheWrite: 1.25e-6, cacheRead: 0.1e-6, perSearch: 0.01 },
};

/** Rates for a model id, by longest matching prefix so dated snapshots resolve too. */
export function ratesFor(model: string): Rates | null {
  const hit = Object.keys(RATES)
    .filter((k) => model.startsWith(k))
    .sort((a, b) => b.length - a.length)[0];
  return hit ? RATES[hit] : null;
}

/** What this usage costs on `model`, or null when the model's rates are unknown. */
export function costUsd(usage: LookupUsage, model: string): number | null {
  const r = ratesFor(model);
  if (!r) return null;
  return (
    usage.inputTokens * r.input +
    usage.outputTokens * r.output +
    usage.cacheWriteTokens * r.cacheWrite +
    usage.cacheReadTokens * r.cacheRead +
    usage.searches * r.perSearch
  );
}
