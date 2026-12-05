import { z } from 'zod';
import { JOB_TYPES } from '../data/jobTypes';
import { UNITS } from '../data/units';

/**
 * Structured-output-safe Zod schemas: every field is required (use .nullable(),
 * never .optional()), no numeric/string constraints, no recursion.
 */
export const RangeSchema = z.object({ low: z.number(), high: z.number() });

export const ParseProvenanceSchema = z.object({
  kind: z.enum(['stated', 'assumed', 'preference']),
  /** Short phrase from the transcript that supports a stated value. */
  quote: z.string().nullable(),
  /** Why the app decided this on the user's behalf (assumed / preference). */
  rationale: z.string().nullable(),
});

export const ParseScopeItemSchema = z.object({
  id: z.string(),
  description: z.string(),
  provenance: ParseProvenanceSchema,
});

export const ParseLabourSchema = z.object({
  id: z.string(),
  description: z.string(),
  hours: RangeSchema,
  provenance: ParseProvenanceSchema,
});

export const ParseMaterialSchema = z.object({
  id: z.string(),
  name: z.string(),
  normalizedName: z.string(),
  spec: z.string().nullable(),
  brand: z.string().nullable(),
  brandProvenance: ParseProvenanceSchema,
  supplier: z.string().nullable(),
  quantity: RangeSchema,
  quantityProvenance: ParseProvenanceSchema,
  unit: z.enum(UNITS),
  /** Rough per-unit retail price range in MINOR units of the requested currency. */
  priceHint: RangeSchema.nullable(),
  priceHintRationale: z.string().nullable(),
});

export const ParseFollowUpSchema = z.object({
  id: z.string(),
  question: z.string(),
  why: z.string(),
  kind: z.enum(['scale', 'ambiguity']),
  impactPct: z.number(),
  affects: z.array(z.string()),
  options: z.array(z.object({ label: z.string(), value: z.string() })),
});

export const ParseOutputSchema = z.object({
  usable: z.boolean(),
  unusableReason: z.string().nullable(),
  jobTitle: z.string(),
  jobType: z.enum(JOB_TYPES),
  scopeSummary: z.string(),
  scope: z.array(ParseScopeItemSchema),
  labour: z.array(ParseLabourSchema),
  materials: z.array(ParseMaterialSchema),
  followUps: z.array(ParseFollowUpSchema),
});

export type ParseOutput = z.infer<typeof ParseOutputSchema>;
export type ParseProvenance = z.infer<typeof ParseProvenanceSchema>;
export type ParseMaterial = z.infer<typeof ParseMaterialSchema>;
export type ParseFollowUp = z.infer<typeof ParseFollowUpSchema>;

/** Request body for POST /api/parse. */
export const ParseRequestSchema = z.object({
  transcript: z.array(
    z.union([
      z.object({ role: z.literal('user'), text: z.string(), at: z.string(), via: z.enum(['voice', 'typed']) }),
      z.object({ role: z.literal('app'), text: z.string(), at: z.string(), questionId: z.string() }),
    ]),
  ),
  profile: z.object({
    trade: z.string(),
    region: z.string(),
    currency: z.string(),
    units: z.enum(['metric', 'imperial']),
    hourlyRate: z.number(),
  }),
  preferences: z
    .array(
      z.object({
        key: z.string(),
        displayName: z.string(),
        preferredBrand: z.string().nullable(),
        preferredSupplier: z.string().nullable(),
        typicalQuantity: RangeSchema.nullable(),
      }),
    )
    .default([]),
  previous: ParseOutputSchema.nullable().default(null),
});
export type ParseRequest = z.infer<typeof ParseRequestSchema>;

/** Which backend served a response: Anthropic, fixtures, or a local Ollama model. */
export const LLM_MODES = ['live', 'mock', 'ollama'] as const;
export type LlmMode = (typeof LLM_MODES)[number];

export const ParseResponseSchema = z.object({
  result: ParseOutputSchema,
  mode: z.enum(LLM_MODES),
});
export type ParseResponse = z.infer<typeof ParseResponseSchema>;
