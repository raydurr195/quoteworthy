import { z } from 'zod';
import { LLM_MODES, RangeSchema } from './parse';
import { UNITS } from '../data/units';

export const PriceRequestSchema = z.object({
  material: z.object({
    name: z.string(),
    normalizedName: z.string(),
    spec: z.string().nullable(),
    brand: z.string().nullable(),
    unit: z.enum(UNITS),
  }),
  region: z.string(),
  currency: z.string(),
  preferredSuppliers: z.array(z.string()).default([]),
});
export type PriceRequest = z.infer<typeof PriceRequestSchema>;

export const PriceSourceRefSchema = z.object({
  url: z.string(),
  title: z.string(),
  retailer: z.string().nullable(),
  price: z.number().nullable(),
});

/** What the model must emit (as trailing JSON) after searching. Minor units. */
export const PriceExtractSchema = z.object({
  found: z.boolean(),
  low: z.number(),
  high: z.number(),
  sources: z.array(PriceSourceRefSchema),
  rationale: z.string(),
});
export type PriceExtract = z.infer<typeof PriceExtractSchema>;

export const PriceResponseSchema = z.object({
  unitPrice: RangeSchema,
  currency: z.string(),
  source: z.enum(['lookup', 'estimated']),
  sources: z.array(PriceSourceRefSchema),
  rationale: z.string(),
  fetchedAt: z.string(),
  mode: z.enum(LLM_MODES),
  /** True for a transient failure (timeout, API error): try again later, and don't remember it as "not found". */
  retryable: z.boolean(),
});
export type PriceResponse = z.infer<typeof PriceResponseSchema>;
