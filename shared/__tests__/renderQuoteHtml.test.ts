import { buildQuoteModel, priced, renderQuoteHtml, type Estimate } from '../src';
import { NOW, profile, vanityEstimate } from './helpers';

describe('renderQuoteHtml', () => {
  const e: Estimate = {
    ...vanityEstimate(),
    materials: vanityEstimate().materials.map((m) => ({
      ...m,
      pricingStatus: 'resolved',
      unitPrice: priced({ low: 2000, high: 3000 }, { kind: 'lookup', fetchedAt: NOW, sources: [{ url: 'https://www.screwfix.com/x', title: 'x', retailer: 'Screwfix', price: 2500 }] }),
    })),
  };
  const full = renderQuoteHtml(e, profile, new Date(NOW));
  // CSS legitimately uses the word "margin"; the contract is about visible content.
  const html = full.replace(/<style>[\s\S]*?<\/style>/, '');

  it('contains the client-facing content', () => {
    expect(html).toContain('Dave Plumbing');
    expect(html).toContain('Remove the existing bathroom vanity');
    expect(html).toContain('Basin mixer tap');
    expect(html).toContain('Labour');
    expect(html).toContain('Estimated total');
    expect(html).toContain('$');
    // An estimate saved before quoteDetail existed still gets the itemized table.
    expect(html).toContain('<table');
  });

  it('strips every piece of internal maths', () => {
    expect(html).not.toMatch(/\/h\b|\/hour|per hour/i);
    expect(html).not.toMatch(/margin/i);
    expect(html).not.toMatch(/assum/i);
    expect(html).not.toContain('≈');
    expect(html).not.toMatch(/confidence/i);
    expect(html).not.toContain('screwfix.com');
    expect(html).not.toContain('$45');
    expect(html).not.toMatch(/rationale|provenance|stated/i);
  });

  it('folds margin into line prices so the total matches the quote total', () => {
    const q = buildQuoteModel(e, profile, new Date(NOW));
    const labour = q.lines[0];
    expect(labour.amount).toBe(Math.round(6 * profile.hourlyRate * 1.15));
    const sum = q.lines.reduce((a, l) => a + l.amount, 0);
    expect(Math.abs(q.total - sum)).toBeLessThanOrEqual(e.pricing.roundTotalTo / 2);
  });

  it('uses the quote number as the reference and shows the client contact', () => {
    const withClient: Estimate = { ...e, client: { name: 'Pat Lee', address: '12 Oak St', contact: 'pat@example.com' } };
    const shared = renderQuoteHtml(withClient, profile, new Date(NOW), 14);
    expect(shared).toContain('Q-0014');
    expect(shared).not.toContain('EST-');
    expect(shared).toContain('Pat Lee');
    expect(shared).toContain('pat@example.com');
    expect(html).toContain('EST-');
  });

  it('prints only the job and the total when the quote is summary-only', () => {
    const summary: Estimate = { ...e, pricing: { ...e.pricing, quoteDetail: 'summary' } };
    const out = renderQuoteHtml(summary, profile, new Date(NOW)).replace(/<style>[\s\S]*?<\/style>/, '');
    expect(out).not.toContain('<table');
    expect(out).not.toContain('Basin mixer tap');
    expect(out).not.toContain('Labour');
    // What the customer is actually buying still has to be on the page.
    expect(out).toContain('Replace bathroom vanity');
    expect(out).toContain('Remove the existing bathroom vanity');
    expect(out).toContain('Estimated total');
  });

  it('charges the same total either way, so the choice is presentation only', () => {
    const itemized = buildQuoteModel(e, profile, new Date(NOW));
    const summary = buildQuoteModel({ ...e, pricing: { ...e.pricing, quoteDetail: 'summary' } }, profile, new Date(NOW));
    expect(summary.total).toBe(itemized.total);
  });

  it('escapes user content', () => {
    const nasty = { ...e, jobTitle: '<script>alert(1)</script>' };
    expect(renderQuoteHtml(nasty, profile)).not.toContain('<script>');
  });
});
