import type { ParseOutput, ParseRequest, PriceRequest } from '@estimate/shared';
import type { Env, LlmMode } from '../env';
import { getClient } from './client';
import { mockParse, mockPrice } from './mock';
import { liveParse } from './parse';
import { livePrice } from './price';
import { ollamaParse } from './ollama/parse';
import { ollamaPrice } from './ollama/price';
import type { PriceOutcome } from './types';

/** One LLM backend. Routes only see this, never which vendor is behind it. */
export interface LlmProvider {
  mode: LlmMode;
  /** Reported by /api/health; null for fixtures. */
  model: string | null;
  parse(req: ParseRequest): Promise<ParseOutput>;
  price(req: PriceRequest): Promise<PriceOutcome>;
}

export function providerFor(env: Env): LlmProvider {
  switch (env.mode) {
    case 'mock':
      return { mode: 'mock', model: null, parse: (req) => mockParse(req, env.mockDelayMs), price: (req) => mockPrice(req, env.mockDelayMs) };
    case 'live':
      return {
        mode: 'live',
        model: env.model,
        parse: (req) => liveParse(getClient(env.apiKey), env.model, req),
        price: (req) => livePrice(getClient(env.apiKey), env.model, req),
      };
    case 'ollama': {
      const ollama = env.ollama;
      if (!ollama) throw new Error('LLM_MODE=ollama requires Ollama settings; build Env with readEnv()');
      return { mode: 'ollama', model: ollama.model, parse: (req) => ollamaParse(ollama, req), price: (req) => ollamaPrice(ollama, req) };
    }
  }
}
