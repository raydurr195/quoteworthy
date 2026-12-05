import { z } from 'zod';
import type { OllamaEnv } from '../../env';
import { OllamaError, errorText } from './errors';

type ChatMessage = { role: 'system' | 'user' | 'assistant'; content: string };

/**
 * The estimate prompt plus its JSON schema runs to several thousand tokens.
 * Ollama's default window can be smaller and silently drops the start of the prompt.
 */
export const DEFAULT_NUM_CTX = 16_384;

/** What one Ollama reply cost, for benchmarking models. */
export interface ChatStats {
  promptTokens: number;
  outputTokens: number;
  thinkingChars: number;
  loadMs: number;
  totalMs: number;
}

export interface ChatJsonOptions<T> {
  system: string;
  user: string;
  schema: z.ZodType<T>;
  timeoutMs: number;
  /** Aborts early, e.g. when a caller's overall budget runs out. */
  signal?: AbortSignal;
  /** Called once per reply, including a retry. */
  onResponse?: (stats: ChatStats) => void;
}

/**
 * Ask a local Ollama model for JSON matching `schema`. The schema goes both in
 * Ollama's `format` constraint and in the prompt, as Ollama recommends; one
 * retry feeds the validation error back before giving up.
 */
export async function ollamaChatJson<T>(env: OllamaEnv, opts: ChatJsonOptions<T>): Promise<T> {
  const format = z.toJSONSchema(opts.schema, { unrepresentable: 'any' });
  const messages: ChatMessage[] = [
    { role: 'system', content: `${opts.system}\n\nReply with JSON only, matching this JSON schema:\n${JSON.stringify(format)}` },
    { role: 'user', content: opts.user },
  ];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs);
  const onAbort = () => controller.abort();
  opts.signal?.addEventListener('abort', onAbort);
  try {
    let problem = '';
    for (let attempt = 0; attempt < 2; attempt++) {
      const { content, stats } = await chat(env, messages, format, controller.signal);
      opts.onResponse?.(stats);
      const json = parseJson(content);
      const result = json === undefined ? null : opts.schema.safeParse(json);
      if (result?.success) return result.data;
      problem = result ? z.prettifyError(result.error) : 'The reply was not valid JSON.';
      messages.push(
        { role: 'assistant', content },
        { role: 'user', content: `That reply did not match the schema:\n${problem}\nReply again with the corrected JSON only.` },
      );
    }
    throw new OllamaError(`Ollama model "${env.model}" returned JSON that did not match the schema. ${problem}`, 'invalid');
  } catch (err) {
    if (err instanceof OllamaError) throw err;
    if (controller.signal.aborted) throw new OllamaError(`Ollama did not answer within ${Math.round(opts.timeoutMs / 1000)} s.`, 'timeout');
    throw err;
  } finally {
    clearTimeout(timer);
    opts.signal?.removeEventListener('abort', onAbort);
  }
}

interface OllamaChatResponse {
  message?: { content?: string; thinking?: string };
  prompt_eval_count?: number;
  eval_count?: number;
  load_duration?: number;
  total_duration?: number;
}

async function chat(env: OllamaEnv, messages: ChatMessage[], format: unknown, signal: AbortSignal): Promise<{ content: string; stats: ChatStats }> {
  let res: Response;
  try {
    res = await fetch(`${env.url}/api/chat`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model: env.model,
        messages,
        format,
        stream: false,
        ...(env.think !== undefined ? { think: env.think } : {}),
        options: { temperature: 0, num_ctx: env.numCtx ?? DEFAULT_NUM_CTX },
      }),
      signal,
    });
  } catch (err) {
    if (signal.aborted) throw err;
    throw new OllamaError(`Ollama isn't reachable at ${env.url}. Is it running, and is "${env.model}" pulled? (${errorText(err)})`, 'unreachable');
  }
  if (res.status === 404) {
    throw new OllamaError(`Ollama at ${env.url} doesn't have the model "${env.model}". Run: ollama pull ${env.model}`, 'unreachable');
  }
  if (!res.ok) {
    throw new OllamaError(`Ollama returned HTTP ${res.status}: ${(await res.text().catch(() => '')).slice(0, 200)}`, 'http');
  }
  const body = (await res.json().catch(() => ({}))) as OllamaChatResponse;
  return {
    content: body.message?.content ?? '',
    stats: {
      promptTokens: body.prompt_eval_count ?? 0,
      outputTokens: body.eval_count ?? 0,
      thinkingChars: body.message?.thinking?.length ?? 0,
      loadMs: Math.round((body.load_duration ?? 0) / 1e6),
      totalMs: Math.round((body.total_duration ?? 0) / 1e6),
    },
  };
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
