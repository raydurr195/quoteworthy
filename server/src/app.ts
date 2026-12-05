import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './env';
import { providerFor, type LlmProvider } from './llm/provider';
import { requireToken } from './middleware/auth';
import { parseRoutes } from './routes/parse';
import { priceRoutes } from './routes/price';

export function createApp(env: Env, provider: LlmProvider = providerFor(env)): Hono {
  const app = new Hono();
  // CORS first: it answers the preflight itself, so OPTIONS is never rejected by the token check.
  app.use('*', env.allowedOrigins.length > 0 ? cors({ origin: env.allowedOrigins }) : cors());
  app.get('/api/health', (c) => c.json({ ok: true, mode: provider.mode, model: provider.model }));
  app.use('/api/parse/*', requireToken(env.apiToken));
  app.use('/api/price/*', requireToken(env.apiToken));
  app.route('/api/parse', parseRoutes(provider));
  app.route('/api/price', priceRoutes(provider));
  return app;
}
