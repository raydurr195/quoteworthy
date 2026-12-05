import type { PriceExtract } from '@estimate/shared';

/**
 * Keep only sources whose URL web search actually returned. With none left, or
 * no usable price, the result is an estimate and can never count as a lookup.
 */
export function verifySources(data: PriceExtract, returned: Set<string>): PriceExtract {
  const urls = [...returned];
  const verified = data.sources.filter((s) => returned.has(s.url) || urls.some((u) => s.url.startsWith(u)));
  if (!data.found || verified.length === 0 || data.high <= 0) {
    return { ...data, found: false, sources: [], rationale: data.rationale || 'No verifiable retailer price found.' };
  }
  return { ...data, sources: verified };
}
