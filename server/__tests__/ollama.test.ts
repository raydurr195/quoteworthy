import { ParseRequestSchema, PriceRequestSchema, VANITY_TRANSCRIPT, vanityFixture } from '@estimate/shared';
import type { OllamaEnv } from '../src/env';
import { ParseFailedError } from '../src/llm/parse';
import { ollamaParse } from '../src/llm/ollama/parse';
import type { ChatStats } from '../src/llm/ollama/chat';
import { parseToDollars } from '../src/llm/ollama/money';
import { isAllowed, ollamaPrice, priceQuery } from '../src/llm/ollama/price';

const env: OllamaEnv = { url: 'http://ollama.test', model: 'local-test', apiKey: 'key-1', webUrl: 'https://web.test' };

type Call = { url: string; body: any; headers: Record<string, string> };
type Reply = { status?: number; json?: unknown } | Error;

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

/** Replace global fetch with a handler; returns the recorded calls. */
function fakeFetch(handler: (call: Call, calls: Call[]) => Reply): Call[] {
  const calls: Call[] = [];
  globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    const call: Call = { url: String(input), body: init?.body ? JSON.parse(String(init.body)) : undefined, headers: (init?.headers ?? {}) as Record<string, string> };
    calls.push(call);
    const reply = handler(call, calls);
    if (reply instanceof Error) throw reply;
    return new Response(JSON.stringify(reply.json ?? {}), { status: reply.status ?? 200, headers: { 'content-type': 'application/json' } });
  }) as typeof fetch;
  return calls;
}

const chatReply = (content: unknown): Reply => ({ json: { message: { role: 'assistant', content: typeof content === 'string' ? content : JSON.stringify(content) } } });
const chatCalls = (calls: Call[]) => calls.filter((c) => c.url.endsWith('/api/chat'));

const parseReq = ParseRequestSchema.parse({
  transcript: [{ role: 'user', text: VANITY_TRANSCRIPT, at: 'now', via: 'typed' }],
  profile: { trade: 'plumber', region: 'US', currency: 'USD', units: 'imperial', hourlyRate: 7500 },
});
/** Ollama models answer in dollars. */
const vanityInDollars = parseToDollars(vanityFixture.output);

