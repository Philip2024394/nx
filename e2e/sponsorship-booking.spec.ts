/**
 * NEX Live Sponsorship — Batch C browser journeys.
 *
 * Owner-mandated verification scope (2026-12-23 Batch C authorisation):
 *
 *   1. Advertiser discovery → portfolio → review placement → confirm DEMO
 *      booking → agreement renders with locked rate + lock expiry.
 *   2. Refresh after confirmation preserves the agreement (persisted
 *      record in Batch B JSON sidecar, not in-memory state).
 *   3. Original advertiser (seeded Studio North at Sarah's Early Bird
 *      8,888) sees locked 8,888 while new advertiser sees current 12,888
 *      — the locked-vs-current rule enforcement on a single creator.
 *   4. Creator-side view surfaces the agreement with sponsor status +
 *      locked rate + lock expiry.
 *   5. Renewal: "Preview renewal rate" fetches current-band offer at
 *      accepted:false; explicit "Confirm renewal" books a NEW agreement
 *      at the current rate. Old locked agreement remains untouched.
 *   6. Concurrent race: when the last Early Bird slot is contested,
 *      exactly one advertiser receives a confirmed campaign; the other
 *      receives a "position just taken" notice. NEVER a false
 *      confirmation.
 *
 * Preconditions:
 *   - Dev server running under NEX_LIVE_DEMO=1 at the URL passed to
 *     Playwright via PLAYWRIGHT_BASE_URL (typically http://localhost:3100
 *     for Batch C to keep port 3000 reserved for parallel work).
 *   - NEX_LIVE_SPONSORSHIP_DATA_FILE set to an isolated JSON sidecar.
 *
 * Reset strategy:
 *   - Each test begins with POST /api/live/sponsorship/demo/reset. The
 *     subsequent navigation re-seeds Sarah × Studio North via
 *     ensureDemoSeed(). This is the only authorised bulk delete path
 *     (owner safeguard: must not touch non-demo records).
 */
import { test, expect, type Page } from '@playwright/test';

const SARAH = 'demo_creator_sarah';
const MEI = 'demo_creator_mei';
const OREN = 'demo_creator_oren';
const STUDIO_NORTH = 'demo_adv_studio';
const HARBOUR = 'demo_adv_coffee';
const FLORIST = 'demo_adv_florist';
const BOOKSHOP = 'demo_adv_bookshop';

