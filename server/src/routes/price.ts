import { Hono } from 'hono';
import { NOT_FOUND_TTL_HOURS, PriceRequestSchema, type PriceResponse } from '@estimate/shared';
import { LruCache } from '../cache/lru';
import type { LlmProvider } from '../llm/provider';
import { costUsd } from '../llm/usage';

export function priceRoutes(provider: LlmProvider, cache = new LruCache<PriceResponse>()): Hono {
  const app = new Hono();
  app.post('/', async (c) => {
    const body = PriceRequestSchema.safeParse(await c.req.json().catch(() => null));
    if (!body.success) return c.json({ error: 'bad_request', detail: body.error.message }, 400);
    const req = body.data;
    const key = `${req.material.normalizedName}|${req.material.brand ?? ''}|${req.region}`;
    const cached = cache.get(key);
    if (cached) return c.json({ ...cached, cached: true });
    try {
      const outcome = await provider.price(req);
      const res: PriceResponse = {
        unitPrice: { low: Math.round(outcome.low), high: Math.round(outcome.high) },
        currency: req.currency,
        source: outcome.found && outcome.sources.length > 0 ? 'lookup' : 'estimated',
        sources: outcome.found ? outcome.sources : [],
        rationale: outcome.rationale,
        fetchedAt: new Date().toISOString(),
        mode: provider.mode,
        retryable: outcome.retryable,
      };
      // One line per uncached lookup, so `wrangler tail` shows what the deployed app is spending.
      // Only the live provider reports usage; mock and Ollama have no bill.
      if (outcome.usage) {
        const cost = provider.model ? costUsd(outcome.usage, provider.model) : null;
        console.log(
          JSON.stringify({
            at: 'price.usage',
            material: req.material.normalizedName,
            source: res.source,
            ...outcome.usage,
            usd: cost === null ? null : Number(cost.toFixed(5)),
          }),
        );
      }
      // Verified prices and settled "not found" answers are worth reusing; transient failures are not.
      if (res.source === 'lookup') cache.set(key, res);
      else if (!res.retryable) cache.set(key, res, Date.now(), NOT_FOUND_TTL_HOURS * 3_600_000);
      return c.json(res);
    } catch (err) {
      console.error(err);
      return c.json({ error: 'internal' }, 500);
    }
  });
  return app;
}
