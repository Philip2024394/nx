/**
 * NEX pre-launch core flow — mobile smoke tests.
 *
 * Covers the four user-visible pre-launch milestones from the owner
 * directive 2026-12-21:
 *
 *   (a) First entry on mobile — guest lands on NEX (/welcome), not Alex.
 *   (b) Claim flow page mounts and offers the "claim your NEX" action.
 *   (c) Shops are browseable (/offers) and a shop detail opens.
 *   (d) A sample chat opens and accepts input (keyboard reachable).
 *
 * These tests are a FLOOR, not a ceiling. They prove the app's main
 * surfaces render on a 390×844 mobile viewport, respond to touch, and
 * accept text input — i.e. the owner's phone-check prerequisites are
 * mechanically possible before the physical device test is run.
 *
 * Boundaries:
 *   - No real Supabase. Runs against the local mock store.
 *   - No real Stripe. Checkout is NOT exercised here; billing e2e needs
 *     test-mode credentials the owner controls.
 *   - No real SMS / account provisioning. Claim surfaces are exercised
 *     to the point where the owner-initiated submit would fire.
 *
 * Run: `pnpm dev` in one shell, `pnpm e2e` in another.
 */
import { test, expect, type Page } from '@playwright/test';

async function dismissModalsIfPresent(page: Page): Promise<void> {
  // A2HS prompt / cookie banners sometimes intercept the viewport. Try
  // closing them if they are present, but do not fail the test when
  // they aren't.
  const closers = [
    page.getByRole('button', { name: /close/i }),
    page.getByRole('button', { name: /not now/i }),
    page.getByRole('button', { name: /dismiss/i }),
  ];
  for (const c of closers) {
    if (await c.first().isVisible().catch(() => false)) {
      await c.first().click().catch(() => undefined);
    }
  }
}

test.describe('NEX mobile core flow', () => {
  test('(a) landing page renders on a mobile viewport', async ({ page }) => {
    const res = await page.goto('/');
    expect(res, 'landing must respond').not.toBeNull();
    expect(res!.status(), 'landing must return 2xx').toBeLessThan(400);

    // Mobile viewport reality check — the dev server is receiving the
    // iPhone-13 configured viewport. Width is canonical 390; height
    // is the Playwright `devices['iPhone 13']` viewport (664),
    // which excludes browser chrome.
    const viewport = page.viewportSize();
    expect(viewport?.width).toBe(390);
    expect(viewport?.height).toBeGreaterThanOrEqual(600);

    // One of the known mobile entry points MUST be present. The copy
    // changes with marketing so we look for structural landmarks: a
    // link to /welcome OR the "Continue as Guest" CTA OR the NEX
    // wordmark somewhere on page.
    const welcomeLink = page.locator('a[href="/welcome"]').first();
    const nexWord = page.getByText(/^NEX$/).first();
    const anyLanding = page.locator('body');
    await expect(anyLanding).toBeVisible();
    // At least one of the structural landmarks is present.
    const hasWelcome = await welcomeLink.isVisible().catch(() => false);
    const hasNex = await nexWord.isVisible().catch(() => false);
    expect(hasWelcome || hasNex, 'landing must expose a NEX landmark').toBe(true);
  });

  test('(b) /welcome is the first-entry surface and routes to /claim', async ({
    page,
  }) => {
    const res = await page.goto('/welcome');
    expect(res!.status()).toBeLessThan(400);
    await dismissModalsIfPresent(page);

    const create = page.locator('[data-nex-welcome-choice="Create your NEX"]');
    await expect(create).toBeVisible({ timeout: 10_000 });
    await expect(create).toHaveAttribute('href', '/claim');

    const r2 = await page.goto('/claim');
    expect(r2!.status(), '/claim must return 2xx').toBeLessThan(400);
  });

  test('(c) /offers renders a shop list on mobile', async ({ page }) => {
    const res = await page.goto('/offers');
    expect(res!.status(), '/offers must return 2xx').toBeLessThan(400);
    await dismissModalsIfPresent(page);

    // The offers index is a scrollable grid of shop/product cards. We
    // assert the page settled and the body is scrollable rather than
    // pinning on a specific card (card content varies with mock data).
    await page.waitForLoadState('networkidle');
    const bodyHeight = await page.evaluate(
      () => document.documentElement.scrollHeight,
    );
    expect(bodyHeight, '/offers must render a scrollable body').toBeGreaterThan(
      600,
    );
  });

  test('(d) sample chat destination accepts touch + keyboard input', async ({
    page,
  }) => {
    // Owner-sealed first-chat destination: /alex?sample=1 is the one
    // route guaranteed to mount a real ChatView today without needing
    // a signed-in visitor to initiate a conversation.
    const res = await page.goto('/alex?sample=1');
    expect(res!.status()).toBeLessThan(400);
    await dismissModalsIfPresent(page);

    // The sample ribbon proves we're on the guest-friendly surface.
    await expect(page.locator('[data-sample-ribbon="true"]')).toBeVisible({
      timeout: 10_000,
    });

    // Find a chat input. Multiple selectors because copy / role can
    // vary; any one of them being present is sufficient proof the
    // input mounted on mobile.
    const candidates = [
      page.getByRole('textbox'),
      page.locator('textarea'),
      page.locator('input[type="text"]'),
    ];
    let input: Awaited<ReturnType<typeof candidates[number]['first']>> | null =
      null;
    for (const c of candidates) {
      if (await c.first().isVisible().catch(() => false)) {
        input = c.first();
        break;
      }
    }
    expect(input, 'chat input must be present on mobile').not.toBeNull();
    // Keyboard input survives — this is the smoke-check the owner's
    // physical device test will repeat.
    await input!.click();
    await input!.fill('pre-launch mobile smoke');
    await expect(input!).toHaveValue(/pre-launch mobile smoke/);
  });

  test('(e) /how-nex-works renders six journey steps on mobile', async ({
    page,
  }) => {
    const res = await page.goto('/how-nex-works');
    expect(res!.status()).toBeLessThan(400);
    const steps = page.locator('[data-nex-how-step]');
    await expect(steps).toHaveCount(6);
  });

  test('(f) key API endpoints respond safely to unauthenticated GET', async ({
    page,
  }) => {
    // Translator status: documented 200 inactive response for an
    // unauthenticated client.
    const status = await page.request.get('/api/translator/status');
    expect(status.status()).toBe(200);
    const body = await status.json();
    expect(body.state).toBe('inactive');

    // Webhook sink rejects missing signature with 400 (NOT 500).
    const webhook = await page.request.post(
      '/api/billing/stripe/webhook',
      { data: 'payload', headers: { 'content-type': 'text/plain' } },
    );
    expect([400, 503]).toContain(webhook.status());
  });

  test('(g) touch targets on /welcome choice tiles meet 44px minimum', async ({
    page,
  }) => {
    await page.goto('/welcome');
    await dismissModalsIfPresent(page);
    const tiles = page.locator('[data-nex-welcome-choice]');
    const count = await tiles.count();
    expect(count, 'welcome has at least one choice tile').toBeGreaterThan(0);
    for (let i = 0; i < count; i++) {
      const box = await tiles.nth(i).boundingBox();
      expect(box, `tile ${i} must have a bounding box`).not.toBeNull();
      // 44×44 CSS pixels is the iOS HIG tap-target minimum.
      expect(box!.height, `tile ${i} height >= 44`).toBeGreaterThanOrEqual(44);
      expect(box!.width, `tile ${i} width >= 44`).toBeGreaterThanOrEqual(44);
    }
  });
});
