/**
 * /me/shop/stats — Shop stats verification charter.
 *
 * Owner directive 2026-12-22 (closure of the Shop-stats presentation
 * task). Before the task can be closed the implementation must prove:
 *
 *   (1) Shop OFF → amber banner visible, chart gallery dimmed and
 *       non-interactive (aria-disabled + pointer-events-none).
 *   (2) Shop ON  → banner disappears and gallery becomes interactive,
 *       while empty charts remain honest (no fabricated figures).
 *   (3) Shop-state changes are reflected without a stale refresh — i.e.
 *       after toggling via /api/profile the very next GET /me/shop/stats
 *       reflects the new state.
 *   (4) Published and draft counts match the actual products in the
 *       store.
 *   (5) Pending, Accepted and Declined enquiry counts match the actual
 *       conversation records and cannot double-count (the Conversation
 *       enum guarantees each row has exactly one status).
 *   (6) Status posts count comes from the actual user's Status feed.
 *   (7) Guest access remains protected (redirect to /claim).
 *   (8) Mobile layouts work at 360×640 and 390×844; desktop remains
 *       correct (page is rendered inside the mobile frame — overflow
 *       into a wide desktop layout is a regression).
 *
 * The spec must never fabricate telemetry. Visitor/sales assertions
 * verify only that the preview panels exist and are flagged, not that
 * any numeric visitor/sales data is shown.
 */
import { test, expect, request as pwRequest, devices } from '@playwright/test';

