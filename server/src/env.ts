import { LLM_MODES, type LlmMode } from '@estimate/shared';

export type { LlmMode };

/** Ollama's `think` setting: false turns reasoning off; a level tunes how much. */
export type OllamaThink = boolean | 'low' | 'medium' | 'high';

export interface OllamaEnv {
  /** Local Ollama server that runs the model. */
  url: string;
  model: string;
  /** Key for Ollama's hosted web search, used for price lookups. */
  apiKey: string;
  webUrl: string;
  /** Unset uses the model's default, which for thinking models means thinking. */
  think?: OllamaThink;
  /** Context window per request; unset uses DEFAULT_NUM_CTX. */
  numCtx?: number;
}

/** Paths only: readEnv stays free of file I/O so it is cheap to test. */
export interface TlsEnv {
  certPath: string;
  keyPath: string;
}

export interface Env {
  apiKey: string | undefined;
  mode: LlmMode;
  /**
   * Shared bearer token for /api/parse and /api/price. Unset leaves both open, which is what
   * local development, the tests and a fresh clone all rely on.
   */
  apiToken: string | undefined;
  /** Origins allowed by CORS. Empty means any, matching the unauthenticated default. */
  allowedOrigins: string[];
  port: number;
  model: string;
  mockDelayMs: number;
  /** Set only when mode is 'ollama'. */
  ollama: OllamaEnv | null;
  /** Set only when both TLS_CERT and TLS_KEY are given; serves HTTPS for LAN device testing. */
  tls: TlsEnv | null;
}

const trimSlash = (url: string): string => url.replace(/\/+$/, '');

export function readEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const apiKey = source.ANTHROPIC_API_KEY || undefined;
  const requested = source.LLM_MODE || undefined;
  if (requested && !(LLM_MODES as readonly string[]).includes(requested)) {
    throw new Error(`LLM_MODE must be live, mock or ollama (got "${requested}")`);
  }
  const mode: LlmMode = (requested as LlmMode | undefined) ?? (apiKey ? 'live' : 'mock');
  if (mode === 'live' && !apiKey) {
    throw new Error('LLM_MODE=live requires ANTHROPIC_API_KEY');
  }
  const apiToken = source.API_TOKEN?.trim() || undefined;
  if (mode === 'live' && !apiToken) {
    console.warn('[env] LLM_MODE=live without API_TOKEN: /api/parse and /api/price are open to anyone who can reach this server.');
  }
  return {
    apiKey,
    mode,
    apiToken,
    allowedOrigins: readOrigins(source),
    port: Number(source.PORT ?? 8787),
    model: source.ANTHROPIC_MODEL ?? 'claude-opus-5',
    mockDelayMs: Number(source.MOCK_DELAY_MS ?? 400),
    ollama: mode === 'ollama' ? readOllama(source) : null,
    tls: readTls(source),
  };
}

/** Comma-separated origins; blank entries are dropped so a trailing comma is harmless. */
function readOrigins(source: NodeJS.ProcessEnv): string[] {
  return (source.ALLOWED_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

/**
 * HTTPS is opt-in: a phone on the LAN needs a secure context before the browser will expose
 * the microphone or register a service worker. Unset everywhere else, including CI.
 */
function readTls(source: NodeJS.ProcessEnv): TlsEnv | null {
  const certPath = source.TLS_CERT?.trim() || '';
  const keyPath = source.TLS_KEY?.trim() || '';
  if (!certPath && !keyPath) return null;
  const missing = [!certPath && 'TLS_CERT', !keyPath && 'TLS_KEY'].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`serving over HTTPS requires ${missing.join(' and ')} (both, or neither for plain HTTP)`);
  }
  return { certPath, keyPath };
}

function readOllama(source: NodeJS.ProcessEnv): OllamaEnv {
  const model = source.OLLAMA_MODEL || '';
  const apiKey = source.OLLAMA_API_KEY || '';
  const missing = [!model && 'OLLAMA_MODEL', !apiKey && 'OLLAMA_API_KEY'].filter(Boolean);
  if (missing.length > 0) {
    throw new Error(`LLM_MODE=ollama requires ${missing.join(' and ')} (the key is for Ollama's hosted web search, used for prices)`);
  }
  const think = parseThink(source.OLLAMA_THINK);
  const numCtx = parseNumCtx(source.OLLAMA_NUM_CTX);
  return {
    url: trimSlash(source.OLLAMA_URL || 'http://localhost:11434'),
    model,
    apiKey,
    webUrl: trimSlash(source.OLLAMA_WEB_URL || 'https://ollama.com'),
    ...(think !== undefined ? { think } : {}),
    ...(numCtx !== undefined ? { numCtx } : {}),
  };
}

/** "true"/"on", "false"/"off", or a level. Empty means "use the model's default". */
export function parseThink(value: string | undefined): OllamaThink | undefined {
  const v = value?.trim().toLowerCase();
  if (!v) return undefined;
  if (v === 'true' || v === 'on') return true;
  if (v === 'false' || v === 'off') return false;
  if (v === 'low' || v === 'medium' || v === 'high') return v;
  throw new Error(`OLLAMA_THINK must be true, false, low, medium or high (got "${value}")`);
}

function parseNumCtx(value: string | undefined): number | undefined {
  if (!value?.trim()) return undefined;
  const n = Number(value);
  if (!Number.isInteger(n) || n < 2048) throw new Error(`OLLAMA_NUM_CTX must be a whole number of at least 2048 (got "${value}")`);
  return n;
}
