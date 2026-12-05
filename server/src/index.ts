import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { serve } from '@hono/node-server';
import { createApp } from './app';
import { readEnv } from './env';
import { providerFor } from './llm/provider';

const env = readEnv();
const provider = providerFor(env);
const app = createApp(env, provider);

// Both options are optional, so omitting them leaves the plain-HTTP path exactly as it was.
const tls = env.tls
  ? { createServer, serverOptions: { cert: readFileSync(env.tls.certPath), key: readFileSync(env.tls.keyPath) } }
  : {};
const scheme = env.tls ? 'https' : 'http';

serve({ fetch: app.fetch, port: env.port, hostname: '0.0.0.0', ...tls }, (info) => {
  console.log(`estimate server listening on ${scheme}://localhost:${info.port} (mode: ${provider.mode}${provider.model ? `, model: ${provider.model}` : ''})`);
});
