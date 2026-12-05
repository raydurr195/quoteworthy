import type Anthropic from '@anthropic-ai/sdk';
import { extractTrailingJson, livePrice, searchUrls, toolErrored } from '../src/llm/price';

type Msg = Partial<Anthropic.Message> & { content: Anthropic.ContentBlock[]; stop_reason: Anthropic.Message['stop_reason'] };

const searchResult = (urls: string[]): Anthropic.ContentBlock =>
  ({
    type: 'web_search_tool_result',
    tool_use_id: 't1',
    content: urls.map((url) => ({ type: 'web_search_result', url, title: 't', encrypted_content: '', page_age: null })),
  }) as unknown as Anthropic.ContentBlock;

const searchError = (): Anthropic.ContentBlock =>
  ({ type: 'web_search_tool_result', tool_use_id: 't1', content: { type: 'web_search_tool_result_error', error_code: 'max_uses_exceeded' } }) as unknown as Anthropic.ContentBlock;

const fetchResult = (url: string): Anthropic.ContentBlock =>
  ({ type: 'web_fetch_tool_result', tool_use_id: 't2', content: { type: 'web_fetch_result', url, retrieved_at: '', content: { type: 'document', source: { type: 'text', media_type: 'text/plain', data: 'page' } } } }) as unknown as Anthropic.ContentBlock;

const fetchError = (): Anthropic.ContentBlock =>
  ({ type: 'web_fetch_tool_result', tool_use_id: 't2', content: { type: 'web_fetch_tool_result_error', error_code: 'url_not_accessible' } }) as unknown as Anthropic.ContentBlock;

const text = (t: string): Anthropic.ContentBlock => ({ type: 'text', text: t, citations: null }) as Anthropic.ContentBlock;

function fakeClient(turns: Msg[], parseOutput: unknown = null) {
  const create = jest.fn();
  turns.forEach((t) => create.mockResolvedValueOnce(t));
  const parse = jest.fn().mockResolvedValue({ parsed_output: parseOutput });
  return { client: { messages: { create, parse } } as unknown as Anthropic, create, parse };
}

const req = { material: { name: 'Basin mixer tap', normalizedName: 'basin mixer tap', spec: null, brand: null, unit: 'each' as const }, region: 'US', currency: 'USD', preferredSuppliers: [] };
const PAGE = 'https://www.homedepot.com/p/1';
const good = `{"found":true,"low":5499,"high":6299,"sources":[{"url":"${PAGE}","title":"Tap","retailer":"Home Depot","price":5499}],"rationale":"ok"}`;
const fence = (json: string) => text('```json\n' + json + '\n```');

/** The search phase's reply: one search, then the chosen URLs as trailing JSON. */
const searchPhase = (urls: string[], chosen = urls): Msg[] => [
  { stop_reason: 'pause_turn', content: [searchResult(urls)] },
  { stop_reason: 'end_turn', content: [fence(JSON.stringify({ urls: chosen }))] },
];

/** The fetch phase's reply: one fetch, then the price as trailing JSON. */
const fetchPhase = (url: string, json = good): Msg[] => [
  { stop_reason: 'pause_turn', content: [fetchResult(url)] },
  { stop_reason: 'end_turn', content: [fence(json)] },
];