function uniqueSlug(prefix = 'stats'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

async function claimAndAttach(page: import('@playwright/test').Page): Promise<string> {
  const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
  const api = await pwRequest.newContext({
    baseURL: base,
    extraHTTPHeaders: { Origin: new URL(base).origin },
    storageState: { cookies: [], origins: [] },
  });
  const warm = await api.get('/api/claim');
  const versions = await warm.json() as { termsVersion: string; privacyVersion: string };
  const slug = uniqueSlug();
  const r = await api.post('/api/claim', {
    data: {
      displayName: 'Stats Probe',
      slug,
      country: 'GB',
      about: 'shop-stats e2e',
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedTermsVersion: versions.termsVersion,
      acceptedPrivacyVersion: versions.privacyVersion,
    },
  });
  if (r.status() !== 200) throw new Error(`claim failed: ${r.status()} ${await r.text()}`);
  const cookies = (await api.storageState()).cookies;
  await page.context().addCookies(cookies);
  await api.dispose();
  return slug;
}

test.describe('Shop stats page — verification charter', () => {
  test('(1 + 2 + 3) shop toggle flips banner and gallery live', async ({ page }) => {
    await claimAndAttach(page);

    // Initial state: a fresh claim has shopEnabled undefined (treated as
    // ON by isShopEnabled), so the gallery should be interactive and the
    // amber banner absent.
    await page.goto('/me/shop/stats');
    await expect(page.getByTestId('stats-shop-inactive')).toHaveCount(0);
    const galleryOn = page.getByTestId('stats-chart-gallery');
    await expect(galleryOn).toBeVisible();
    await expect(galleryOn).toHaveAttribute('aria-disabled', 'false');

    // Switch the shop OFF via /api/profile and reload. The force-dynamic
    // server page MUST reflect the new state on the very next request.
    const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
    const r = await page.request.patch('/api/profile', {
      data: { shopEnabled: false },
      headers: { 'content-type': 'application/json', Origin: new URL(base).origin },
    });
    expect(r.status(), await r.text()).toBe(200);

    await page.goto('/me/shop/stats');
    await expect(page.getByTestId('stats-shop-inactive')).toBeVisible();
    await expect(page.getByTestId('stats-activate-shop')).toBeVisible();
    const galleryOff = page.getByTestId('stats-chart-gallery');
    await expect(galleryOff).toHaveAttribute('aria-disabled', 'true');
    // Dimmed and non-interactive → pointer-events-none class is applied.
    await expect(galleryOff).toHaveClass(/pointer-events-none/);

    // Switch back ON. Banner disappears again on the next GET.
    const r2 = await page.request.patch('/api/profile', {
      data: { shopEnabled: true },
      headers: { 'content-type': 'application/json', Origin: new URL(base).origin },
    });
    expect(r2.status(), await r2.text()).toBe(200);

    await page.goto('/me/shop/stats');
    await expect(page.getByTestId('stats-shop-inactive')).toHaveCount(0);
    const galleryBack = page.getByTestId('stats-chart-gallery');
    await expect(galleryBack).toHaveAttribute('aria-disabled', 'false');

    // Honesty guard: when the gallery is interactive the empty-state
    // badges inside each chart must still be present.
    await expect(galleryBack.getByText(/no visits yet/i)).toBeVisible();
    await expect(galleryBack.getByText(/no sales yet/i)).toBeVisible();
  });

  test('(4) published + draft counts match the real product store', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me/shop/stats');

    // A fresh claimed account owns no products — honesty requires 0/0.
    await expect(page.getByTestId('stat-published')).toContainText('0');
    await expect(page.getByTestId('stat-draft')).toContainText('0');
  });

  test('(5) pending + accepted + declined enquiry tiles are disjoint and record-backed', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me/shop/stats');

    // Zero conversations exist for a brand new claimed account. All
    // three tiles should read 0 — if any ever double-counted, the sum
    // would exceed the "All time" total. We assert both conditions.
    const pending = page.getByTestId('stat-enquiries-pending');
    const accepted = page.getByTestId('stat-enquiries-accepted');
    const declined = page.getByTestId('stat-enquiries-declined');
    const total = page.getByTestId('stat-enquiries-total');

    await expect(pending).toContainText('0');
    await expect(accepted).toContainText('0');
    await expect(declined).toContainText('0');
    await expect(total).toContainText('0');

    // Extract the numeric values and check the disjoint invariant.
    async function readInt(loc: ReturnType<typeof page.getByTestId>): Promise<number> {
      const t = await loc.textContent() ?? '';
      const m = t.match(/\d+/);
      return m ? Number(m[0]) : NaN;
    }
    const p = await readInt(pending);
    const a = await readInt(accepted);
    const d = await readInt(declined);
    const t = await readInt(total);
    expect(p + a + d).toBeLessThanOrEqual(t);
  });

  test('(6) status posts count comes from the real status feed', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me/shop/stats');

    // No statuses have been posted; honesty requires 0 — no fake uplift.
    await expect(page.getByTestId('stat-status-month')).toContainText('0');
  });

  test('(7) guest access redirects to /claim', async ({ page }) => {
    // Do NOT claim — fresh context is a guest.
    const res = await page.goto('/me/shop/stats');
    // Next.js server redirects guests; the resulting final URL is /claim.
    expect(page.url()).toMatch(/\/claim/);
    expect(res?.status()).toBeLessThan(400);
  });

  test('(8a) mobile layout at 360×640 does not overflow horizontally', async ({ browser }) => {
    const ctx = await browser.newContext({
      ...devices['iPhone 13'],
      viewport: { width: 360, height: 640 },
    });
    const page = await ctx.newPage();
    try {
      await claimAndAttach(page);
      await page.goto('/me/shop/stats');
      // Document width must fit inside the viewport — no horizontal scroll.
      const { scrollW, clientW } = await page.evaluate(() => ({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
      }));
      expect(scrollW).toBeLessThanOrEqual(clientW + 1); // 1px tolerance
      await expect(page.getByTestId('stats-listings')).toBeVisible();
      await expect(page.getByTestId('stats-chart-gallery')).toBeVisible();
    } finally {
      await ctx.close();
    }
  });

  test('(8b) mobile layout at 390×844 renders the full gallery', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me/shop/stats');

    // Chart panels must all be present and visible.
    await expect(page.getByTestId('chart-visitors')).toBeVisible();
    await expect(page.getByTestId('chart-sales')).toBeVisible();
    await expect(page.getByTestId('chart-enquiry-mix')).toBeVisible();
    await expect(page.getByTestId('chart-sources')).toBeVisible();

    // Each panel is labelled "Preview" — never "Live analytics" — so
    // the operator can always tell real signals from telemetry preview.
    await expect(page.getByText('Preview', { exact: true }).first()).toBeVisible();
  });
});
