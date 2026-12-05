import { expect, test, type Page } from '@playwright/test';

const VANITY = 'replacing a bathroom vanity, maybe six hours, need the vanity unit, taps, new supply lines';
const VAGUE = 'bathroom vanity swap, not sure how long, standard stuff';

test('the export ships an installable PWA shell', async ({ page }) => {
  await page.goto('/');
  // app/public/index.html replaces Expo's template. If it stops being picked up, or someone
  // repeats a placeholder above the real one, these tags vanish and the app silently stops
  // installing — nothing else in the suite would notice.
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', '/manifest.webmanifest');
  await expect(page.locator('meta[name="apple-mobile-web-app-capable"]')).toHaveAttribute('content', 'yes');
  await expect(page.locator('meta[name="viewport"]')).toHaveAttribute('content', /viewport-fit=cover/);
  const manifest = await page.request.get('/manifest.webmanifest');
  expect(manifest.ok()).toBe(true);
  expect((await manifest.json()).display).toBe('standalone');
});

async function onboard(page: Page) {
  await page.goto('/');
  await expect(page.getByTestId('onboarding-trade')).toBeVisible();
  await page.getByTestId('trade-plumber').click();
  await page.getByTestId('region-US').click();
  await page.getByTestId('rate-input').fill('45');
  await page.getByTestId('rate-continue').click();
  await page.getByTestId('business-name').fill('Dave Plumbing');
  await page.getByTestId('business-finish').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
}

async function describeJob(page: Page, text: string) {
  await page.getByTestId('type-it-instead').click();
  await page.getByTestId('job-input').fill(text);
  await page.getByTestId('estimate-submit').click();
}

test('typed job becomes a priced, editable breakdown and a clean customer quote', async ({ page }) => {
  await onboard(page);
  await describeJob(page, VANITY);

  await expect(page.getByTestId('breakdown-screen')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('job-title')).toHaveText('Replace bathroom vanity');

  // Labour: stated 6 hours, no assumed badge.
  await expect(page.getByTestId('labour-hours-lab_1')).toHaveText('6 h');
  await expect(page.getByTestId('labour-row-lab_1').getByTestId('provenance-badge-assumed')).toHaveCount(0);

  // Supply lines: quantity assumed and visibly marked.
  const supply = page.getByTestId('material-row-mat_supply');
  await expect(supply.getByTestId('provenance-badge-assumed')).toBeVisible();
  await expect(page.getByTestId('material-qty-mat_supply')).toContainText('2');

  // Prices assemble: lookups resolve to non-low confidence; unknown items stay low.
  await expect(page.getByTestId('material-row-mat_tap').getByTestId('confidence-high')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('material-row-mat_sealant').getByTestId('confidence-low')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('material-amount-mat_sealant')).toContainText('≈');

  // Total is a range with the right currency, then collapses to one number.
  const total = page.getByTestId('total-display');
  await expect(total).toContainText('$');
  await expect(total).toContainText('–');
  await page.getByTestId('collapse-toggle').click();
  await expect(total).not.toContainText('–');
  await expect(total).toContainText('$');
  await page.getByTestId('collapse-toggle').click();

  // Assumptions strip lists what the app decided.
  await expect(page.getByTestId('assumptions-strip')).toContainText('I assumed');

  // Edit the assumed quantity: badge flips to edited.
  await supply.click();
  await expect(page.getByTestId('edit-material')).toBeVisible();
  await page.getByTestId('qty-low-inc').click();
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('material-qty-mat_supply')).toContainText('3');
  await expect(page.getByTestId('material-row-mat_supply').getByTestId('provenance-badge-corrected')).toBeVisible();

  // Correct a price and check it is remembered.
  await page.getByTestId('material-row-mat_tap').click();
  await page.getByTestId('material-price').fill('59.99');
  await page.getByTestId('edit-save').click();
  await expect(page.getByTestId('material-amount-mat_tap')).toContainText('$59.99');

  // Customer quote: no internal maths.
  await page.getByTestId('create-quote').click();
  await expect(page.getByTestId('preview-screen')).toBeVisible();
  const frame = page.frameLocator('[data-testid="quote-html"]');
  await expect(frame.locator('body')).toContainText('Remove the existing bathroom vanity');
  await expect(frame.locator('body')).toContainText('Dave Plumbing');
  const quoteText = await frame.locator('body').innerText();
  expect(quoteText).not.toMatch(/\/h\b|per hour|margin|assum|confidence|≈/i);
  expect(quoteText).not.toContain('$45');
  expect(quoteText).toMatch(/estimated total/i);

  // "Total only" drops the breakdown without moving the number, and the quote has a way back
  // that does not depend on the header.
  const totalLine = quoteText.match(/Estimated total\D*(\$[\d,]+\.\d\d)/i)?.[1];
  await page.getByTestId('detail-summary').click();
  const summaryText = await frame.locator('body').innerText();
  expect(summaryText).not.toContain('Basin mixer tap');
  expect(summaryText).toMatch(/estimated total/i);
  expect(summaryText).toContain(totalLine!);
  await page.getByTestId('detail-itemized').click();
  await expect(frame.locator('body')).toContainText('Basin mixer tap');
  await page.getByTestId('back-to-breakdown').click();
  await expect(page.getByTestId('breakdown-screen')).toBeVisible();

  // Learning: the corrected tap price is listed under settings.
  await page.goto('/settings/materials');
  await expect(page.getByTestId('materials-screen')).toContainText('Basin mixer tap');
  await expect(page.getByTestId('materials-screen')).toContainText('$59.99');
});