async function resetDemo(page: Page): Promise<void> {
  // One retry — the JSON sidecar occasionally races with the previous
  // test's final write on Windows (fsync lag). A single retry after
  // 200ms is enough in practice; preserves the fail-loud contract if
  // reset itself is broken.
  for (let attempt = 1; attempt <= 2; attempt++) {
    const r = await page.request.post('/api/live/sponsorship/demo/reset');
    if (r.ok()) return;
    if (attempt === 2) {
      const body = await r.text();
      throw new Error(`reset failed (HTTP ${r.status()}): ${body}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}

async function seedByVisitingDiscovery(page: Page): Promise<void> {
  // ensureDemoSeed() runs server-side on /live/sponsorship — this creates
  // Sarah × Studio North locked at the seed-time (early_bird 8,888) band.
  const resp = await page.goto('/live/sponsorship');
  expect(resp?.status(), 'discovery must 200').toBeLessThan(400);
  await expect(
    page.getByRole('heading', { name: 'Creator sponsorship' }),
  ).toBeVisible();
}

async function bookOneEarlyBird(
  page: Page,
  creatorId: string,
  advertiserId: string,
): Promise<void> {
  await page.goto(`/live/sponsorship/book/${creatorId}`);
  await page.getByTestId('advertiser-select').selectOption(advertiserId);
  await page.getByTestId('agree-terms').check();
  await page.getByTestId('confirm-demo-booking').click();
  await expect(page.getByTestId('booking-confirmed')).toBeVisible({
    timeout: 10_000,
  });
}

test.describe.serial('Batch C — Early Bird booking journeys', () => {
  test.beforeEach(async ({ page }) => {
    await resetDemo(page);
  });

  test('1. Discovery lists creators and shows Sarah seeded at 2 of 3 remaining', async ({ page }) => {
    await seedByVisitingDiscovery(page);

    const sarahCard = page.locator(
      `[data-testid="creator-availability-card"][data-creator-id="${SARAH}"]`,
    );
    await expect(sarahCard).toBeVisible();

    // Sarah is at Strong band (metrics scored ~1259 → 12,888).
    await expect(sarahCard.getByTestId('current-rate')).toHaveText('12,888');

    // Seed uses SARAH_SEED_METRICS so Studio North locked at 8,888 does
    // NOT contribute to current band computation; what matters here is
    // remaining = maxLocks - activeLocks = 3 - 1 = 2.
    await expect(sarahCard.getByTestId('remaining-slots')).toContainText(
      '2 of 3 remaining',
    );
  });

  test('2. Advertiser confirms DEMO booking — campaign id + locked rate + lock expiry rendered', async ({ page }) => {
    await seedByVisitingDiscovery(page);

    // Use Mei (strong band 12,888 based on catalog metrics) for a clean
    // booking without Sarah's seeded Studio North interference. Mei
    // has 3/3 remaining because no advertiser is seeded against her.
    await page.goto(`/live/sponsorship/book/${MEI}`);
    await expect(page.getByTestId('booking-review')).toBeVisible();
    await expect(page.getByTestId('review-rate')).toHaveText('12,888');
    await expect(page.getByTestId('review-remaining')).toContainText('3 of 3');

    await page.getByTestId('advertiser-select').selectOption(HARBOUR);

    // Confirm must be disabled until the terms checkbox is explicitly
    // ticked (DEMO-only honesty rule).
    await expect(page.getByTestId('confirm-demo-booking')).toBeDisabled();
    await page.getByTestId('agree-terms').check();
    await expect(page.getByTestId('confirm-demo-booking')).toBeEnabled();

    await page.getByTestId('confirm-demo-booking').click();
    const confirmed = page.getByTestId('booking-confirmed');
    await expect(confirmed).toBeVisible({ timeout: 10_000 });

    // Compound-confirmed gate: all four pieces must render.
    await expect(confirmed.getByTestId('agreement-id')).not.toBeEmpty();
    await expect(confirmed.getByTestId('agreement-advertiser')).toHaveText(
      HARBOUR,
    );
    await expect(confirmed.getByTestId('agreement-locked-rate')).toHaveText(
      '12,888',
    );
    await expect(confirmed.getByTestId('agreement-confirmed-at')).not.toBeEmpty();
    await expect(confirmed.getByTestId('agreement-lock-expires')).not.toBeEmpty();
  });

  test('3. Refresh after booking preserves agreement (persisted JSON sidecar)', async ({ page }) => {
    await seedByVisitingDiscovery(page);
    await bookOneEarlyBird(page, OREN, FLORIST);
    const campaignId = await page
      .getByTestId('agreement-id')
      .textContent();
    expect(campaignId?.length ?? 0, 'campaign id must be non-empty').toBeGreaterThan(
      0,
    );

    // Navigate to management view, agreement must render before reload.
    await page.goto(`/me/sponsorship/advertiser/${FLORIST}`);
    const agreement = page.locator(
      `[data-testid="advertiser-agreement"][data-campaign-id="${campaignId!.trim()}"]`,
    );
    await expect(agreement).toBeVisible();

    // Hard reload — this is the persistence proof. In-memory state
    // would be wiped; the JSON sidecar must restore it.
    await page.reload();
    await expect(agreement).toBeVisible();
    // Oren lands at growing band (10,888) based on catalog metrics.
    await expect(agreement.getByTestId('locked-rate')).toHaveText('10,888');
  });

  test('4. Locked rate vs current rate side-by-side for Sarah seeded advertiser', async ({ page }) => {
    await seedByVisitingDiscovery(page);
    // Studio North was seeded at Sarah's Early Bird 8,888 by
    // ensureDemoSeed(). Sarah's catalog metrics land her current band
    // at Strong (12,888). The management view must show both.
    await page.goto(`/me/sponsorship/advertiser/${STUDIO_NORTH}`);
    const agreement = page
      .locator('[data-testid="advertiser-agreement"]')
      .first();
    await expect(agreement).toBeVisible();
    await expect(agreement.getByTestId('locked-rate')).toHaveText('8,888');
    await expect(agreement.getByTestId('current-rate')).toHaveText('12,888');
    await expect(agreement.getByTestId('locked-vs-current-note')).toContainText(
      '4,000 lower',
    );
  });

  test('5. Creator management view lists active sponsors', async ({ page }) => {
    await seedByVisitingDiscovery(page);
    await page.goto(`/me/sponsorship/creator/${SARAH}`);
    const sponsorRow = page.locator(
      `[data-testid="creator-sponsor-row"][data-advertiser-id="${STUDIO_NORTH}"]`,
    );
    await expect(sponsorRow).toBeVisible();
    await expect(sponsorRow.getByTestId('sponsor-locked-rate')).toHaveText(
      '8,888',
    );
    await expect(sponsorRow.getByTestId('sponsor-status')).toContainText(
      /confirmed/i,
    );
  });

  test('6. Renewal preview + explicit confirm books new agreement at current rate', async ({ page }) => {
    await seedByVisitingDiscovery(page);
    await page.goto(`/me/sponsorship/advertiser/${STUDIO_NORTH}`);
    const agreement = page
      .locator('[data-testid="advertiser-agreement"]')
      .first();
    await expect(agreement).toBeVisible();

    // No automatic charge, no preview panel visible until explicit action.
    await expect(agreement.getByTestId('renewal-offer-panel')).toHaveCount(0);

    await agreement.getByTestId('request-renewal-preview').click();
    const offer = agreement.getByTestId('renewal-offer-panel');
    await expect(offer).toBeVisible({ timeout: 10_000 });
    await expect(offer.getByTestId('renewal-rate')).toHaveText('12,888');
    // Rule (f): offer record MUST be accepted:false — no auto-charge.
    await expect(offer.getByTestId('renewal-accepted')).toContainText('false');

    // Explicit confirmation creates a NEW campaign at the current rate.
    await agreement.getByTestId('confirm-renewal').click();
    await expect(agreement.getByTestId('renewal-confirmed')).toBeVisible({
      timeout: 10_000,
    });
    const newId = await agreement
      .getByTestId('renewal-new-campaign-id')
      .textContent();
    expect(newId?.trim().length ?? 0).toBeGreaterThan(0);

    // Reload to prove the new agreement persisted and that the OLD
    // locked agreement is still present untouched (no auto-upgrade).
    await page.reload();
    const allAgreements = page.locator('[data-testid="advertiser-agreement"]');
    await expect(allAgreements).toHaveCount(2);
    // One of them is still the original 8,888 locked.
    const originalLocked = allAgreements.filter({
      has: page.locator('[data-testid="locked-rate"]:has-text("8,888")'),
    });
    await expect(originalLocked).toHaveCount(1);
    // The other is the new 12,888 locked renewal.
    const newLocked = allAgreements.filter({
      has: page.locator('[data-testid="locked-rate"]:has-text("12,888")'),
    });
    await expect(newLocked).toHaveCount(1);
  });

  test('7. Concurrent race for last slot — exactly one confirmation, other sees position taken', async ({
    browser,
    page,
  }) => {
    // Drain Mei down to the last Early Bird slot (3 max → 1 remaining).
    await seedByVisitingDiscovery(page);
    await bookOneEarlyBird(page, MEI, STUDIO_NORTH);
    await bookOneEarlyBird(page, MEI, HARBOUR);

    // Verify 1 of 3 remaining before the race.
    await page.goto('/live/sponsorship');
    const meiCard = page.locator(
      `[data-testid="creator-availability-card"][data-creator-id="${MEI}"]`,
    );
    await expect(meiCard.getByTestId('remaining-slots')).toContainText(
      '1 of 3',
    );

    // Two isolated contexts race for that final slot.
    const ctxA = await browser.newContext();
    const ctxB = await browser.newContext();
    const pageA = await ctxA.newPage();
    const pageB = await ctxB.newPage();

    await pageA.goto(`/live/sponsorship/book/${MEI}`);
    await pageA.getByTestId('advertiser-select').selectOption(FLORIST);
    await pageA.getByTestId('agree-terms').check();

    await pageB.goto(`/live/sponsorship/book/${MEI}`);
    await pageB.getByTestId('advertiser-select').selectOption(BOOKSHOP);
    await pageB.getByTestId('agree-terms').check();

    // Fire both confirm clicks in parallel. The server-side store
    // enforces capacity at the `confirm` transition only — book,
    // settle, approve may succeed for both; exactly one `confirm` wins.
    await Promise.all([
      pageA.getByTestId('confirm-demo-booking').click(),
      pageB.getByTestId('confirm-demo-booking').click(),
    ]);

    // Wait for both pages to settle on either confirmed or conflict.
    await Promise.all([
      pageA.waitForSelector(
        '[data-testid="booking-confirmed"], [data-testid="booking-conflict"]',
        { timeout: 15_000 },
      ),
      pageB.waitForSelector(
        '[data-testid="booking-confirmed"], [data-testid="booking-conflict"]',
        { timeout: 15_000 },
      ),
    ]);

    const aConfirmed = await pageA.getByTestId('booking-confirmed').count();
    const aConflict = await pageA.getByTestId('booking-conflict').count();
    const bConfirmed = await pageB.getByTestId('booking-confirmed').count();
    const bConflict = await pageB.getByTestId('booking-conflict').count();

    // Exactly one of (A, B) must be confirmed; the other must be
    // conflict. Never both confirmed — that would be the owner-flagged
    // "two advertisers believe they secured the same position" failure.
    expect(aConfirmed + bConfirmed, 'exactly one winner').toBe(1);
    expect(aConflict + bConflict, 'exactly one loser').toBe(1);

    // The losing page MUST NOT display a confirmation panel anywhere.
    const loser = aConflict === 1 ? pageA : pageB;
    await expect(loser.getByTestId('booking-confirmed')).toHaveCount(0);
    await expect(loser.getByTestId('refreshed-remaining')).toContainText(
      '0 of 3',
    );

    await ctxA.close();
    await ctxB.close();
  });
});
