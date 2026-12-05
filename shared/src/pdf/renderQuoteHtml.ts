import type { Estimate, QuoteDetail } from '../domain/estimate';
import { formatQuoteNumber } from '../domain/job';
import type { UserProfile } from '../domain/profile';
import { collapse, mul, point, type Range } from '../domain/range';
import { formatMoney } from '../format/money';
import { effectiveUnitPrice } from '../estimate/totals';
import { UNIT_LABEL } from '../data/units';

export interface QuoteLine {
  description: string;
  quantity: string;
  amount: number;
}

export interface QuoteModel {
  reference: string;
  date: string;
  title: string;
  scope: string;
  lines: QuoteLine[];
  total: number;
  isFrom: boolean;
  currencyLabel: string;
  business: UserProfile['business'];
  client: Estimate['client'];
}

/** Itemized unless the estimate says otherwise, including estimates saved before the setting existed. */
export const quoteDetail = (e: Estimate): QuoteDetail => e.pricing.quoteDetail ?? 'itemized';

const esc = (s: string): string =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const single = (r: Range, e: Estimate, override: Estimate['materials'][number]['collapse'] = null): number =>
  collapse(r, override ?? e.pricing.defaultCollapse);

/**
 * Build the client-facing quote model. Internal maths (rate, margin, confidence,
 * assumptions) never appear here: margin is folded proportionally into line prices.
 * A shared quote carries its quote number as the reference; a draft falls back to the estimate id.
 *
 * `lines` is built even for a summary quote, because the total is their sum: the customer
 * sees fewer rows, never a different number.
 */
export function buildQuoteModel(e: Estimate, profile: UserProfile, now: Date = new Date(), quoteNumber: number | null = null): QuoteModel {
  const marginFactor = 1 + e.pricing.marginPct.value / 100;
  const rate = e.pricing.hourlyRate.value;

  const labourAmount = e.labour.reduce((acc, l) => acc + single(l.hours.value, e) * rate, 0) * marginFactor;
  const lines: QuoteLine[] = [];
  if (e.labour.length > 0) {
    const desc = e.labour.length === 1 ? `Labour: ${e.labour[0].description}` : 'Labour';
    lines.push({ description: desc, quantity: '', amount: Math.round(labourAmount) });
  }
  for (const m of e.materials) {
    const unit = effectiveUnitPrice(m) ?? point(0);
    const cost = mul(m.quantity.value, unit);
    const amount = Math.round(single(cost, e, m.collapse) * marginFactor);
    const qty = single(m.quantity.value, e, m.collapse);
    const qtyText = `${Number.isInteger(qty) ? qty : qty.toFixed(1)}${UNIT_LABEL[m.unit] ? ' ' + UNIT_LABEL[m.unit] : ''}`;
    const name = [m.brand.value, m.name].filter(Boolean).join(' ');
    lines.push({ description: m.spec ? `${name} (${m.spec})` : name, quantity: qtyText, amount });
  }
  const rawTotal = lines.reduce((a, l) => a + l.amount, 0);
  const step = e.pricing.roundTotalTo;
  const total = step > 0 ? Math.round(rawTotal / step) * step : rawTotal;
  const isFrom = e.pricing.collapseMode === 'ranged' && e.pricing.defaultCollapse === 'low';

  return {
    reference: quoteNumber !== null ? formatQuoteNumber(quoteNumber) : `EST-${e.id.slice(-6).toUpperCase()}`,
    date: now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
    title: e.jobTitle,
    scope: e.scopeSummary,
    lines,
    total,
    isFrom,
    currencyLabel: e.pricing.currency,
    business: profile.business,
    client: e.client,
  };
}

export function renderQuoteHtml(e: Estimate, profile: UserProfile, now: Date = new Date(), quoteNumber: number | null = null): string {
  const q = buildQuoteModel(e, profile, now, quoteNumber);
  const cur = e.pricing.currency;
  const money = (n: number) => formatMoney(n, cur, { minor: true });
  const row = (l: QuoteLine) =>
    `<tr><td class="desc">${esc(l.description)}</td><td class="qty">${esc(l.quantity)}</td><td class="amt">${money(l.amount)}</td></tr>`;
  const table =
    quoteDetail(e) === 'summary'
      ? ''
      : `<table><thead><tr><th>Item</th><th class="qty">Qty</th><th class="amt">Amount</th></tr></thead><tbody>${q.lines.map(row).join('')}</tbody></table>`;
  const contact = [q.business.phone, q.business.email].filter(Boolean).map(esc).join(' · ');
  const address = q.business.address ? esc(q.business.address).replace(/\n/g, '<br/>') : '';
  const client = q.client
    ? `<div class="client"><div class="label">Prepared for</div><div>${esc(q.client.name)}</div>${q.client.address ? `<div class="muted">${esc(q.client.address).replace(/\n/g, '<br/>')}</div>` : ''}${q.client.contact ? `<div class="muted">${esc(q.client.contact)}</div>` : ''}</div>`
    : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width, initial-scale=1"/><title>${esc(q.title)}</title>
<style>
  body{font-family:-apple-system,"Helvetica Neue",Helvetica,Arial,sans-serif;color:#1B1F24;margin:0;padding:40px;background:#fff;font-size:14px;line-height:1.5}
  .head{display:flex;justify-content:space-between;align-items:flex-start;gap:24px;margin-bottom:32px}
  .biz h1{font-size:22px;margin:0 0 4px;font-weight:600}
  .muted{color:#6B7280}
  .meta{text-align:right;font-size:13px;color:#6B7280}
  .meta b{color:#1B1F24;display:block;font-size:15px}
  h2{font-size:18px;font-weight:600;margin:0 0 8px}
  .scope{margin:0 0 28px;max-width:640px}
  table{width:100%;border-collapse:collapse;margin-bottom:16px}
  th{text-align:left;font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#6B7280;padding:8px 0;border-bottom:1px solid #E6E2DA}
  td{padding:10px 0;border-bottom:1px solid #F0EDE6;vertical-align:top}
  td.qty,th.qty{text-align:right;width:90px;white-space:nowrap;color:#6B7280}
  td.amt,th.amt{text-align:right;width:120px;white-space:nowrap;font-variant-numeric:tabular-nums}
  .total{display:flex;justify-content:flex-end;align-items:baseline;gap:24px;padding:12px 0;border-top:2px solid #1B1F24;margin-top:4px}
  .total .label{font-size:14px;color:#6B7280}
  .total .value{font-size:24px;font-weight:600;font-variant-numeric:tabular-nums}
  .client{margin-bottom:24px}
  .label{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:#6B7280}
  .foot{margin-top:40px;font-size:12px;color:#6B7280;max-width:640px}
</style></head><body>
<div class="head">
  <div class="biz"><h1>${esc(q.business.name || 'Estimate')}</h1>${address ? `<div class="muted">${address}</div>` : ''}${contact ? `<div class="muted">${contact}</div>` : ''}</div>
  <div class="meta"><b>Estimate</b>${esc(q.reference)}<br/>${esc(q.date)}</div>
</div>
${client}
<h2>${esc(q.title)}</h2>
<p class="scope">${esc(q.scope)}</p>
${table}
<div class="total"><span class="label">${q.isFrom ? 'Estimated from' : 'Estimated total'}</span><span class="value">${money(q.total)}</span></div>
<div class="foot">${esc(q.business.footerNote || 'Prices include materials and labour as described. Any additional work will be agreed before it is carried out.')}</div>
</body></html>`;
}
