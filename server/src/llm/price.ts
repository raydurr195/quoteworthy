import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { PriceExtractSchema, type PriceExtract, type PriceRequest } from '@estimate/shared';
import { REGION_INFO, type Region } from '@estimate/shared';
import { COUNTRY_CODE, RETAILERS } from '../data/retailers';
import { PRICE_FETCH_SYSTEM_PROMPT, PRICE_SEARCH_SYSTEM_PROMPT, renderPriceFetchUser, renderPriceUser } from './prompts';
import type { PriceOutcome } from './types';
import { addUsage, emptyUsage, mergeUsage, type LookupUsage } from './usage';
import { verifySources } from './verify';

/**
 * A search phase plus a fetch phase is two short model conversations rather than one long
 * one, but each still pauses for its server tool, so a real lookup is tens of seconds. Stay
 * below the app's own 60s price timeout so the server's graceful "timed out" answer arrives
 * instead of the client aborting blind.
 */
export const PRICE_TIMEOUT_MS = 55_000;

/** Each phase is one tool call plus an answer, so two turns; the third is slack. */
const MAX_TURNS = 3;
/** How many candidate pages the search phase may hand on. The second is a spare for a dud first page. */
const MAX_CANDIDATES = 2;
/**
 * A retail product page is mostly markup the model does not need, and every fetched token is
 * re-uploaded on the phase's remaining turns. This is the cost and latency dial for a lookup.
 */
const MAX_CONTENT_TOKENS = 5_000;

const estimated = (rationale: string, retryable: boolean, usage?: LookupUsage): PriceOutcome => ({ found: false, low: 0, high: 0, sources: [], rationale, retryable, usage });

/** Pull the trailing fenced JSON block out of the model's text. */
export function extractTrailingJson(text: string): unknown | null {
  const fence = /```(?:json)?\s*([\s\S]*?)```\s*$/i.exec(text.trim());
  const candidate = fence ? fence[1] : text.slice(text.lastIndexOf('{'));
  try {
    return JSON.parse(candidate);
  } catch {
    return null;
  }
}

type SearchBlock = Extract<Anthropic.ContentBlock, { type: 'web_search_tool_result' }>;
type FetchBlock = Extract<Anthropic.ContentBlock, { type: 'web_fetch_tool_result' }>;

/** The search phase's only structured output: which pages to fetch. */
const CandidatesSchema = z.object({ urls: z.array(z.string()) });

/**
 * URLs the tooling actually returned, never ones the model wrote. Search results
 * and successful fetches both count: the API only fetches a URL that already
 * appeared in the conversation, so a fetch result is equally hard evidence.
 * Error objects are skipped.
 */
export function searchUrls(content: Anthropic.ContentBlock[]): Set<string> {
  const urls = new Set<string>();
  for (const block of content) {
    if (block.type === 'web_search_tool_result') {
      const c = (block as SearchBlock).content;
      if (!Array.isArray(c)) continue; // error object, e.g. max_uses_exceeded
      for (const r of c) if (r.type === 'web_search_result') urls.add(r.url);
    } else if (block.type === 'web_fetch_tool_result') {
      const c = (block as FetchBlock).content;
      if (c && 'url' in c && typeof c.url === 'string') urls.add(c.url);
    }
  }
  return urls;
}

/** True when a search or fetch block came back as an error rather than results. */
export function toolErrored(content: Anthropic.ContentBlock[]): boolean {
  for (const block of content) {
    if (block.type === 'web_search_tool_result' && !Array.isArray((block as SearchBlock).content)) return true;
    if (block.type === 'web_fetch_tool_result') {
      const c = (block as FetchBlock).content;
      if (!c || !('url' in c)) return true;
    }
  }
  return false;
}

type Phase = { text: string; urls: Set<string>; errored: boolean; stopReason: Anthropic.Message['stop_reason'] | null; usage: LookupUsage };

/**
 * Run one phase to completion, resuming through `pause_turn` for its server tool.
 *
 * The Messages API is stateless, so resuming means re-uploading the whole conversation: every
 * token a tool puts in it is billed again on each remaining turn. That is why a lookup is two
 * phases — see PRICE_SEARCH_SYSTEM_PROMPT — and why each phase is kept to one tool.
 */
async function runPhase(
  client: Anthropic,
  model: string,
  system: string,
  user: string,
  tools: Anthropic.ToolUnion[],
  signal: AbortSignal,
): Promise<Phase> {
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: user }];
  const text: string[] = [];
  const urls = new Set<string>();
  const usage = emptyUsage();
  let errored = false;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    const res = await client.messages.create(
      {
        model,
        max_tokens: 2000,
        // The system prompt and tool definitions are identical for every material, so the
        // prefix stays warm across all MAX_AUTO_LOOKUPS lookups of an estimate.
        cache_control: { type: 'ephemeral' },
        system,
        messages,
        tools,
        output_config: { effort: 'low' },
      },
      { signal },
    );
    addUsage(usage, res.usage);
    for (const b of res.content) if (b.type === 'text') text.push(b.text);
    for (const u of searchUrls(res.content)) urls.add(u);
    if (toolErrored(res.content)) errored = true;
    if (res.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: res.content });
      continue;
    }
    return { text: text.join('\n'), urls, errored, stopReason: res.stop_reason, usage };
  }
  return { text: text.join('\n'), urls, errored, stopReason: null, usage };
}

