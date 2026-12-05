import { ParseMaterialSchema, ParseOutputSchema, RangeSchema, type ParseOutput, type ParseRequest } from '@estimate/shared';
import { z } from 'zod';
import type { OllamaEnv } from '../../env';
import { ParseFailedError } from '../parse';
import { OLLAMA_PARSE_SYSTEM_PROMPT, renderParseUser } from '../prompts';
import { ollamaChatJson, type ChatStats } from './chat';
import { OllamaError } from './errors';
import { parseFromDollars, parseToDollars } from './money';

/** Stays inside the app's 90 s parse timeout. */
export const OLLAMA_PARSE_TIMEOUT_MS = 80_000;

/**
 * Small models leave priceHint null even when told not to. Ollama enforces the
 * reply format while generating, so a required hint can't be skipped.
 */
const OllamaParseOutputSchema = ParseOutputSchema.extend({
  materials: z.array(ParseMaterialSchema.extend({ priceHint: RangeSchema })),
});

export interface OllamaParseOptions {
  timeoutMs?: number;
  onResponse?: (stats: ChatStats) => void;
}

export async function ollamaParse(env: OllamaEnv, req: ParseRequest, { timeoutMs = OLLAMA_PARSE_TIMEOUT_MS, onResponse }: OllamaParseOptions = {}): Promise<ParseOutput> {
  try {
    // A previous parse goes back to the model too, so it must be in dollars as well.
    const user = renderParseUser(req.previous ? { ...req, previous: parseToDollars(req.previous) } : req);
    return parseFromDollars(await ollamaChatJson(env, { system: OLLAMA_PARSE_SYSTEM_PROMPT, user, schema: OllamaParseOutputSchema, timeoutMs, onResponse }));
  } catch (err) {
    if (err instanceof OllamaError) throw new ParseFailedError(err.message, err.kind === 'invalid' ? 'unparseable' : 'api');
    throw err;
  }
}
