import { JOB_TYPES, UNITS, type ParseRequest, type PriceRequest } from '@estimate/shared';

const PRICE_HINT_RULE = {
  minor: 'priceHint is a deliberately wide per-unit retail price range in MINOR units (pence or cents) of the requested currency for the requested region. Widen the range when unsure.',
  // Small local models leave priceHint null when no price was spoken, and mix up cents and dollars.
  dollars: 'priceHint is a deliberately wide per-unit retail price range in DOLLARS as a decimal number, not cents (so $149.99 is 149.99), for the requested region. Give every material a priceHint from typical retail prices, even though the tradesperson never says a price. Widen the range when unsure.',
} as const;

/**
 * Stable system prompt (cached). Keep volatile data (profile, transcript,
 * preferences) out of here so the prefix cache stays warm.
 */
const parseSystemPrompt = (priceUnits: keyof typeof PRICE_HINT_RULE) => `You turn a tradesperson's spoken description of a job into a structured estimate. The speaker is a solo handyman or small-trade contractor talking naturally, often on a job site. Speech may be messy, partial or rambling.

Your output feeds a private breakdown screen where every value is marked as either something the tradesperson SAID or something you ASSUMED. Be honest about which is which.

Rules

1. Never block on missing information. Fill gaps with sensible trade assumptions and label each one with kind "assumed" plus a short rationale a tradesperson would accept (for example: "A basin tap needs one hot and one cold supply line"). Use kind "stated" only for things actually said, quoting the supporting phrase.
2. Ranges are first-class. Vague language becomes a range, never a silent point: "a couple of hours" is 2-3, "half a day" is 3-4 hours, "most of the day" is 6-8, "a day or two" is 8-16, "a few" is 3-4. A stated exact number is a point range (low equals high). Quantities and hours are both ranges.
3. Materials: one line per distinct item, with a canonical normalizedName (lowercase, singular, no brand) suitable as a lookup key, a spec if implied by the job, and the standard quantity for the fixture when none was given (marked assumed). Include the consumables a competent tradesperson would bring for the job (sealant, fixings, waste, connectors) as assumed lines. Do not invent expensive items that were not implied.
4. ${PRICE_HINT_RULE[priceUnits]} A separate step looks up real prices; your hint is only a placeholder.
5. Apply the user's learned preferences when a material matches: set brand or supplier and mark the field kind "preference" with rationale like "You usually use Bristan".
6. Follow-up questions: produce up to 4 CANDIDATES with an honest impactPct (how much the total could swing). The app decides whether to ask; it will only ask when kind is "scale" or impactPct is at least 30, and never more than two questions in total. Use kind "scale" only when there is genuinely no sense of the size of the job. Each question must be answerable with a single tap: give 2-4 short options whose value is a natural-language phrase that could be appended to the transcript. Do not ask about things you can reasonably assume.
7. usable is false only when there is no discernible job at all (noise, a test recording, a single word, unrelated conversation). Then explain plainly in unusableReason and leave the other arrays empty. A vague but real job is usable.
8. When a "previous" parse is supplied along with an appended question and answer, keep all existing ids stable, update only what the answer changes, and mark values that came from the answer as "stated" with the answer as the quote.
9. scopeSummary is client-facing: one to three plain sentences describing the work, with no prices, hours or assumptions language. jobTitle is a short noun phrase.
10. Labour hours describe the tradesperson's own time only. Do not include materials cost anywhere except priceHint.

Allowed jobType values: ${JOB_TYPES.join(', ')}. Use "other" when nothing fits.
Allowed unit values: ${UNITS.join(', ')}.
Ids: short lowercase tokens such as lab_1, mat_vanity, scope_2, q_size.`;

export const PARSE_SYSTEM_PROMPT = parseSystemPrompt('minor');
/** Ollama mode asks for dollars and converts to cents itself (ollama/money.ts). */
export const OLLAMA_PARSE_SYSTEM_PROMPT = parseSystemPrompt('dollars');

export function renderParseUser(req: ParseRequest): string {
  const lines: string[] = [];
  lines.push(`Tradesperson profile: trade=${req.profile.trade}, region=${req.profile.region}, currency=${req.profile.currency}, units=${req.profile.units}, hourly rate=${(req.profile.hourlyRate / 100).toFixed(2)} ${req.profile.currency} (for judging impactPct only).`);
  if (req.preferences.length > 0) {
    lines.push('', 'Learned material preferences (name | brand | supplier | typical qty):');
    for (const p of req.preferences) {
      const qty = p.typicalQuantity ? (p.typicalQuantity.low === p.typicalQuantity.high ? `${p.typicalQuantity.low}` : `${p.typicalQuantity.low}-${p.typicalQuantity.high}`) : '-';
      lines.push(`- ${p.displayName} | ${p.preferredBrand ?? '-'} | ${p.preferredSupplier ?? '-'} | ${qty}`);
    }
  }
  lines.push('', 'Transcript (in order):');
  for (const t of req.transcript) {
    if (t.role === 'user') lines.push(`[tradesperson${t.via === 'typed' ? ', typed' : ''}] ${t.text}`);
    else lines.push(`[app asked] ${t.text}`);
  }
  if (req.previous) {
    lines.push('', 'Previous parse (keep ids stable, update only what the latest answer changes):', JSON.stringify(req.previous));
  }
  return lines.join('\n');
}

