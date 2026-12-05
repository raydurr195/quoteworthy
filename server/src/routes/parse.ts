import { Hono } from 'hono';
import { ParseRequestSchema, type ParseResponse } from '@estimate/shared';
import { ParseFailedError } from '../llm/parse';
import type { LlmProvider } from '../llm/provider';

export function parseRoutes(provider: LlmProvider): Hono {
  const app = new Hono();
  app.post('/', async (c) => {
    const body = ParseRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'bad_request', detail: body.error.message }, 400);
    try {
      const result = await provider.parse(body.data);
      const res: ParseResponse = { result, mode: provider.mode };
      return c.json(res);
    } catch (err) {
      if (err instanceof ParseFailedError) return c.json({ error: 'parse_failed', reason: err.reason, detail: err.message }, 502);
      console.error(err);
      return c.json({ error: 'internal' }, 500);
    }
  });
  return app;
}