test('a vague job asks exactly one question, then builds the breakdown', async ({ page }) => {
  await onboard(page);
  await describeJob(page, VAGUE);
  await expect(page.getByTestId('question-screen')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('question-text')).toContainText('how big is the vanity');
  await page.getByTestId('option-1').click(); // standard 600–800mm
  await expect(page.getByTestId('breakdown-screen')).toBeVisible({ timeout: 15_000 });
  // The answer firmed up the hours and is attributed to the answer.
  await expect(page.getByTestId('labour-hours-lab_1')).toHaveText('4–6 h');
  await expect(page.getByTestId('labour-row-lab_1').getByTestId('provenance-badge-answered')).toBeVisible();
});

test('an unusable recording is called out plainly with a way to retry', async ({ page }) => {
  await onboard(page);
  await describeJob(page, 'umm hello hello testing');
  await expect(page.getByTestId('unusable-screen')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('unusable-reason')).toContainText("couldn't hear a job");
  await page.getByTestId('record-again').click();
  await expect(page.getByTestId('home-screen')).toBeVisible();
});

test('a remembered price is used with high confidence on the next estimate', async ({ page }) => {
  await onboard(page);
  await describeJob(page, VANITY);
  await expect(page.getByTestId('breakdown-screen')).toBeVisible({ timeout: 15_000 });
  await page.getByTestId('material-row-mat_sealant').click();
  await page.getByTestId('material-price').fill('7.50');
  await page.getByTestId('edit-save').click();
  await page.goto('/');
  await describeJob(page, VANITY);
  await expect(page.getByTestId('breakdown-screen')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('material-row-mat_sealant').getByTestId('confidence-high')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('material-row-mat_sealant')).toContainText('your price');
});

test('a shared quote becomes a numbered job that can be won and checked against actuals', async ({ page }) => {
  await onboard(page);
  await describeJob(page, VANITY);
  await expect(page.getByTestId('breakdown-screen')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByTestId('material-row-mat_tap').getByTestId('confidence-high')).toBeVisible({ timeout: 15_000 });

  // Add the client on the quote screen; it appears on the customer quote.
  await page.getByTestId('create-quote').click();
  await expect(page.getByTestId('preview-screen')).toBeVisible();
  await page.getByTestId('edit-client').click();
  await page.getByTestId('client-name').fill('Pat Lee');
  await page.getByTestId('client-contact').fill('pat@example.com');
  await page.getByTestId('client-done').click();
  const frame = page.frameLocator('[data-testid="quote-html"]');
  await expect(frame.locator('body')).toContainText('Pat Lee');

  // Sharing numbers the quote. On web it opens a print window, which we close.
  page.on('popup', (popup) => void popup.close());
  await page.getByTestId('share-pdf').click();
  await expect(page.getByTestId('share-message')).toContainText('Q-0001');
  await expect(frame.locator('body')).toContainText('Q-0001');

  // The jobs list shows it after a reload.
  await page.goto('/history');
  const jobs = page.getByTestId('history-screen');
  await expect(jobs).toContainText('Q-0001');
  await expect(jobs).toContainText('Pat Lee');
  await expect(jobs.getByTestId('status-quoted')).toBeVisible();

  // Win it and log what the job really took.
  await jobs.getByText('Replace bathroom vanity').click();
  await expect(page.getByTestId('job-screen')).toBeVisible();
  await expect(page.getByTestId('job-reference')).toContainText('Q-0001');
  await page.getByTestId('job-status-accepted').click();
  await expect(page.getByTestId('job-screen').getByTestId('status-accepted')).toBeVisible();
  await page.getByTestId('actual-hours').fill('8');
  await page.getByTestId('actual-materials').fill('180');
  await page.getByTestId('save-actuals').click();
  const comparison = page.getByTestId('actuals-comparison');
  await expect(comparison).toContainText('8 h, quoted 6 h');
  await expect(comparison).toContainText('2 h over');
  await expect(comparison).toContainText('against your $45/h rate');

  // Decision and actuals are saved, even straight after editing.
  await page.reload();
  await expect(page.getByTestId('job-screen').getByTestId('status-accepted')).toBeVisible({ timeout: 10_000 });
  await expect(page.getByTestId('actuals-comparison')).toContainText('2 h over');
});
