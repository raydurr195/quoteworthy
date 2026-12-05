import type { MiddlewareHandler } from 'hono';

/**
 * Constant-time string compare. Written by hand rather than with node:crypto so the same code
 * runs on Node and on Cloudflare Workers. Unequal lengths return early, which leaks the token's
 * length but not its contents; the token is a random string, so that is not worth hiding.
 */
function safeEqual(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i += 1) diff |= left[i] ^ right[i];
  return diff === 0;
}

/**
 * Requires `Authorization: Bearer <token>` when a token is configured, and does nothing at all
 * when one is not. Unset is the default so `npm run dev:server`, the tests, the Playwright smoke
 * test and a fresh clone all keep working with no configuration.
 *
 * Deliberately not mounted on /api/health: the About screen reads it to show server status, and
 * it exposes only the mode and model name.
 */
export function requireToken(expected: string | undefined): MiddlewareHandler {
  return async (c, next) => {
    if (!expected) return next();
    const header = c.req.header('authorization') ?? '';
    const supplied = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
    if (!supplied || !safeEqual(supplied, expected)) {
      // Same { error, detail } shape every other route returns, so the app's ApiError reads it.
      return c.json({ error: 'unauthorized', detail: 'This app is not authorised for this server.' }, 401);
    }
    return next();
  };
}
