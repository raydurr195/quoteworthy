import { addUsage, costUsd, emptyUsage, mergeUsage, ratesFor, sumUsage } from '../src/llm/usage';

const apiUsage = (o: Partial<Record<string, unknown>> = {}) => ({
  input_tokens: 100,
  output_tokens: 20,
  cache_read_input_tokens: 0,
  cache_creation_input_tokens: 0,
  server_tool_use: { web_search_requests: 1 },
  ...o,
});

describe('addUsage', () => {
  it('counts every call, even one that reports no usage', () => {
    const u = emptyUsage();
    addUsage(u, apiUsage());
    addUsage(u, undefined);
    expect(u.calls).toBe(2);
    expect(u.inputTokens).toBe(100);
  });

  it('treats missing and null fields as zero rather than NaN', () => {
    const u = addUsage(emptyUsage(), { input_tokens: 50, output_tokens: null, server_tool_use: null });
    expect(u).toMatchObject({ inputTokens: 50, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, searches: 0 });
  });

  it('accumulates searches across calls, since that is the only per-call fee', () => {
    const u = emptyUsage();
    addUsage(u, apiUsage());
    addUsage(u, apiUsage({ server_tool_use: { web_search_requests: 2 } }));
    expect(u.searches).toBe(3);
  });
});

describe('mergeUsage and sumUsage', () => {
  it('adds every field, including the call count', () => {
    const a = addUsage(emptyUsage(), apiUsage());
    const b = addUsage(emptyUsage(), apiUsage({ input_tokens: 400, cache_read_input_tokens: 900 }));
    expect(sumUsage([a, b])).toEqual({ inputTokens: 500, outputTokens: 40, cacheReadTokens: 900, cacheWriteTokens: 0, searches: 2, calls: 2 });
  });

  it('ignores an absent part, so a provider that reports nothing is harmless', () => {
    const a = addUsage(emptyUsage(), apiUsage());
    expect(sumUsage([a, undefined])).toEqual(a);
    expect(mergeUsage({ ...a }, undefined)).toEqual(a);
  });
});

describe('ratesFor', () => {
  it('matches a dated snapshot by prefix', () => {
    expect(ratesFor('claude-haiku-4-5-20251001')).toEqual(ratesFor('claude-haiku-4-5'));
  });

  it('is null for a model with no published rates, rather than guessing', () => {
    expect(ratesFor('some-other-model')).toBeNull();
  });
});

describe('costUsd', () => {
  it('prices each token class at its own rate plus the search fee', () => {
    const u = { inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, searches: 0, calls: 1 };
    expect(costUsd(u, 'claude-sonnet-5')).toBeCloseTo(2, 6); // $2 / MTok input
    expect(costUsd({ ...u, inputTokens: 0, outputTokens: 1_000_000 }, 'claude-sonnet-5')).toBeCloseTo(10, 6);
    expect(costUsd({ ...u, inputTokens: 0, cacheReadTokens: 1_000_000 }, 'claude-sonnet-5')).toBeCloseTo(0.2, 6);
    expect(costUsd({ ...u, inputTokens: 0, cacheWriteTokens: 1_000_000 }, 'claude-sonnet-5')).toBeCloseTo(2.5, 6);
    expect(costUsd({ ...u, inputTokens: 0, searches: 1 }, 'claude-sonnet-5')).toBeCloseTo(0.01, 6);
  });

  it('a cache read is a tenth of base input and a write is 1.25x, per the published multipliers', () => {
    const base = costUsd({ inputTokens: 1000, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0, searches: 0, calls: 1 }, 'claude-sonnet-5')!;
    const read = costUsd({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 1000, cacheWriteTokens: 0, searches: 0, calls: 1 }, 'claude-sonnet-5')!;
    const write = costUsd({ inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 1000, searches: 0, calls: 1 }, 'claude-sonnet-5')!;
    expect(read / base).toBeCloseTo(0.1, 6);
    expect(write / base).toBeCloseTo(1.25, 6);
  });

  it('returns null for an unknown model instead of a wrong number', () => {
    expect(costUsd(emptyUsage(), 'some-other-model')).toBeNull();
  });

  it('is zero for an empty total', () => {
    expect(costUsd(emptyUsage(), 'claude-sonnet-5')).toBe(0);
  });
});
