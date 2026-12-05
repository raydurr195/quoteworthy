import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { PARSE_FIXTURES, ParseOutputSchema, ParseRequestSchema, PriceExtractSchema, PRICE_FIXTURES, matchParseFixture } from '../src';

describe('schemas', () => {
  it('accepts every parse fixture', () => {
    for (const f of PARSE_FIXTURES) {
      const r = ParseOutputSchema.safeParse(f.output);
      if (!r.success) throw new Error(`${f.id}: ${r.error.message}`);
    }
  });

  it('accepts every price fixture', () => {
    for (const [k, v] of Object.entries(PRICE_FIXTURES)) {
      const r = PriceExtractSchema.safeParse(v);
      if (!r.success) throw new Error(`${k}: ${r.error.message}`);
    }
  });

  it('rejects a malformed output', () => {
    const bad = { ...PARSE_FIXTURES[0].output, materials: [{ id: 'x', name: 'y' }] };
    expect(ParseOutputSchema.safeParse(bad).success).toBe(false);
  });

  it('produces a structured-output-safe JSON schema (no optional fields)', () => {
    const fmt = zodOutputFormat(ParseOutputSchema) as unknown as { schema: Record<string, unknown> };
    const json = JSON.stringify(fmt.schema);
    const walk = (node: unknown): void => {
      if (!node || typeof node !== 'object') return;
      const n = node as Record<string, unknown>;
      if (n.type === 'object' && n.properties) {
        const props = Object.keys(n.properties as object);
        const req = (n.required as string[] | undefined) ?? [];
        for (const p of props) expect(req).toContain(p);
        expect(n.additionalProperties).toBe(false);
      }
      for (const v of Object.values(n)) {
        if (Array.isArray(v)) v.forEach(walk);
        else walk(v);
      }
    };
    walk(fmt.schema);
    expect(json).not.toContain('"minimum"');
  });

  it('matches fixtures by keyword and defaults to generic', () => {
    expect(matchParseFixture('Replacing a bathroom VANITY, six hours').id).toBe('vanity');
    expect(matchParseFixture('bathroom vanity swap, not sure how long').id).toBe('vanity_vague');
    expect(matchParseFixture('bathroom vanity swap, not sure how long a standard 600 to 800mm vanity').id).toBe('vanity_vague_answered');
    expect(matchParseFixture('umm hello').id).toBe('unusable');
    expect(matchParseFixture('fix the thing').id).toBe('generic');
  });

  it('applies request defaults', () => {
    const r = ParseRequestSchema.parse({ transcript: [], profile: { trade: 'plumber', region: 'US', currency: 'USD', units: 'imperial', hourlyRate: 4500 } });
    expect(r.preferences).toEqual([]);
    expect(r.previous).toBeNull();
  });
});
