import { PriceExtractSchema, type PriceExtract, type PriceRequest } from '@estimate/shared';
import type { OllamaEnv } from '../../env';
import { RETAILERS } from '../../data/retailers';
import { OLLAMA_PRICE_SYSTEM_PROMPT, renderOllamaPriceUser } from '../prompts';
import type { PriceOutcome } from '../types';
import { verifySources } from '../verify';
import { ollamaChatJson, type ChatStats } from './chat';
import { OllamaError } from './errors';
import { priceFromDollars } from './money';
import { webFetch, webSearch, type WebResult } from './web';

/** Whole-pipeline budget; stays inside the app's 30 s price timeout. */
export const OLLAMA_PRICE_TIMEOUT_MS = 25_000;
const SEARCH_RESULTS = 10;
const MAX_PAGES = 3;
const FETCH_PAGES = 2;
const PAGE_CHARS = 6_000;

const estimated = (rationale: string, retryable: boolean): PriceOutcome => ({ found: false, low: 0, high: 0, sources: [], rationale, retryable });

export function priceQuery(req: PriceRequest, sites: string[]): string {
  const { brand, name, spec } = req.material;
  const terms = [brand, name, spec, 'price'].filter(Boolean).join(' ');
  return sites.length > 0 ? `${terms} (${sites.map((s) => `site:${s}`).join(' OR ')})` : terms;
}

/** True for an allowlisted retailer domain or one of its subdomains. */
export function isAllowed(url: string, domains: string[]): boolean {
  let host: string;
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    return false;
  }
  return domains.some((d) => host === d || host.endsWith(`.${d}`));
}

/**
 * Price a material without a tool-calling loop, which small local models handle
 * poorly: search, keep allowlisted retailer pages, read the top ones, then have
 * the model extract a price from only those pages. Only URLs that search
 * actually returned can back a lookup; anything else degrades to an estimate.
 */
export async function ollamaPrice(env: OllamaEnv, req: PriceRequest, timeoutMs = OLLAMA_PRICE_TIMEOUT_MS): Promise<PriceOutcome> {
  const allowed = RETAILERS[req.region] ?? [];
  const keep = (results: WebResult[]) => unique(allowed.length > 0 ? results.filter((r) => isAllowed(r.url, allowed)) : results);
  const controller = new AbortController();
  const deadline = Date.now() + timeoutMs;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    let results = keep(await webSearch(env, priceQuery(req, allowed), SEARCH_RESULTS, controller.signal));
    // Search may ignore site: operators, so retry broadly and still filter here.
    if (results.length === 0 && allowed.length > 0) results = keep(await webSearch(env, priceQuery(req, []), SEARCH_RESULTS, controller.signal));
    results = results.slice(0, MAX_PAGES);
    if (results.length === 0) return estimated('No retailer pages found for this item.', false);

    const pages = await Promise.all(results.map((r, i) => (i < FETCH_PAGES ? readPage(env, r, controller.signal) : r)));
    const remaining = deadline - Date.now();
    if (remaining <= 0) return estimated('Price lookup timed out.', true);
    const data = await ollamaExtractPrice(env, req, pages, { timeoutMs: remaining, signal: controller.signal });
    return { ...verifySources(data, new Set(results.map((r) => r.url))), retryable: false };
  } catch (err) {
    if (controller.signal.aborted) return estimated('Price lookup timed out.', true);
    // A model that can't read a price from real pages is a settled answer; everything else may pass.
    if (err instanceof OllamaError) return estimated(`Price lookup failed: ${err.message}`, err.kind !== 'invalid');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

export interface PriceExtractOptions {
  timeoutMs: number;
  signal?: AbortSignal;
  onResponse?: (stats: ChatStats) => void;
}

/** Have the model read a price from these pages only. Returns cents; the sources are not yet verified. */
export async function ollamaExtractPrice(env: OllamaEnv, req: PriceRequest, pages: WebResult[], opts: PriceExtractOptions): Promise<PriceExtract> {
  const data = await ollamaChatJson(env, {
    system: OLLAMA_PRICE_SYSTEM_PROMPT,
    user: renderOllamaPriceUser(req, pages.map((p) => ({ ...p, content: p.content.slice(0, PAGE_CHARS) }))),
    schema: PriceExtractSchema,
    ...opts,
  });
  return priceFromDollars(data);
}

/** Full page text when it can be fetched, otherwise the search snippet. */
async function readPage(env: OllamaEnv, result: WebResult, signal: AbortSignal): Promise<WebResult> {
  try {
    const page = await webFetch(env, result.url, signal);
    return { url: result.url, title: page.title || result.title, content: page.content || result.content };
  } catch (err) {
    if (signal.aborted) throw err;
    return result;
  }
}

const unique = (results: WebResult[]): WebResult[] => results.filter((r, i) => results.findIndex((x) => x.url === r.url) === i);