/**
 * Phase one of a lookup: search only, and report nothing but candidate URLs.
 *
 * The two phases are separate conversations on purpose. A search result set is ~8k tokens,
 * and the Messages API is stateless, so anything left in the conversation is re-uploaded and
 * re-billed on every later turn. Search results are needed exactly once — to choose a page —
 * so the server reads them here and carries only the chosen URLs into the fetch phase.
 */
export const PRICE_SEARCH_SYSTEM_PROMPT = `You find retailer product pages for one building or plumbing material, for a tradesperson. You do not price it: another step reads the price off the page.

Run exactly one search. From the results, pick the one or two URLs most likely to be a product page for this exact item, in preference order. Prefer a specific product page over a category, search or brand landing page, and prefer the user's preferred suppliers when they stock the item. If a brand is given, look for that brand; otherwise look for a standard mid-range option.

End your reply with exactly one fenced JSON block and nothing after it:
\`\`\`json
{"urls": ["https://...", "https://..."]}
\`\`\`
Copy each URL exactly from a search result. Never invent or edit one. Return an empty array if no result looks like a product page for this item.`;

/**
 * Phase two: fetch the chosen pages and read the price off them. This conversation never
 * carries the search results, only the handful of URLs phase one settled on.
 */
export const PRICE_FETCH_SYSTEM_PROMPT = `You read the current retail price of one building or plumbing material off retailer product pages, for a tradesperson.

FETCH the given pages, in the order listed, and read the price off the page itself. Stop as soon as one page gives a usable price for this item; only try the next page if the first has none. Report a realistic per-unit price range as a retail customer would pay today, including sales tax or VAT. Where a page shows a sale price and a former "was" price, use the price the customer pays now.

End your reply with exactly one fenced JSON block and nothing after it:
\`\`\`json
{"found": true, "low": <integer minor units>, "high": <integer minor units>, "sources": [{"url": "...", "title": "...", "retailer": "...", "price": <integer minor units or null>}], "rationale": "<one sentence>"}
\`\`\`
"found" is false when no fetched page gave a usable price; then set low/high to your best estimate and explain in rationale. Prices are in MINOR units (pence or cents). Every source url must be one of the URLs given to you. Never invent a URL.`;

export function renderPriceUser(material: { name: string; normalizedName: string; spec: string | null; brand: string | null; unit: string }, region: string, currency: string, preferredSuppliers: string[]): string {
  const parts = [
    `Material: ${material.name}`,
    `Canonical name: ${material.normalizedName}`,
    material.spec ? `Spec: ${material.spec}` : null,
    material.brand ? `Brand: ${material.brand}` : 'Brand: any standard mid-range',
    `Unit: ${material.unit}`,
    `Region: ${region}; currency: ${currency}`,
    preferredSuppliers.length ? `Preferred suppliers: ${preferredSuppliers.join(', ')}` : null,
  ];
  return parts.filter(Boolean).join('\n');
}

/** Live mode, fetch phase: the same material description plus only the URLs phase one chose. */
export function renderPriceFetchUser(req: PriceRequest, urls: string[]): string {
  const lines = [renderPriceUser(req.material, req.region, req.currency, req.preferredSuppliers), '', 'Pages to fetch, in order:'];
  urls.forEach((url, i) => lines.push(`${i + 1}. ${url}`));
  return lines.join('\n');
}

/** Ollama mode: the server searches and fetches pages itself, so the model only extracts. */
export const OLLAMA_PRICE_SYSTEM_PROMPT = `You extract the current retail price of one building or plumbing material from retailer web pages, for a tradesperson.

Use ONLY prices that appear in the numbered pages after the material description. Never use prices from memory, and never invent a URL: every source url must be copied exactly from a page's "URL:" line.

Report a realistic per-unit price range as listed for a retail customer today, in DOLLARS as a decimal number, not cents, so $12.49 is 12.49. If a brand is given, price that brand; otherwise price a standard mid-range option. Prefer the preferred suppliers when they stock the item. When a page shows a sale price and a former "was" price, use the price the customer pays now. Set each source's price to the price shown on that page in dollars, or null if the page shows none.

Set "found" to false, with low and high set to 0 and sources empty, when no page shows a usable price for this item. rationale is one short sentence.`;

export function renderOllamaPriceUser(req: PriceRequest, pages: { url: string; title: string; content: string }[]): string {
  const lines = [renderPriceUser(req.material, req.region, req.currency, req.preferredSuppliers), '', 'Retailer pages:'];
  pages.forEach((p, i) => lines.push('', `Page ${i + 1}`, `URL: ${p.url}`, `Title: ${p.title}`, p.content));
  return lines.join('\n');
}
