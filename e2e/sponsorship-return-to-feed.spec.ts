/**
 * NEX Live Sponsorship — return-to-feed banner + DEMO PREVIEW
 * (owner-sealed 2026-12-24).
 *
 * Owner-mandated verification scope:
 *
 *   1. After a successful DEMO booking, clicking "Return to feed" lands
 *      the sponsor on `/live` with the DEMO BOOKING CONFIRMED banner
 *      visible, product name + days rendered verbatim, honest disclosure
 *      copy present.
 *   2. Dismissing the banner removes it from the page. Re-navigating to
 *      /live without the query params does not re-surface it.
 *   3. Visiting /live with no query params shows NO banner — no false
 *      positives, no cross-session leakage.
 *   4. Visiting /live with `sponsorConfirmed=` but an invalid or missing
 *      days query is treated as a guard failure — banner MUST NOT render.
 *      This defends against forged URLs.
 *   5. The banner does NOT inject the product into other creators' feed
 *      state — the feed itself remains unchanged (no fabricated post).
 */
import { test, expect, type Page } from '@playwright/test';

const SARAH = 'demo_creator_sarah';
const HARBOUR = 'demo_adv_coffee';

async function resetDemo(page: Page): Promise<void> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await page.request.post('/api/live/sponsorship/demo/reset');
    if (r.ok()) return;
    if (attempt === 2) {
      throw new Error(`reset failed HTTP ${r.status()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function seedByVisitingDiscovery(page: Page): Promise<void> {
  const resp = await page.goto('/live/sponsorship');
  expect(resp?.status()).toBeLessThan(400);
  await expect(
    page.getByRole('heading', { name: 'Creator sponsorship' }),
  ).toBeVisible();
}

test.describe.serial('Sponsor return-to-feed — banner + DEMO PREVIEW', () => {
  // Isolate this spec's rate-limiter bucket from other sponsorship specs
  // running in the same session. The middleware keys the mint rate limit
  // by `cf-connecting-ip`; without a unique header, every spec shares
  // the `'unknown'` bucket and the LAST tests to run hit HTTP 429 on
  // reset. Mirrors the pattern in sponsorship-composer.spec.ts.
  test.use({
    extraHTTPHeaders: {
      'cf-connecting-ip': 'playwright-return-to-feed',
    },
  });

  test.beforeEach(async ({ page }) => {
    await resetDemo(page);
    await seedByVisitingDiscovery(page);
  });

  test('1. Successful DEMO booking → Return to feed surfaces banner on /live', async ({
    page,
  }) => {
    await page.goto(`/live/sponsorship/book/${SARAH}?days=42`);
    await page.getByTestId('advertiser-select').selectOption(HARBOUR);
    await page.getByTestId('agree-terms').check();
    await page.getByTestId('confirm-demo-booking').click();
    const confirmed = page.getByTestId('booking-confirmed');
    await expect(confirmed).toBeVisible({ timeout: 10_000 });

    // Primary CTA — new as of 2026-12-24
    const returnBtn = page.getByTestId('return-to-feed');
    await expect(returnBtn).toBeVisible();
    await returnBtn.click();

    // On /live, the banner must render once with product + days visible
    // and the honest DEMO disclosure line present.
    await expect(page).toHaveURL(/\/live\?sponsorConfirmed=/);
    const banner = page.getByTestId('sponsor-confirmed-banner');
    await expect(banner).toBeVisible({ timeout: 5_000 });
    await expect(banner).toHaveCount(1);
    await expect(banner).toContainText('DEMO BOOKING CONFIRMED');
    await expect(banner).toContainText('42 days');
    await expect(banner).toContainText(
      'No real publication, payment, impressions or payout.',
    );

    // DEMO PREVIEW card rendered inside the banner (no fabricated
    // metrics, just the explicit DEMO PREVIEW label).
    const preview = page.getByTestId('sponsor-demo-preview');
    await expect(preview).toBeVisible();
    await expect(preview).toContainText('DEMO PREVIEW');
    await expect(preview).toContainText(
      'not live on any feed · no campaign active',
    );
  });

  test('2. Dismissing banner removes it; refreshing /live without query params leaves it gone', async ({
    page,
  }) => {
    await page.goto(`/live/sponsorship/book/${SARAH}?days=10`);
    await page.getByTestId('advertiser-select').selectOption(HARBOUR);
    await page.getByTestId('agree-terms').check();
    await page.getByTestId('confirm-demo-booking').click();
    await expect(page.getByTestId('booking-confirmed')).toBeVisible({
      timeout: 10_000,
    });
    await page.getByTestId('return-to-feed').click();

    const banner = page.getByTestId('sponsor-confirmed-banner');
    await expect(banner).toBeVisible({ timeout: 5_000 });

    await page.getByTestId('sponsor-confirmed-dismiss').click();
    await expect(banner).toHaveCount(0);

    // Navigating back to /live without the query params shows no banner.
    await page.goto('/live');
    await expect(page.getByTestId('sponsor-confirmed-banner')).toHaveCount(0);
  });

  test('3. /live with no query params renders no banner', async ({ page }) => {
    await page.goto('/live');
    await expect(page.getByTestId('sponsor-confirmed-banner')).toHaveCount(0);
    await expect(page.getByTestId('sponsor-demo-preview')).toHaveCount(0);
  });

  test('4. /live with sponsorConfirmed + invalid days must NOT render the banner', async ({
    page,
  }) => {
    // Missing days — guard failure.
    await page.goto(`/live?sponsorConfirmed=camp_fake&product=Fake`);
    await expect(page.getByTestId('sponsor-confirmed-banner')).toHaveCount(0);

    // Non-numeric days — guard failure.
    await page.goto(
      `/live?sponsorConfirmed=camp_fake&product=Fake&days=not-a-number`,
    );
    await expect(page.getByTestId('sponsor-confirmed-banner')).toHaveCount(0);

    // Zero/negative days — guard failure.
    await page.goto(
      `/live?sponsorConfirmed=camp_fake&product=Fake&days=0`,
    );
    await expect(page.getByTestId('sponsor-confirmed-banner')).toHaveCount(0);
  });

  test('5. Booking creates NO fabricated feed post — other creators feeds untouched', async ({
    page,
  }) => {
    // Snapshot the /api/live/feed response before booking.
    const beforeRes = await page.request.get('/api/live/feed?tab=for_you&limit=10');
    expect(beforeRes.ok()).toBeTruthy();
    const beforeJson = (await beforeRes.json()) as {
      items: Array<{ post: { id: string } }>;
    };
    const beforeIds = beforeJson.items.map((i) => i.post.id).sort();

    await page.goto(`/live/sponsorship/book/${SARAH}?days=15`);
    await page.getByTestId('advertiser-select').selectOption(HARBOUR);
    await page.getByTestId('agree-terms').check();
    await page.getByTestId('confirm-demo-booking').click();
    await expect(page.getByTestId('booking-confirmed')).toBeVisible({
      timeout: 10_000,
    });

    const afterRes = await page.request.get('/api/live/feed?tab=for_you&limit=10');
    expect(afterRes.ok()).toBeTruthy();
    const afterJson = (await afterRes.json()) as {
      items: Array<{ post: { id: string } }>;
    };
    const afterIds = afterJson.items.map((i) => i.post.id).sort();

    expect(afterIds).toEqual(beforeIds);
  });

  test('6. Duplicate-submit guard — double-clicking Confirm produces exactly one booking', async ({
    page,
  }) => {
    await page.goto(`/live/sponsorship/book/${SARAH}?days=30`);
    await page.getByTestId('advertiser-select').selectOption(HARBOUR);
    await page.getByTestId('agree-terms').check();
    const btn = page.getByTestId('confirm-demo-booking');
    // Fire two clicks as fast as possible.
    await Promise.all([btn.click(), btn.click().catch(() => undefined)]);
    const confirmed = page.getByTestId('booking-confirmed');
    await expect(confirmed).toBeVisible({ timeout: 10_000 });
    // Exactly one confirmation element.
    await expect(confirmed).toHaveCount(1);
    const campaignId = await confirmed.getAttribute('data-campaign-id');
    expect(campaignId).toBeTruthy();
  });
});