describe('extractTrailingJson', () => {
  it('reads a fenced block or a bare trailing object', () => {
    expect(extractTrailingJson('Notes...\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(extractTrailingJson('Notes {"b":2}')).toEqual({ b: 2 });
    expect(extractTrailingJson('nothing here')).toBeNull();
  });
});

describe('searchUrls', () => {
  it('collects result urls and skips error objects', () => {
    expect([...searchUrls([searchResult(['https://a', 'https://b']), searchError()])]).toEqual(['https://a', 'https://b']);
  });

  it('counts a fetched page as evidence, since the API only fetches prior-context urls', () => {
    expect([...searchUrls([searchResult(['https://a']), fetchResult('https://b')])]).toEqual(['https://a', 'https://b']);
  });

  it('skips fetch errors', () => {
    expect([...searchUrls([fetchError()])]).toEqual([]);
  });
});

describe('toolErrored', () => {
  it('tells a tool error apart from results', () => {
    expect(toolErrored([searchResult(['https://a'])])).toBe(false);
    expect(toolErrored([searchResult([])])).toBe(false); // empty is an answer, not a failure
    expect(toolErrored([searchError()])).toBe(true);
    expect(toolErrored([fetchError()])).toBe(true);
  });
});

describe('livePrice', () => {
  it('searches, then fetches only the chosen page, and verifies the source', async () => {
    const { client, create } = fakeClient([...searchPhase([PAGE, 'https://www.lowes.com/p/2']), ...fetchPhase(PAGE)]);
    const out = await livePrice(client, 'm', req);
    expect(out.found).toBe(true);
    expect(out.low).toBe(5499);
    expect(out.sources).toHaveLength(1);
    expect(out.retryable).toBe(false);

    // Two phases, each resuming once through pause_turn.
    expect(create).toHaveBeenCalledTimes(4);
    const searchTools = create.mock.calls[0][0].tools.map((t: { name: string }) => t.name);
    const fetchTools = create.mock.calls[2][0].tools.map((t: { name: string }) => t.name);
    expect(searchTools).toEqual(['web_search']);
    expect(fetchTools).toEqual(['web_fetch']);
    // One search per lookup, and it is the server that decides that.
    expect(create.mock.calls[0][0].tools[0].max_uses).toBe(1);
  });

  it('starts the fetch phase as a fresh conversation carrying only the chosen urls', async () => {
    const { client, create } = fakeClient([...searchPhase([PAGE, 'https://www.lowes.com/p/2'], [PAGE]), ...fetchPhase(PAGE)]);
    await livePrice(client, 'm', req);

    // The search phase carried its results forward to resume (runPhase mutates the array it
    // passes, so these assertions read the conversation as it ended, not as it was sent).
    const searchMessages = create.mock.calls[0][0].messages;
    expect(searchMessages.some((m: Anthropic.MessageParam) => JSON.stringify(m.content).includes('web_search_tool_result'))).toBe(true);

    // The fetch phase is a separate conversation: it opens with one user message naming only
    // the chosen page, and the search results never enter it. That is the whole saving.
    const fetchMessages = create.mock.calls[2][0].messages;
    expect(fetchMessages[0].role).toBe('user');
    expect(fetchMessages[0].content).toContain(PAGE);
    expect(fetchMessages[0].content).not.toContain('https://www.lowes.com/p/2');
    expect(JSON.stringify(fetchMessages)).not.toContain('web_search_tool_result');
    // Only the one page it was given, so only one fetch is allowed.
    expect(create.mock.calls[2][0].tools[0].max_uses).toBe(1);
  });

  it('ignores a url the search did not actually return', async () => {
    const { client, create } = fakeClient([...searchPhase([PAGE], ['https://invented.example/p']), ...fetchPhase(PAGE)]);
    await livePrice(client, 'm', req);
    // Fell back to the search order rather than fetching the model's invention.
    expect(create.mock.calls[2][0].messages[0].content).toContain(PAGE);
    expect(create.mock.calls[2][0].messages[0].content).not.toContain('invented.example');
  });

  it('falls back to the search order when the model names no usable url', async () => {
    const { client, create } = fakeClient([
      { stop_reason: 'pause_turn', content: [searchResult([PAGE, 'https://www.lowes.com/p/2', 'https://www.menards.com/p/3'])] },
      { stop_reason: 'end_turn', content: [text('no json here')] },
      ...fetchPhase(PAGE),
    ]);
    const out = await livePrice(client, 'm', req);
    expect(out.found).toBe(true);
    // Capped at MAX_CANDIDATES, so the third result is not carried over.
    expect(create.mock.calls[2][0].messages[0].content).not.toContain('menards');
  });

  it('does not retry when the search found nothing', async () => {
    const { client, create } = fakeClient([
      { stop_reason: 'pause_turn', content: [searchResult([])] },
      { stop_reason: 'end_turn', content: [fence('{"urls":[]}')] },
    ]);
    const out = await livePrice(client, 'm', req);
    expect(out.found).toBe(false);
    expect(out.retryable).toBe(false);
    expect(create).toHaveBeenCalledTimes(2); // never reached the fetch phase
  });

  it('retries when the search itself errored', async () => {
    const { client } = fakeClient([{ stop_reason: 'end_turn', content: [searchError(), fence('{"urls":[]}')] }]);
    const out = await livePrice(client, 'm', req);
    expect(out.found).toBe(false);
    expect(out.retryable).toBe(true);
  });

  it('falls back to a parse call when the fetch phase JSON is malformed', async () => {
    const { client, parse } = fakeClient(
      [...searchPhase([PAGE]), { stop_reason: 'pause_turn', content: [fetchResult(PAGE)] }, { stop_reason: 'end_turn', content: [text('Price is about $54.99, no json here')] }],
      JSON.parse(good),
    );
    const out = await livePrice(client, 'm', req);
    expect(parse).toHaveBeenCalledTimes(1);
    expect(out.found).toBe(true);
  });

  it('downgrades to an estimate when the cited source was never returned by the tooling', async () => {
    const elsewhere = good.replace(PAGE, 'https://www.example.com/p/9');
    const { client } = fakeClient([...searchPhase([PAGE]), ...fetchPhase(PAGE, elsewhere)]);
    const out = await livePrice(client, 'm', req);
    expect(out.found).toBe(false);
    expect(out.sources).toEqual([]);
    expect(out.low).toBe(5499); // keeps the model's range, but as an estimate
  });

  it('returns an estimate when the model says found=false after fetching', async () => {
    const notFound = good.replace('"found":true', '"found":false');
    const { client } = fakeClient([...searchPhase([PAGE]), ...fetchPhase(PAGE, notFound)]);
    const out = await livePrice(client, 'm', req);
    expect(out.found).toBe(false);
    expect(out.retryable).toBe(false);
  });

  it('returns an estimate on refusal in either phase', async () => {
    const onSearch = fakeClient([{ stop_reason: 'refusal', content: [] }]);
    expect(await livePrice(onSearch.client, 'm', req)).toMatchObject({ found: false, retryable: true, rationale: expect.stringMatching(/declined/) });

    const onFetch = fakeClient([...searchPhase([PAGE]), { stop_reason: 'refusal', content: [] }]);
    expect(await livePrice(onFetch.client, 'm', req)).toMatchObject({ found: false, retryable: true, rationale: expect.stringMatching(/declined/) });
  });
});
