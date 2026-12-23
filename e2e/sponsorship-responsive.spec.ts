/**
 * NEX Live Sponsorship — Batch C responsive verification.
 *
 * Owner mandate 2026-12-23: Batch C UI must be usable at three
 * viewports:
 *   - 390×844   (iPhone 13 — primary mobile chassis)
 *   - 360×780   (smaller Android baseline)
 *   - 1440×900  (laptop baseline)
 *
 * Per-viewport checks:
 *   - Each key Batch C route must render its primary section WITHOUT
 *     introducing a page-level horizontal scroll bar. The container
 *     invariant (owner-sealed container-containment rule 2026-12-19)
 *     applies to sponsorship pages too: any overflow must be internal
 *     and vertical, never a sideways page scroll.
 *   - The main call-to-action for each route must be visible and
 *     touch-reachable. For the booking page, the review panel must
 *     be in the DOM.
 *
 * This file is intentionally terse. The deep journey verification lives
 * in sponsorship-booking.spec.ts; this file only guards layout.
 */
import { test, expect, type Page } from '@playwright/test';

const SARAH = 'demo_creator_sarah';
const STUDIO_NORTH = 'demo_adv_studio';

async function resetAndSeed(page: Page): Promise<void> {
  await page.request.post('/api/live/sponsorship/demo/reset');
  // Seeding runs on first visit to /live/sponsorship.
  await page.goto('/live/sponsorship');
}

async function assertNoHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    return {
      scroll: document.documentElement.scrollWidth,
      view: window.innerWidth,
    };
  });
  // Allow a 1px fudge for sub-pixel rendering.
  expect(
    overflow.scroll,
    `horizontal scroll detected: scrollWidth=${overflow.scroll} > innerWidth=${overflow.view}`,
  ).toBeLessThanOrEqual(overflow.view + 1);
}

interface ViewportCase {
  readonly label: string;
  readonly width: number;
  readonly height: number;
}

const VIEWPORTS: readonly ViewportCase[] = [
  { label: '390x844 — iPhone 13', width: 390, height: 844 },
  { label: '360x780 — small Android', width: 360, height: 780 },
  { label: '1440x900 — laptop', width: 1440, height: 900 },
];

for (const vp of VIEWPORTS) {
  test.describe(`Batch C responsive · ${vp.label}`, () => {
    test.use({ viewport: { width: vp.width, height: vp.height } });

    test('discovery renders without horizontal scroll', async ({ page }) => {
      await resetAndSeed(page);
      await expect(
        page.getByRole('heading', { name: 'Creator sponsorship' }),
      ).toBeVisible();
      await expect(
        page.locator('[data-testid="creator-availability-card"]').first(),
      ).toBeVisible();
      await assertNoHorizontalScroll(page);
    });

    test('booking page renders review panel without horizontal scroll', async ({
      page,
    }) => {
      await resetAndSeed(page);
      await page.goto(`/live/sponsorship/book/${SARAH}`);
      await expect(page.getByTestId('booking-review')).toBeVisible();
      await expect(page.getByTestId('confirm-demo-booking')).toBeVisible();
      await assertNoHorizontalScroll(page);
    });

    test('advertiser manage view renders without horizontal scroll', async ({
      page,
    }) => {
      await resetAndSeed(page);
      await page.goto(`/me/sponsorship/advertiser/${STUDIO_NORTH}`);
      await expect(
        page.locator('[data-testid="advertiser-agreement"]').first(),
      ).toBeVisible();
      await assertNoHorizontalScroll(page);
    });

    test('creator manage view renders without horizontal scroll', async ({
      page,
    }) => {
      await resetAndSeed(page);
      await page.goto(`/me/sponsorship/creator/${SARAH}`);
      await expect(
        page.locator('[data-testid="creator-sponsor-row"]').first(),
      ).toBeVisible();
      await assertNoHorizontalScroll(page);
    });
  });
}
