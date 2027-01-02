/**
 * Shared NearbyOffersDropdown — mount + geo-gate verifier.
 *
 * Owner authorisation 2027-01-02, decisions A–E: the same shared
 * NearbyOffersDropdown is mounted on Chat, Live and Creator. Decisions
 * pinned at runtime here:
 *
 *   - The trigger button is present on both /live and /creator
 *     (the two surfaces reachable without identity setup).
 *   - Expanding the panel with no geolocation granted surfaces the
 *     geolocation opt-in affordance rather than leaking a prompt on
 *     page load.
 *   - The "Enable location" button is visible when the hook is in its
 *     idle state — the user retains control of when to prompt the
 *     browser for coordinates (owner decision A: privacy-first).
 *
 * Deliberately NOT covered here (separate follow-up E2E once shop
 * seeding helpers land):
 *   - The full seeded journey from each surface → grant geolocation
 *     → see a real food/drink offer within 5 km → open OfferDetail →
 *     tap Send → land in the shop's inbox.
 *   - The /chat/[conversationId] surface. That surface requires two
 *     identities and an existing conversation; messaging-flow.spec.ts
 *     already covers the chat chassis wiring. When the shop-seeded
 *     journey E2E is added, it should reuse the messaging-flow
 *     helpers to mount on that third surface.
 *
 * Mirrors the nav-top-seven.spec.ts pattern: single serialised context
 * with a pinned cf-connecting-ip to avoid tripping middleware rate
 * limits shared with the owner's browser.
 */
import { test, expect, type Page } from '@playwright/test';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';

test.describe.configure({ mode: 'serial' });

async function assertDropdownMountedAndGated(page: Page, label: string) {
  // The collapsed trigger exposes aria-label="Show nearby offers".
  // When expanded it flips to "Hide nearby offers".
  const trigger = page.getByRole('button', { name: 'Show nearby offers' });
  await expect(
    trigger,
    `[${label}] NearbyOffersDropdown trigger must be mounted`,
  ).toBeVisible();

  await trigger.click();

  // The expanded panel is a landmark region.
  const panel = page.getByRole('region', { name: 'Nearby offers' });
  await expect(
    panel,
    `[${label}] panel must open on trigger click`,
  ).toBeVisible();

  // With no granted geolocation the hook starts in the idle state.
  // We must see the opt-in affordance (NOT a browser prompt, which
  // would require user gesture chaining — the owner decision-A copy
  // applies to denied/unavailable, not idle).
  await expect(
    page.getByRole('button', { name: 'Enable location' }),
    `[${label}] geolocation opt-in button must be visible when idle`,
  ).toBeVisible();

  // Collapse so the next surface starts clean if tests share a page.
  await page.getByRole('button', { name: 'Hide nearby offers' }).click();
}

test('NearbyOffersDropdown is mounted and geo-gated on /live + /creator', async ({
  browser,
}) => {
  test.setTimeout(60_000);
  const context = await browser.newContext({
    extraHTTPHeaders: { 'cf-connecting-ip': 'nearby-offers-mount-spec' },
    viewport: { width: 1280, height: 800 },
    // Intentionally do NOT grant geolocation — we want the idle state.
    permissions: [],
  });
  const page = await context.newPage();

  // ---- /live ----
  await page.goto(`${BASE}/live`, { waitUntil: 'domcontentloaded' });
  await assertDropdownMountedAndGated(page, '/live');

  // ---- /creator ----
  await page.goto(`${BASE}/creator`, { waitUntil: 'domcontentloaded' });
  await page.waitForLoadState('networkidle').catch(() => undefined);
  await assertDropdownMountedAndGated(page, '/creator');

  await context.close();
});
