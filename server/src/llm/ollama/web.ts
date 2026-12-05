import type { OllamaEnv } from '../../env';
import { OllamaError, errorText } from './errors';

export const WEB_TIMEOUT_MS = 10_000;

export interface WebResult {
  title: string;
  url: string;
  content: string;
}

/** Ollama's hosted web search (needs OLLAMA_API_KEY). Returns at most 10 results. */
export async function webSearch(env: OllamaEnv, query: string, maxResults: number, signal?: AbortSignal): Promise<WebResult[]> {
  const body = await post<{ results?: Partial<WebResult>[] }>(env, '/api/web_search', { query, max_results: Math.min(Math.max(maxResults, 1), 10) }, signal);
  return (body.results ?? [])
    .filter((r) => typeof r.url === 'string')
    .map((r) => ({ url: r.url as string, title: r.title ?? '', content: r.content ?? '' }));
}

/** Readable text of one page via Ollama's hosted web fetch. */
export async function webFetch(env: OllamaEnv, url: string, signal?: AbortSignal): Promise<{ title: string; content: string }> {
  const body = await post<{ title?: string; content?: string }>(env, '/api/web_fetch', { url }, signal);
  return { title: body.title ?? '', content: body.content ?? '' };
}

async function post<T>(env: OllamaEnv, path: string, payload: unknown, signal?: AbortSignal): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), WEB_TIMEOUT_MS);
  const onAbort = () => controller.abort();
  signal?.addEventListener('abort', onAbort);
  try {
    const res = await fetch(`${env.webUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${env.apiKey}` },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (res.status === 401 || res.status === 403) throw new OllamaError(`Ollama web search rejected OLLAMA_API_KEY (HTTP ${res.status}).`, 'auth');
    if (!res.ok) throw new OllamaError(`Ollama web search returned HTTP ${res.status}.`, 'http');
    return (await res.json()) as T;
  } catch (err) {
    if (err instanceof OllamaError) throw err;
    if (controller.signal.aborted) throw new OllamaError('Ollama web search timed out.', 'timeout');
    throw new OllamaError(`Couldn't reach Ollama web search (${errorText(err)}).`, 'unreachable');
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', onAbort);
  }
}
