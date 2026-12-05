import { VANITY_TRANSCRIPT } from '@estimate/shared';
import { createApp } from '../src/app';
import type { Env } from '../src/env';

const baseEnv: Env = {
  apiKey: undefined,
  mode: 'mock',
  apiToken: undefined,
  allowedOrigins: [],
  port: 0,
  model: 'claude-opus-5',
  mockDelayMs: 0,
  ollama: null,
  tls: null,
};

const TOKEN = 'test-token-abcdef';
const body = { transcript: [{ role: 'user', text: VANITY_TRANSCRIPT, at: 'now', via: 'typed' }], profile: { trade: 'plumber', region: 'US', currency: 'USD', units: 'imperial', hourlyRate: 4500 } };

const parse = (app: ReturnType<typeof createApp>, headers: Record<string, string> = {}) =>
  app.request('/api/parse', { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('API token', () => {
  describe('when no token is configured', () => {
    const app = createApp(baseEnv);

    it('leaves parse open, so a fresh clone and the tests need no configuration', async () => {
      expect((await parse(app)).status).toBe(200);
    });

    it('ignores an Authorization header rather than rejecting it', async () => {
      expect((await parse(app, { authorization: 'Bearer anything' })).status).toBe(200);
    });
  });

  describe('when a token is configured', () => {
    const app = createApp({ ...baseEnv, apiToken: TOKEN });

    it('rejects a request with no Authorization header', async () => {
      const res = await parse(app);
      expect(res.status).toBe(401);
      expect(await res.json()).toEqual({ error: 'unauthorized', detail: expect.any(String) });
    });

    it('rejects a wrong token', async () => {
      expect((await parse(app, { authorization: `Bearer ${TOKEN}-wrong` })).status).toBe(401);
    });

    it('rejects a token of the right length but wrong content', async () => {
      const sameLength = TOKEN.slice(0, -1) + 'X';
      expect((await parse(app, { authorization: `Bearer ${sameLength}` })).status).toBe(401);
    });

    it('rejects a bare token with no Bearer prefix', async () => {
      expect((await parse(app, { authorization: TOKEN })).status).toBe(401);
    });

    it('accepts the right token', async () => {
      expect((await parse(app, { authorization: `Bearer ${TOKEN}` })).status).toBe(200);
    });

    it('guards /api/price too', async () => {
      const res = await app.request('/api/price', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ material: { name: 'Basin tap', normalizedName: 'basin tap', spec: null, brand: null, unit: 'each' }, region: 'US', currency: 'USD' }),
      });
      expect(res.status).toBe(401);
    });

    it('leaves /api/health open so the About screen can still report status', async () => {
      expect((await app.request('/api/health')).status).toBe(200);
    });

    it('does not reject the CORS preflight', async () => {
      const res = await app.request('/api/parse', {
        method: 'OPTIONS',
        headers: { origin: 'https://example.com', 'access-control-request-method': 'POST' },
      });
      expect(res.status).not.toBe(401);
    });
  });

  describe('CORS origins', () => {
    it('echoes any origin when none are configured', async () => {
      const app = createApp(baseEnv);
      const res = await app.request('/api/health', { headers: { origin: 'https://anywhere.example' } });
      expect(res.headers.get('access-control-allow-origin')).toBe('*');
    });

    it('allows a configured origin and not an unlisted one', async () => {
      const app = createApp({ ...baseEnv, allowedOrigins: ['https://quoteworthy.example'] });
      const allowed = await app.request('/api/health', { headers: { origin: 'https://quoteworthy.example' } });
      expect(allowed.headers.get('access-control-allow-origin')).toBe('https://quoteworthy.example');
      const denied = await app.request('/api/health', { headers: { origin: 'https://evil.example' } });
      expect(denied.headers.get('access-control-allow-origin')).not.toBe('https://evil.example');
    });
  });
});
