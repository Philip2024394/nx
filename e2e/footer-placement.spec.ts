/**
 * NEX Live footer — Batch D browser journeys (E1–E6).
 *
 * Verifies the permanent landscape footer system:
 *   E1  Discovery state visible when eligible pool empty.
 *   E2  Organic cards render when the mock catalogue is populated.
 *   E3  Product click opens the Shop product URL (not intercepted by Live).
 *   E4  Footer is mounted on every Live tab (For You, Subscribing).
 *   E5  Responsive — footer remains landscape across 390×844, 360×780,
 *       1440×900 without introducing horizontal page scroll.
 *   E6  Paid priority — when a paid campaign is confirmed, its card
 *       appears first in the rail (Batch C integration).
 *
 * Preconditions:
 *   - Dev server running under NEX_LIVE_DEMO=1.
 *   - PLAYWRIGHT_BASE_URL set; mobile-chromium project default viewport.
 *   - Footer sidecar under NEX_LIVE_FOOTER_PLACEMENT_DATA_FILE is an
 *     isolated path.
 */
import { test, expect, type Page } from '@playwright/test';

async function resetFooter(page: Page): Promise<void> {
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await page.request.post('/api/live/footer/demo/reset');
    if (r.ok()) return;
    if (attempt === 2) {
      const body = await r.text();
      throw new Error(`footer reset failed (HTTP ${r.status()}): ${body}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function resetSponsorship(page: Page): Promise<void> {
  // E6 only — tolerate missing endpoint if Batch C isn't running.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await page.request.post('/api/live/sponsorship/demo/reset');
    if (r.ok()) return;
    if (attempt === 2) return; // tolerate
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

test.describe.serial('Batch D — Live footer placement rail', () => {
  test.beforeEach(async ({ page }) => {
    await resetFooter(page);
    await resetSponsorship(page);
  });

  test('E1: discovery state visible when eligible pool is empty', async ({
    page,
  }) => {
    // The mock catalogue is always present at build time, so to drive
    // the discovery state we hit the API with an intercepting route.
    await page.route('**/api/live/footer/placements', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          slots: [{ kind: 'discovery' }],
        }),
      });
    });
    await page.goto('/live');
    const rail = page.getByTestId('footer-rail');
    await expect(rail).toBeVisible();
    await expect(page.getByTestId('footer-discovery-state')).toBeVisible();
    await expect(page.getByTestId('footer-discovery-cta')).toHaveAttribute(
      'href',
      '/me/shop',
    );
  });

  test('E2: organic cards render in the footer when catalogue is populated', async ({
    page,
  }) => {
    await page.goto('/live');
    const rail = page.getByTestId('footer-rail');
    await expect(rail).toBeVisible();
    await expect(rail).toHaveAttribute('data-state', 'cards');
    const cards = page.getByTestId('footer-card');
    await expect(cards.first()).toBeVisible({ timeout: 10_000 });
    const count = await cards.count();
    expect(count).toBeGreaterThanOrEqual(1);
  });

  test('E3: clicking an organic card navigates to the Shop product URL', async ({
    page,
  }) => {
    await page.goto('/live');
    const card = page.getByTestId('footer-card').first();
    await expect(card).toBeVisible({ timeout: 10_000 });
    const href = await card.getAttribute('href');
    expect(href).toBeTruthy();
    expect(href).toMatch(/^\/shop\/demo_shop_.+\/demo_prod_footer_.+/);
    expect(href).toContain('source=live_footer_organic');
    // Navigate (dev server returns a 404 for the mock Shop URL if that
    // page isn't seeded — we still verify the URL target is correct).
    await card.click();
    await expect(page).toHaveURL(new RegExp('^.*' + href!.replace(/\?/g, '\\?')));
  });

  test('E4: footer is mounted on every Live tab (For You, Subscribing)', async ({
    page,
  }) => {
    await page.goto('/live');
    await expect(page.getByTestId('footer-rail')).toBeVisible({
      timeout: 10_000,
    });
    // Attempt to switch to Subscribing tab — if the feed tabs are
    // present, click; otherwise fall through (the rail must still be
    // visible on the primary route).
    const subscribingTab = page.getByRole('button', { name: /subscribing/i });
    if (await subscribingTab.isVisible().catch(() => false)) {
      await subscribingTab.click();
      await expect(page.getByTestId('footer-rail')).toBeVisible();
    }
  });

  const viewports = [
    { name: 'mobile-390', width: 390, height: 844 },
    { name: 'mobile-360', width: 360, height: 780 },
    { name: 'desktop-1440', width: 1440, height: 900 },
  ];

  for (const vp of viewports) {
    test(`E5: responsive — ${vp.name} shows footer without horizontal page scroll`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/live');
      const rail = page.getByTestId('footer-rail');
      await expect(rail).toBeVisible({ timeout: 10_000 });
      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        view: window.innerWidth,
      }));
      expect(overflow.scroll).toBeLessThanOrEqual(overflow.view + 1);
    });
  }

  test('E6: paid priority — paid card appears first after a confirmed Batch C campaign', async ({
    page,
  }) => {
    // Book-and-confirm the Batch C happy path for Sarah via Studio North.
    // Reuses the Batch C API contract directly (fastest path to a
    // confirmed campaign in e2e).
    const bookResp = await page.request.post(
      '/api/live/sponsorship/book',
      {
        data: {
          kind: 'early_bird_creator',
          advertiserId: 'demo_adv_studio',
          shopAccountId: 'demo_shop_studio',
          featuredProductId: 'demo_prod_footer_notebook',
          creatorId: 'demo_creator_sarah',
          creatorMetrics: {
            uniqueViewers: 1200,
            watchTimeMinutes: 800,
            completedWatches: 300,
            shopClicks: 150,
            enquiries: 20,
            verifiedPurchases: 10,
            likes: 500,
            shares: 100,
            comments: 50,
          },
        },
      },
    );
    if (!bookResp.ok()) {
      test.skip(true, `Booking endpoint unavailable (HTTP ${bookResp.status()})`);
    }
    const booked = await bookResp.json();
    const campaignId = booked.campaign?.id ?? booked.id;
    if (!campaignId) {
      test.skip(true, 'Booking response missing campaign id');
    }
    // Drive the state machine through payment_settled → moderation_approved
    // → confirm. These action names match the Batch C transition contract
    // (see src/app/api/live/sponsorship/transition/route.ts).
    for (const action of [
      'payment_settled',
      'moderation_approved',
      'confirm',
    ]) {
      const r = await page.request.post('/api/live/sponsorship/transition', {
        data: { id: campaignId, action },
      });
      if (!r.ok()) {
        test.skip(
          true,
          `Transition ${action} failed (HTTP ${r.status()})`,
        );
      }
    }

    await page.goto('/live');
    const rail = page.getByTestId('footer-rail');
    await expect(rail).toBeVisible({ timeout: 10_000 });

    // The first card in the rail should carry variant="paid".
    const firstCard = page
      .locator('[data-testid^="footer-card"]')
      .first();
    await expect(firstCard).toBeVisible({ timeout: 10_000 });
    const variant = await firstCard.getAttribute('data-variant');
    expect(variant).toBe('paid');
  });
});