describe('ollamaParse', () => {
  it('asks for price hints in dollars and returns them in cents', async () => {
    const calls = fakeFetch(() => chatReply(vanityInDollars));
    const out = await ollamaParse(env, parseReq);
    expect(out).toEqual(vanityFixture.output);
    expect(calls[0].body.messages[0].content).toContain('so $149.99 is 149.99');
  });

  it('requires a price hint on every material in the reply format', async () => {
    const calls = fakeFetch(() => chatReply(vanityInDollars));
    await ollamaParse(env, parseReq);
    const material = calls[0].body.format.properties.materials.items;
    expect(material.required).toContain('priceHint');
    expect(material.properties.priceHint).toMatchObject({ type: 'object' });
  });

  it('sends a previous parse back to the model in dollars', async () => {
    const calls = fakeFetch(() => chatReply(vanityInDollars));
    await ollamaParse(env, { ...parseReq, previous: vanityFixture.output });
    const prompt = calls[0].body.messages[1].content as string;
    expect(prompt).toContain('"priceHint":{"low":180,"high":450}');
    expect(prompt).not.toContain('18000');
  });

  it('returns schema-valid output and constrains the reply format', async () => {
    const calls = fakeFetch(() => chatReply(vanityFixture.output));
    const out = await ollamaParse(env, parseReq);
    expect(out.jobTitle).toBe(vanityFixture.output.jobTitle);
    expect(calls).toHaveLength(1);
    expect(calls[0].url).toBe('http://ollama.test/api/chat');
    expect(calls[0].body).toMatchObject({ model: 'local-test', stream: false, options: { temperature: 0 }, format: { type: 'object' } });
  });

  it('sends a large context window, and the think setting only when configured', async () => {
    const calls = fakeFetch(() => chatReply(vanityFixture.output));
    await ollamaParse(env, parseReq);
    expect(calls[0].body.options.num_ctx).toBe(16_384);
    expect(calls[0].body).not.toHaveProperty('think');
    await ollamaParse({ ...env, think: false, numCtx: 8192 }, parseReq);
    expect(calls[1].body).toMatchObject({ think: false, options: { num_ctx: 8192 } });
  });

  it('reports token and timing stats for each reply', async () => {
    fakeFetch(() => ({
      json: { message: { content: JSON.stringify(vanityFixture.output), thinking: 'hmm' }, prompt_eval_count: 3100, eval_count: 900, load_duration: 2_000_000_000, total_duration: 9_000_000_000 },
    }));
    const stats: ChatStats[] = [];
    await ollamaParse(env, parseReq, { onResponse: (s) => stats.push(s) });
    expect(stats).toEqual([{ promptTokens: 3100, outputTokens: 900, thinkingChars: 3, loadMs: 2000, totalMs: 9000 }]);
  });

  it('retries once with the validation error, then succeeds', async () => {
    const calls = fakeFetch((_call, all) => (all.length === 1 ? chatReply({ nope: true }) : chatReply(vanityFixture.output)));
    const out = await ollamaParse(env, parseReq);
    expect(out.jobTitle).toBe(vanityFixture.output.jobTitle);
    expect(calls).toHaveLength(2);
    const retry = calls[1].body.messages;
    expect(retry).toHaveLength(4);
    expect(retry[3].content).toMatch(/did not match the schema/);
  });

  it('fails as unparseable after two invalid replies', async () => {
    fakeFetch(() => chatReply('not json at all'));
    await expect(ollamaParse(env, parseReq)).rejects.toMatchObject({ reason: 'unparseable' });
  });

  it('explains when Ollama is not running', async () => {
    fakeFetch(() => new TypeError('fetch failed'));
    const err = await ollamaParse(env, parseReq).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ParseFailedError);
    expect(err).toMatchObject({ reason: 'api' });
    expect((err as Error).message).toMatch(/isn't reachable at http:\/\/ollama\.test/);
  });

  it('tells you to pull a missing model', async () => {
    fakeFetch(() => ({ status: 404, json: { error: 'model not found' } }));
    await expect(ollamaParse(env, parseReq)).rejects.toThrow(/ollama pull local-test/);
  });
});

const priceReq = PriceRequestSchema.parse({
  material: { name: 'Basin mixer tap', normalizedName: 'basin mixer tap', spec: null, brand: null, unit: 'each' },
  region: 'US',
  currency: 'USD',
});
const HD = 'https://www.homedepot.com/p/basin-tap/1';
/** The model's reply, in dollars. */
const foundAt = (url: string) => ({ found: true, low: 68.99, high: 79, sources: [{ url, title: 'Basin tap', retailer: 'The Home Depot', price: 68.99 }], rationale: 'Listed at $68.99.' });

function web(handlers: { search?: (call: Call) => Reply; fetch?: (call: Call) => Reply; chat?: (call: Call) => Reply }): Call[] {
  return fakeFetch((call) => {
    if (call.url.endsWith('/api/web_search')) return handlers.search ? handlers.search(call) : { json: { results: [] } };
    if (call.url.endsWith('/api/web_fetch')) return handlers.fetch ? handlers.fetch(call) : { json: { title: 'Page', content: 'Page content $69.00' } };
    return handlers.chat ? handlers.chat(call) : chatReply({ found: false, low: 0, high: 0, sources: [], rationale: 'none' });
  });
}

