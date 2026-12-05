import type { ParseOutput, PriceExtract } from '@estimate/shared';

/**
 * Small local models asked for cents often answer in dollars, so a $300 vanity
 * becomes $3. Ollama prompts ask for dollars instead and these convert at the
 * edge; everything past the Ollama provider stays in minor units.
 */
const toCents = (dollars: number) => Math.round(dollars * 100);
const toDollars = (cents: number) => cents / 100;

const mapPriceHints = (o: ParseOutput, f: (n: number) => number): ParseOutput => ({
  ...o,
  materials: o.materials.map((m) => (m.priceHint ? { ...m, priceHint: { low: f(m.priceHint.low), high: f(m.priceHint.high) } } : m)),
});

export const parseFromDollars = (o: ParseOutput): ParseOutput => mapPriceHints(o, toCents);
export const parseToDollars = (o: ParseOutput): ParseOutput => mapPriceHints(o, toDollars);

export const priceFromDollars = (p: PriceExtract): PriceExtract => ({
  ...p,
  low: toCents(p.low),
  high: toCents(p.high),
  sources: p.sources.map((s) => ({ ...s, price: s.price === null ? null : toCents(s.price) })),
});