/**
 * Look up a material price in two phases: search for candidate product pages, then fetch the
 * chosen ones and read the price off them.
 *
 * Splitting them keeps the ~8k tokens of search results out of the fetch conversation, and
 * means the server — not the model — decides how many searches and fetches a lookup costs.
 * Both phases emit trailing JSON, because structured outputs are not combined with the web
 * tools; a tool-free `parse` call extracts the price when the trailing JSON is malformed.
 * Anything unverifiable comes back as an estimate; transient failures are marked retryable.
 */
export async function livePrice(client: Anthropic, model: string, req: PriceRequest, timeoutMs = PRICE_TIMEOUT_MS): Promise<PriceOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  // Accumulated outside the try so an abort or API error still reports what it spent getting there.
  const spent = emptyUsage();
  try {
    const allowed = RETAILERS[req.region];
    const searchRegion = REGION_INFO[req.region as Region]?.searchRegion;

    const search = await runPhase(
      client,
      model,
      PRICE_SEARCH_SYSTEM_PROMPT,
      renderPriceUser(req.material, req.region, req.currency, req.preferredSuppliers),
      [
        {
          type: 'web_search_20260209',
          name: 'web_search',
          // One search, decided here rather than by the model: it is the only per-call charge
          // in a lookup, and its results are the biggest thing in the conversation.
          max_uses: 1,
          user_location: {
            type: 'approximate',
            country: COUNTRY_CODE[req.region] ?? 'US',
            ...(searchRegion ? { region: searchRegion } : {}),
          },
          ...(allowed ? { allowed_domains: allowed } : {}),
        },
      ],
      controller.signal,
    );
    mergeUsage(spent, search.usage);
    if (search.stopReason === 'refusal') return estimated('The model declined to look this up.', true, spent);
    if (search.stopReason === null) return estimated('Price lookup did not finish.', true, spent);

    // The model ranks, but only URLs search actually returned are allowed through, and the
    // search order is the fallback when it names none of them.
    const ranked = CandidatesSchema.safeParse(extractTrailingJson(search.text));
    const chosen = (ranked.success ? ranked.data.urls.filter((u) => search.urls.has(u)) : []).slice(0, MAX_CANDIDATES);
    const candidates = chosen.length ? chosen : [...search.urls].slice(0, MAX_CANDIDATES);
    if (!candidates.length) {
      // A search error may pass; an empty result set is a real answer and must not be retried.
      return search.errored
        ? estimated('Price lookup could not search right now.', true, spent)
        : estimated('No retailer product page found for this material.', false, spent);
    }

    const fetched = await runPhase(
      client,
      model,
      PRICE_FETCH_SYSTEM_PROMPT,
      renderPriceFetchUser(req, candidates),
      [
        {
          // No per-call charge, unlike search: only the fetched tokens are billed.
          type: 'web_fetch_20260209',
          name: 'web_fetch',
          max_uses: candidates.length,
          max_content_tokens: MAX_CONTENT_TOKENS,
          ...(allowed ? { allowed_domains: allowed } : {}),
        },
      ],
      controller.signal,
    );
    mergeUsage(spent, fetched.usage);
    if (fetched.stopReason === 'refusal') return estimated('The model declined to look this up.', true, spent);
    if (fetched.stopReason === null) return estimated('Price lookup did not finish.', true, spent);

    const direct = PriceExtractSchema.safeParse(extractTrailingJson(fetched.text));
    let data: PriceExtract | null = direct.success ? direct.data : null;
    if (!data && fetched.text.trim()) {
      const fix = await client.messages.parse(
        {
          model,
          max_tokens: 2000,
          messages: [{ role: 'user', content: `Extract the price information from this research note as JSON. Prices in minor units.\n\n${fetched.text}` }],
          output_config: { format: zodOutputFormat(PriceExtractSchema), effort: 'low' },
        },
        { signal: controller.signal },
      );
      addUsage(spent, fix.usage);
      data = fix.parsed_output ?? null;
    }
    if (!data) return estimated('Could not read a price from the lookup.', false, spent);

    // Only sources the tooling actually returned count as verified: the pages search found,
    // plus the ones the fetch phase successfully opened.
    const evidence = new Set([...search.urls, ...fetched.urls]);
    return { ...verifySources(data, evidence), retryable: false, usage: spent };
  } catch (err) {
    if (controller.signal.aborted) return estimated('Price lookup timed out.', true, spent);
    if (err instanceof Anthropic.APIError) return estimated(`Price lookup failed (${err.status}).`, true, spent);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}