describe('ollamaPrice', () => {
  it('keeps only allowlisted retailers and returns a verified lookup', async () => {
    const calls = web({
      search: () => ({ json: { results: [{ title: 'Tap', url: HD, content: '$69.00' }, { title: 'Tap', url: 'https://www.amazon.com/tap', content: '$50' }] } }),
      chat: () => chatReply(foundAt(HD)),
    });
    const out = await ollamaPrice(env, priceReq);
    expect(out).toMatchObject({ found: true, low: 6899, high: 7900, retryable: false });
    expect(out.sources.map((s) => [s.url, s.price])).toEqual([[HD, 6899]]);

    const search = calls.find((c) => c.url === 'https://web.test/api/web_search')!;
    expect(search.headers.authorization).toBe('Bearer key-1');
    expect(search.body.query).toMatch(/site:homedepot\.com/);
    expect(calls.filter((c) => c.url.endsWith('/api/web_fetch')).map((c) => c.body.url)).toEqual([HD]);
    const prompt = chatCalls(calls)[0].body.messages[1].content as string;
    expect(prompt).toContain(HD);
    expect(prompt).not.toContain('amazon.com');
  });

  it('drops a cited URL that search never returned', async () => {
    web({
      search: () => ({ json: { results: [{ title: 'Tap', url: HD, content: '$69.00' }] } }),
      chat: () => chatReply(foundAt('https://www.lowes.com/made-up')),
    });
    const out = await ollamaPrice(env, priceReq);
    expect(out.found).toBe(false);
    expect(out.sources).toEqual([]);
  });

  it('retries without site filters, then gives up without calling the model', async () => {
    const calls = web({ search: () => ({ json: { results: [{ title: 'Tap', url: 'https://www.amazon.com/tap', content: '$50' }] } }) });
    const out = await ollamaPrice(env, priceReq);
    const searches = calls.filter((c) => c.url.endsWith('/api/web_search'));
    expect(searches).toHaveLength(2);
    expect(searches[1].body.query).not.toMatch(/site:/);
    expect(chatCalls(calls)).toHaveLength(0);
    expect(out).toMatchObject({ found: false, sources: [], retryable: false });
    expect(out.rationale).toMatch(/No retailer pages/);
  });

  it('uses the search snippet when fetching a page fails', async () => {
    const calls = web({
      search: () => ({ json: { results: [{ title: 'Tap', url: HD, content: 'Snippet says $69.00' }] } }),
      fetch: () => ({ status: 500 }),
      chat: () => chatReply(foundAt(HD)),
    });
    const out = await ollamaPrice(env, priceReq);
    expect(out.found).toBe(true);
    expect(chatCalls(calls)[0].body.messages[1].content).toContain('Snippet says $69.00');
  });

  it('settles as not found when the model cannot read a price from real pages', async () => {
    web({ search: () => ({ json: { results: [{ title: 'Tap', url: HD, content: '$69.00' }] } }), chat: () => chatReply('no idea') });
    const out = await ollamaPrice(env, priceReq);
    expect(out).toMatchObject({ found: false, retryable: false });
    expect(out.rationale).toMatch(/did not match the schema/);
  });

  it('returns a retryable estimate that names a rejected API key', async () => {
    web({ search: () => ({ status: 401 }) });
    const out = await ollamaPrice(env, priceReq);
    expect(out.found).toBe(false);
    expect(out.rationale).toMatch(/OLLAMA_API_KEY/);
    expect(out.retryable).toBe(true);
  });
});

describe('price query helpers', () => {
  it('builds a site-restricted query from the material', () => {
    const q = priceQuery({ ...priceReq, material: { ...priceReq.material, brand: 'Moen', spec: 'chrome' } }, ['homedepot.com', 'lowes.com']);
    expect(q).toBe('Moen Basin mixer tap chrome price (site:homedepot.com OR site:lowes.com)');
  });

  it('matches retailer domains and their subdomains only', () => {
    expect(isAllowed('https://www.lowes.com/p/1', ['lowes.com'])).toBe(true);
    expect(isAllowed('https://lowes.com.evil.io/p/1', ['lowes.com'])).toBe(false);
    expect(isAllowed('not a url', ['lowes.com'])).toBe(false);
  });
});
