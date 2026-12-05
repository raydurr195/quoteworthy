import Anthropic from '@anthropic-ai/sdk';

let client: Anthropic | null = null;

export function getClient(apiKey?: string): Anthropic {
  if (!client) client = new Anthropic(apiKey ? { apiKey } : {});
  return client;
}

/** Test seam. */
export function setClient(c: Anthropic | null): void {
  client = c;
}
