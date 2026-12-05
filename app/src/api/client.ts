import { Platform } from 'react-native';
import Constants from 'expo-constants';
import type { LlmMode, ParseRequest, ParseResponse, PriceRequest, PriceResponse } from '@estimate/shared';

export class ApiError extends Error {
  constructor(message: string, readonly status: number, readonly code: string | null, readonly reason: string | null = null) {
    super(message);
  }
}

export interface ServerHealth {
  ok: boolean;
  mode: LlmMode;
  model: string | null;
}

/**
 * Shared bearer token, when the server it talks to sets API_TOKEN. Baked in at export time, so it
 * is readable in the bundle: it is a gate against strangers finding the API, not a user secret.
 * A deployment behind Cloudflare Access does not need it.
 */
function authHeaders(): Record<string, string> {
  const token = process.env.EXPO_PUBLIC_API_TOKEN;
  return token ? { authorization: `Bearer ${token}` } : {};
}

/**
 * Server base URL: `EXPO_PUBLIC_API_URL` wins, then the current origin, then the dev host.
 *
 * On web the port decides. A deployment serves the app and the API from one origin on the
 * default port, so the API is same-origin and appending :8787 would point at nothing. A dev
 * server always has an explicit port (8081 for the static export, Expo's own otherwise), and
 * there the API is a separate process on 8787.
 */
export function apiBaseUrl(): string {
  const env = process.env.EXPO_PUBLIC_API_URL;
  if (env) return env.replace(/\/$/, '');
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const { protocol, hostname, port, origin } = window.location;
    return port ? `${protocol}//${hostname}:8787` : origin;
  }
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return `http://${host ?? 'localhost'}:8787`;
}

async function post<T>(path: string, body: unknown, timeoutMs: number): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${apiBaseUrl()}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...authHeaders() },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const json = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) {
      throw new ApiError((json.detail as string) ?? `Request failed (${res.status})`, res.status, (json.error as string) ?? null, (json.reason as string) ?? null);
    }
    return json as T;
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  parse: (req: ParseRequest) => post<ParseResponse>('/api/parse', req, 90_000),
  // Must exceed the server's PRICE_TIMEOUT_MS so its own timeout answer wins the race.
  price: (req: PriceRequest) => post<PriceResponse>('/api/price', req, 60_000),
  health: async (): Promise<ServerHealth | null> => {
    try {
      const res = await fetch(`${apiBaseUrl()}/api/health`, { headers: authHeaders() });
      return res.ok ? ((await res.json()) as ServerHealth) : null;
    } catch {
      return null;
    }
  },
};
