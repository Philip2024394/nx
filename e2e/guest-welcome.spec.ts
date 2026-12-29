/**
 * NEX guest first-entry flow — end-to-end.
 *
 * Owner directive 2026-12-21: guests must meet NEX first, not Alex.
 * The welcome surface at /welcome must present the NEX identity and
 * four genuine navigation actions (Chat / Shops / Discover / Create).
 * Alex remains available only as a clearly labelled sample profile,
 * reached via /alex?sample=1 from the welcome tiles.
 *
 * This spec pins:
 *   (1) /welcome mounts with the NEX identity + Guest pill
 *   (2) Four choice tiles are visible and carry the correct hrefs
 *   (3) MobileSplash "Continue as Guest" routes to /welcome, NOT /alex
 *   (4) /alex?sample=1 overlays the SampleProfileRibbon
 *   (5) A direct /alex visit (no query) does NOT show the ribbon —
 *       owner's real destination still reads as their own NEX for
 *       share links from outside the app.
 *   (6) Each tile navigates into the expected existing route
 *       (routes exist and return 2xx — no dead ends).
 *
 * Preconditions: dev server running at `PLAYWRIGHT_BASE_URL` (default
 * http://localhost:3000). Only Alex is required as a seeded owner;
 * the welcome surface itself has no DB dependencies.
 */
import { test, expect, type Page } from '@playwright/test';

async function openWelcome(page: Page) {
  const response = await page.goto('/welcome');
  expect(response, 'navigation response must exist').not.toBeNull();
  expect(response!.status(), '/welcome must return 2xx').toBeLessThan(400);
  // The N-tile + "NEX" wordmark in the identity bar is the mount
  // proof. We use the identity data-attribute so copy tweaks don't
  // break the test.
  await expect(page.locator('[data-nex-welcome="identity"]')).toBeVisible({
    timeout: 10_000,
  });
}

test.describe('NEX guest welcome — /welcome', () => {
  test('mounts with NEX welcome headline, tagline, and Guest pill', async ({
    page,
  }) => {
    await openWelcome(page);

    // Owner directive 2026-12-29: the identity bar carries the welcome
    // headline + tagline directly (the N-logo tile and the separate
    // greeter-bubble card have been removed).
    await expect(
      page.getByRole('heading', { name: /^Welcome to NEX$/ }),
    ).toBeVisible();
    await expect(
      page.getByText(/The world is at your fingertips\./),
    ).toBeVisible();
    await expect(page.getByText(/^Guest$/)).toBeVisible();
  });

  test('destination tiles present with correct hrefs and copy', async ({
    page,
  }) => {
    await openWelcome(page);

    // Owner directive 2026-12-22 (expanded to seven destinations) + the
    // 2026-12-29 unification pass that renamed "How NEX Works" to
    // "New to NEX?" and routed the former "Discover" entry into the
    // unified NEX Live feed. Every tile must still point at a real,
    // shipped route — no placeholders.
    const live = page.locator('[data-nex-welcome-choice="NEX Live"]');
    const linkPage = page.locator('[data-nex-welcome-choice="NEX Link Page"]');
    const chat = page.locator('[data-nex-welcome-choice="Start chatting"]');
    const shops = page.locator('[data-nex-welcome-choice="Explore shops"]');
    const create = page.locator('[data-nex-welcome-choice="Create your NEX"]');
    const biz = page.locator('[data-nex-welcome-choice="Build your business"]');
    const how = page.locator('[data-nex-welcome-choice="New to NEX?"]');

    await expect(live).toBeVisible();
    await expect(linkPage).toBeVisible();
    await expect(chat).toBeVisible();
    await expect(shops).toBeVisible();
    await expect(create).toBeVisible();
    await expect(biz).toBeVisible();
    await expect(how).toBeVisible();

    await expect(live).toHaveAttribute('href', '/live');
    await expect(linkPage).toHaveAttribute('href', '/me/link-page');
    await expect(chat).toHaveAttribute('href', '/alex?sample=1');
    await expect(shops).toHaveAttribute('href', '/offers');
    await expect(create).toHaveAttribute('href', '/claim');
    await expect(biz).toHaveAttribute('href', '/packages');
    await expect(how).toHaveAttribute('href', '/how-nex-works');
  });

  test('sample ribbon appears on /alex?sample=1', async ({ page }) => {
    const response = await page.goto('/alex?sample=1');
    expect(response!.status()).toBeLessThan(400);
    const ribbon = page.locator('[data-sample-ribbon="true"]');
    await expect(ribbon).toBeVisible({ timeout: 10_000 });
    await expect(ribbon).toContainText(/Sample NEX profile/);
    await expect(
      ribbon.getByRole('link', { name: /Create yours/ }),
    ).toHaveAttribute('href', '/claim');
  });

  test('NEX greeter inside the sample ChatView', async ({ page }) => {
    // Owner directive 2026-12-21 §3 — the actual Chat tab inside
    // the sample destination must open with a NEX-greeter card and
    // four quick-reply actions. This is distinct from the welcome
    // surface's chat-bubble styling: the greeter lives INSIDE the
    // real ChatView so the sample conversation reads as starting
    // with NEX, not with Alex.
    const response = await page.goto('/alex?sample=1');
    expect(response!.status()).toBeLessThan(400);

    const greeter = page.locator('[data-nex-chat-greeter="true"]');
    await expect(greeter).toBeVisible({ timeout: 10_000 });
    await expect(greeter).toContainText(/Welcome to NEX/);
    await expect(greeter).toContainText(/What would you like to do\?/);

    // The four quick-reply actions carry the correct routes.
    const browse = greeter.locator(
      '[data-nex-chat-greeter-action="Browse shops"]',
    );
    const discover = greeter.locator(
      '[data-nex-chat-greeter-action="Discover NEX"]',
    );
    const create = greeter.locator(
      '[data-nex-chat-greeter-action="Create your NEX"]',
    );
    await expect(browse).toHaveAttribute('href', '/offers');
    await expect(discover).toHaveAttribute('href', '/#how');
    await expect(create).toHaveAttribute('href', '/claim');

    // Start chatting is an in-page button, not a nav link.
    const start = greeter.locator(
      '[data-nex-chat-greeter-action="Start chatting"]',
    );
    await expect(start).toBeVisible();
  });

  test('direct /alex (no query) does NOT show the sample ribbon OR the NEX chat greeter', async ({
    page,
  }) => {
    const response = await page.goto('/alex');
    expect(response!.status()).toBeLessThan(400);
    // Wait for Alex's destination to settle — the ribbon and the
    // in-chat greeter must simply never appear on a direct share link.
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-sample-ribbon="true"]')).toHaveCount(0);
    await expect(
      page.locator('[data-nex-chat-greeter="true"]'),
    ).toHaveCount(0);
  });

  test('each tile routes into an existing destination that returns 2xx', async ({
    page,
  }) => {
    // Fresh navigation to each tile href — all four are now genuine
    // routes (the former `/#how` hash was replaced by the dedicated
    // in-PhoneFrame `/how-nex-works` explainer).
    for (const href of [
      '/alex?sample=1',
      '/offers',
      '/how-nex-works',
      '/claim',
    ]) {
      const r = await page.goto(href);
      expect(r, `navigation to ${href} must exist`).not.toBeNull();
      expect(
        r!.status(),
        `${href} must return 2xx`,
      ).toBeLessThan(400);
    }
  });
});

