// Cloudflare Workers entry point.
//
// Serves the exported web app and the API from one origin, so the browser makes same-origin
// requests and a Cloudflare Access session cookie covers both. `src/index.ts` stays the Node
// entry; it is not imported here because it pulls in node:fs and node:https for local TLS.
import { createApp } from './app';
import { readEnv } from './env';
import { providerFor } from './llm/provider';

/**
 * Minimal local shapes instead of @cloudflare/workers-types: the server's tsconfig sets
 * `types: ["node", "jest"]`, and adding the Workers globals there collides with Node's.
 */
interface AssetFetcher {
  fetch(request: Request): Promise<Response>;
}

export interface WorkerEnv extends Record<string, unknown> {
  /** Bound by the [assets] block in wrangler.toml. */
  ASSETS: AssetFetcher;
}

// Built once per isolate rather than per request: readEnv validates, and providerFor creates the
// Anthropic client.
let cached: ReturnType<typeof createApp> | null = null;

function appFor(env: WorkerEnv): ReturnType<typeof createApp> {
  if (!cached) {
    const parsed = readEnv(env as unknown as NodeJS.ProcessEnv);
    cached = createApp(parsed, providerFor(parsed));
  }
  return cached;
}

export default {
  // Hono's fetch is sync-or-async, hence the union rather than Promise<Response>.
  fetch(request: Request, env: WorkerEnv, ctx: unknown): Response | Promise<Response> {
    const { pathname } = new URL(request.url);
    // Everything that is not the API is the static export, including the SPA fallback that
    // `not_found_handling = "single-page-application"` gives us.
    if (!pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    return appFor(env).fetch(request, env, ctx as never);
  },
};
