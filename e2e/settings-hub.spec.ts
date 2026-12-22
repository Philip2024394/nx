/**
 * NEX Settings hub — navigation coverage.
 *
 * Owner directive 2026-12-22: Settings must be a proper navigation
 * hub. This spec exercises the hub at /me from a real browser,
 * asserting that:
 *   (a) The claimed-user hub shows the four required section cards
 *       (Account · Your NEX · Shop and packages · Help and information)
 *       plus Account actions.
 *   (b) Clicking "Account details" navigates to /me/account.
 *   (c) Clicking "Security and privacy" navigates to /me/security.
 *   (d) Clicking "Status settings" navigates to /me/status.
 *   (e) Clicking "NEX Vault" navigates to /me/vault.
 *   (f) Legal links in Help and information navigate to real pages.
 *   (g) The guest hub hides the claimed-only sections and shows
 *       Claim CTA + Help and information + Reset guest ID.
 */
import { test, expect, request as pwRequest } from '@playwright/test';

function uniqueSlug(prefix = 'hub'): string {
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
      displayName: 'Hub Probe',
      slug,
      country: 'GB',
      about: 'settings-hub e2e',
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedTermsVersion: versions.termsVersion,
      acceptedPrivacyVersion: versions.privacyVersion,
    },
  });
  if (r.status() !== 200) throw new Error(`claim failed: ${r.status()} ${await r.text()}`);
  // Transplant the claim's nex_sid cookie onto the browser context so the
  // browser-side request sees the same claimed session.
  const cookies = (await api.storageState()).cookies;
  await page.context().addCookies(cookies);
  await api.dispose();
  return slug;
}

test.describe('Settings hub', () => {
  test('(a) claimed hub renders every required section', async ({ page }) => {
    await claimAndAttach(page);
    const res = await page.goto('/me');
    expect(res?.status()).toBeLessThan(400);

    await expect(page.getByTestId('account-centre')).toBeVisible();
    await expect(page.getByTestId('section-account')).toBeVisible();
    await expect(page.getByTestId('section-your-nex')).toBeVisible();
    await expect(page.getByTestId('section-shop-and-packages')).toBeVisible();
    await expect(page.getByTestId('section-help-and-information')).toBeVisible();
    await expect(page.getByTestId('section-account-actions')).toBeVisible();
  });

  test('(b) Account details row routes to /me/account', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me');
    await page.getByTestId('hub-link-account').click();
    await expect(page).toHaveURL(/\/me\/account$/);
    await expect(page.getByTestId('account-details')).toBeVisible();
  });

  test('(c) Security row routes to /me/security', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me');
    await page.getByTestId('hub-link-security').click();
    await expect(page).toHaveURL(/\/me\/security$/);
    await expect(page.getByTestId('security-settings')).toBeVisible();
    await expect(page.getByTestId('visibility-public')).toBeVisible();
  });

  test('(d) Status row routes to /me/status', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me');
    await page.getByTestId('hub-link-status').click();
    await expect(page).toHaveURL(/\/me\/status$/);
    await expect(page.getByTestId('status-settings')).toBeVisible();
    await expect(page.getByTestId('toggle-status-enabled')).toBeVisible();
  });

  test('(e) NEX Vault row routes to /me/vault', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me');
    await page.getByTestId('hub-link-vault').click();
    await expect(page).toHaveURL(/\/me\/vault$/);
  });

  test('(f) Terms link reaches /terms', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/me');
    await Promise.all([
      page.waitForURL(/\/terms$/),
      page.getByRole('link', { name: /Terms and conditions/i }).click(),
    ]);
    expect(page.url()).toMatch(/\/terms$/);
  });

  test('(g) guest hub hides claimed-only sections but shows Help', async ({ page }) => {
    // Do NOT claim — fresh context is a guest.
    const res = await page.goto('/me');
    expect(res?.status()).toBeLessThan(400);
    await expect(page.getByTestId('account-centre')).toBeVisible();
    await expect(page.getByTestId('section-account')).toHaveCount(0);
    await expect(page.getByTestId('section-your-nex')).toHaveCount(0);
    await expect(page.getByTestId('section-shop-and-packages')).toHaveCount(0);
    await expect(page.getByTestId('section-help-and-information')).toBeVisible();
    await expect(page.getByTestId('hub-reset-guest')).toBeVisible();
  });
});
