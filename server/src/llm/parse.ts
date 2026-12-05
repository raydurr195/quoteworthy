import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { ParseOutputSchema, type ParseOutput, type ParseRequest } from '@estimate/shared';
import { PARSE_SYSTEM_PROMPT, renderParseUser } from './prompts';

export class ParseFailedError extends Error {
  constructor(message: string, readonly reason: 'refusal' | 'unparseable' | 'api') {
    super(message);
  }
}

export async function liveParse(client: Anthropic, model: string, req: ParseRequest): Promise<ParseOutput> {
  let res;
  try {
    res = await client.messages.parse({
      model,
      max_tokens: 8000,
      system: [{ type: 'text', text: PARSE_SYSTEM_PROMPT, cache_control: { type: 'ephemeral' } }],
      messages: [{ role: 'user', content: renderParseUser(req) }],
      output_config: { format: zodOutputFormat(ParseOutputSchema), effort: 'medium' },
    });
  } catch (err) {
    if (err instanceof Anthropic.APIError) {
      throw new ParseFailedError(`Anthropic API error ${err.status}: ${err.message}`, 'api');
    }
    throw err;
  }
  if (res.stop_reason === 'refusal') {
    throw new ParseFailedError(res.stop_details?.explanation ?? 'The model declined this request.', 'refusal');
  }
  if (!res.parsed_output) {
    throw new ParseFailedError('The model returned output that did not match the estimate schema.', 'unparseable');
  }
  return res.parsed_output;
}
