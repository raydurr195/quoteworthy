import { ParseOutputSchema, ParseResponseSchema, PriceResponseSchema, VANITY_TRANSCRIPT, vanityFixture } from '@estimate/shared';
import { createApp } from '../src/app';
import type { Env } from '../src/env';
import type { LlmProvider } from '../src/llm/provider';

const env: Env = { apiKey: undefined, mode: 'mock', apiToken: undefined, allowedOrigins: [], port: 0, model: 'claude-opus-5', mockDelayMs: 0, ollama: null, tls: null };
const app = createApp(env);

const post = (path: string, body: unknown, target = app) =>
  target.request(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

const profile = { trade: 'plumber', region: 'US', currency: 'USD', units: 'imperial', hourlyRate: 4500 };
const material = (name: string, normalizedName: string) => ({ material: { name, normalizedName, spec: null, brand: null, unit: 'each' }, region: 'US', currency: 'USD' });

describe('mock-mode routes', () => {
  it('reports health and mode', async () => {
    const res = await app.request('/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, mode: 'mock', model: null });
  });

  it('parses the vanity transcript into a schema-valid estimate', async () => {
    const res = await post('/api/parse', { transcript: [{ role: 'user', text: VANITY_TRANSCRIPT, at: 'now', via: 'typed' }], profile });
    expect(res.status).toBe(200);
    const json = (await res.json()) as { mode: string; result: unknown };
    expect(json.mode).toBe('mock');
    const parsed = ParseOutputSchema.parse(json.result);
    expect(parsed.jobType).toBe('bathroom_vanity_replace');
    expect(parsed.labour[0].hours).toEqual({ low: 6, high: 6 });
  });

  it('applies preferences in mock mode', async () => {
    const res = await post('/api/parse', {
      transcript: [{ role: 'user', text: VANITY_TRANSCRIPT, at: 'now', via: 'typed' }],
      profile,
      preferences: [{ key: 'basin mixer tap', displayName: 'Basin mixer tap', preferredBrand: 'Bristan', preferredSupplier: null, typicalQuantity: null }],
    });
    const json = (await res.json()) as { result: { materials: { id: string; brand: string; brandProvenance: { kind: string } }[] } };
    const tap = json.result.materials.find((m: { id: string }) => m.id === 'mat_tap');
    expect(tap?.brand).toBe('Bristan');
    expect(tap?.brandProvenance.kind).toBe('preference');
  });

  it('rejects a bad request body', async () => {
    const res = await post('/api/parse', { nope: true });
    expect(res.status).toBe(400);
  });

  it('prices known materials as lookups and unknown ones as estimates', async () => {
    const k = PriceResponseSchema.parse(await (await post('/api/price', material('Basin mixer tap', 'basin mixer tap'))).json());
    expect(k.source).toBe('lookup');
    expect(k.sources.length).toBeGreaterThan(0);
    expect(k.unitPrice.low).toBe(6900);
    expect(k.retryable).toBe(false);

    const u = PriceResponseSchema.parse(await (await post('/api/price', material('Gold-plated widget', 'gold plated widget'))).json());
    expect(u.source).toBe('estimated');
    expect(u.sources).toEqual([]);
  });

  it('serves repeated lookups from cache', async () => {
    const body = material('Basin mixer tap', 'basin mixer tap');
    await post('/api/price', body);
    const second = (await (await post('/api/price', body)).json()) as { cached?: boolean };
    expect(second.cached).toBe(true);
  });

  it('caches a settled "not found" answer', async () => {
    const body = material('Titanium doorstop', 'titanium doorstop');
    const first = (await (await post('/api/price', body)).json()) as { cached?: boolean; source: string; retryable: boolean };
    expect(first).toMatchObject({ source: 'estimated', retryable: false });
    expect(first.cached).toBeUndefined();
    const second = (await (await post('/api/price', body)).json()) as { cached?: boolean };
    expect(second.cached).toBe(true);
  });
});

describe('injected provider', () => {
  let priceCalls = 0;
  const provider: LlmProvider = {
    mode: 'ollama',
    model: 'local-test',
    parse: async () => vanityFixture.output,
    price: async () => {
      priceCalls++;
      return { found: false, low: 0, high: 0, sources: [], rationale: 'Price lookup timed out.', retryable: true };
    },
  };
  const withProvider = createApp(env, provider);

  it('reports the provider in health and responses', async () => {
    expect(await (await withProvider.request('/api/health')).json()).toEqual({ ok: true, mode: 'ollama', model: 'local-test' });

    const parsed = ParseResponseSchema.parse(await (await post('/api/parse', { transcript: [{ role: 'user', text: VANITY_TRANSCRIPT, at: 'now', via: 'typed' }], profile }, withProvider)).json());
    expect(parsed.mode).toBe('ollama');

    const priced = PriceResponseSchema.parse(await (await post('/api/price', material('Basin mixer tap', 'basin mixer tap'), withProvider)).json());
    expect(priced).toMatchObject({ mode: 'ollama', source: 'estimated', sources: [], retryable: true });
  });

  it('never caches a retryable failure', async () => {
    const body = material('Copper elbow', 'copper elbow');
    const before = priceCalls;
    await post('/api/price', body, withProvider);
    const second = (await (await post('/api/price', body, withProvider)).json()) as { cached?: boolean };
    expect(second.cached).toBeUndefined();
    expect(priceCalls - before).toBe(2);
  });
});