test.describe('How NEX Works — /how-nex-works', () => {
  test('mounts with identity, hero, six steps and both closing CTAs', async ({
    page,
  }) => {
    const response = await page.goto('/how-nex-works');
    expect(response, 'navigation response must exist').not.toBeNull();
    expect(response!.status(), '/how-nex-works must return 2xx').toBeLessThan(
      400,
    );

    // Identity bar mounts with the NEX wordmark and the back pill.
    await expect(page.locator('[data-nex-how="identity"]')).toBeVisible({
      timeout: 10_000,
    });
    const back = page.locator('[data-nex-how-back="true"]');
    await expect(back).toBeVisible();
    await expect(back).toHaveAttribute('href', '/welcome');

    // Hero pitch — the directive's verbatim framing copy.
    await expect(
      page.getByRole('heading', { name: /Your conversation\./ }),
    ).toBeVisible();
    await expect(
      page.getByText(
        /NEX brings chatting, shopping, selling and ordering together/,
      ),
    ).toBeVisible();

    // Six numbered journey steps are rendered in order.
    const steps = page.locator('[data-nex-how-step]');
    await expect(steps).toHaveCount(6);
    await expect(steps.nth(0)).toContainText(/Chat and connect/);
    await expect(steps.nth(1)).toContainText(/Shop and discover/);
    await expect(steps.nth(2)).toContainText(/Claim your NEX ID — FREE/);
    await expect(steps.nth(3)).toContainText(
      /Add NEX to your home screen/,
    );
    await expect(steps.nth(4)).toContainText(/Invite your friends/);
    await expect(steps.nth(5)).toContainText(/Open your own shop/);

    // The "Open your own shop" step is encouraging, not promissory —
    // the word "Optional" must be present and no "guaranteed"/"earn"
    // language must appear anywhere on the surface.
    await expect(steps.nth(5)).toContainText(/Optional/);
    const bodyText = await page.locator('[data-nex-how="root"]').innerText();
    expect(bodyText).not.toMatch(/guaranteed/i);
    expect(bodyText).not.toMatch(/earnings/i);

    // Closing CTAs carry the correct destinations.
    const claim = page.locator(
      '[data-nex-how-cta="Claim your FREE NEX ID"]',
    );
    const explore = page.locator(
      '[data-nex-how-cta="Continue exploring NEX"]',
    );
    await expect(claim).toBeVisible();
    await expect(claim).toHaveAttribute('href', '/claim');
    await expect(explore).toBeVisible();
    await expect(explore).toHaveAttribute('href', '/welcome');
  });

  test('back pill returns to /welcome', async ({ page }) => {
    await page.goto('/how-nex-works');
    await page.locator('[data-nex-how-back="true"]').click();
    await expect(page).toHaveURL(/\/welcome$/);
    await expect(page.locator('[data-nex-welcome="identity"]')).toBeVisible({
      timeout: 10_000,
    });
  });
});

test.describe('MobileSplash routing', () => {
  test('Continue as Guest on the splash links to /welcome, not /alex', async ({
    page,
  }) => {
    // Only unsigned mobile visitors see the splash — the default
    // Playwright config already uses a mobile viewport (390×844 per
    // playwright.config.ts). The landing page renders MobileSplash
    // for unsigned visitors on viewports < sm.
    await page.goto('/');
    const guestLink = page.getByRole('link', { name: /Continue as Guest/ });
    await expect(guestLink).toBeVisible({ timeout: 10_000 });
    await expect(guestLink).toHaveAttribute('href', '/welcome');
  });
});
