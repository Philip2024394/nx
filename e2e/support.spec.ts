/**
 * /support — Help & Customer Support verification.
 *
 * Owner directive 2026-12-22:
 *   - Free accounts keep access to Help pages and may raise account
 *     access, security and privacy reports.
 *   - Paid categories (billing/refund/shop/packages/chat/other) are
 *     visibly gated for free users AND refused server-side.
 *   - NEX ID in the form is read-only and comes from the session; the
 *     client cannot impersonate another user.
 *   - A valid submission returns a reference — we never claim email
 *     delivery.
 *   - Mobile presentation at 390×844 must not overflow horizontally.
 *
 * Owner directive 2027-01-01 (third request — final): the "Claim your
 * NEX ID" CTA is removed from /support entirely. Guests see the same
 * FAQ / help-topic catalogue as claimed users; only the contact form
 * remains gated on a claimed identity.
 */
import { test, expect, request as pwRequest } from '@playwright/test';

function uniqueSlug(prefix = 'supp'): string {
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
      displayName: 'Support Probe',
      slug,
      country: 'GB',
      about: 'support e2e',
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

test.describe('Help & Customer Support — verification charter', () => {
  test('guests see Help content with no claim CTA and no contact form', async ({ page }) => {
    await page.goto('/support');
    // Help categories + safety notice are visible to everyone.
    await expect(page.getByTestId('support-category-list')).toBeVisible();
    await expect(page.getByTestId('support-safety-notice')).toBeVisible();
    // Contact form is gated on a claimed identity — not rendered for guests.
    await expect(page.getByTestId('support-form')).toHaveCount(0);
    // Owner directive 2027-01-01: the "Claim your NEX ID" CTA is removed.
    // Guests see the same FAQ as claimed users without any claim prompt.
    await expect(page.getByTestId('support-claim-cta')).toHaveCount(0);
  });

  test('free account: paid categories are hidden from the selector but shown as locked cards', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/support');

    // Tier notice reads "Free account" because resolveEntitlement is
    // always Free in this build.
    await expect(page.getByTestId('support-tier-notice')).toContainText(/free/i);

    // Category cards list renders every category — the paid ones carry
    // a "Paid" badge so operators see the whole catalogue honestly.
    await expect(page.getByTestId('support-category-billing')).toBeVisible();
    await expect(page.getByTestId('support-category-billing')).toContainText(/paid/i);
    await expect(page.getByTestId('support-category-account')).not.toContainText(/paid/i);

    // Form selector must only expose the two free-allowed categories.
    const options = await page.getByTestId('support-category').locator('option').allTextContents();
    expect(options.length).toBe(2);
    expect(options.join(' | ')).toMatch(/Account and NEX ID/);
    expect(options.join(' | ')).toMatch(/Security and privacy/);
  });

  test('free account cannot force a paid-only category server-side', async ({ page }) => {
    await claimAndAttach(page);
    const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
    const r = await page.request.post('/api/support', {
      headers: { 'content-type': 'application/json', Origin: new URL(base).origin },
      data: {
        email: 'probe@example.com',
        categoryId: 'billing', // paid-only — must be refused
        description: 'This is a probe description well above ten characters.',
      },
    });
    expect(r.status()).toBe(403);
    const body = await r.json() as { error: string; tier: string };
    expect(body.error).toBe('category_not_allowed_for_tier');
    expect(body.tier).toBe('free');
  });

  test('NEX ID is auto-populated and read-only', async ({ page }) => {
    const slug = await claimAndAttach(page);
    await page.goto('/support');
    const field = page.getByTestId('support-nexid');
    await expect(field).toBeVisible();
    await expect(field).toHaveAttribute('readonly', '');
    // The server-set identity contains the slug we just claimed.
    await expect(field).toHaveValue(new RegExp(slug));
  });

  test('invalid email keeps submit disabled', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/support');
    await page.getByTestId('support-email').fill('not-an-email');
    await page.getByTestId('support-description').fill('I need help with signing into my account.');
    await expect(page.getByTestId('support-submit')).toBeDisabled();
    // Fix the email → submit becomes enabled.
    await page.getByTestId('support-email').fill('me@example.com');
    await expect(page.getByTestId('support-submit')).toBeEnabled();
  });

  test('bad transaction reference is flagged and keeps submit disabled', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/support');
    await page.getByTestId('support-email').fill('me@example.com');
    await page.getByTestId('support-description').fill('A valid-looking description for this probe case.');
    await page.getByTestId('support-txnref').fill('bogus-ref');
    await expect(page.getByTestId('support-submit')).toBeDisabled();
    // Clearing the field (optional) re-enables submit.
    await page.getByTestId('support-txnref').fill('');
    await expect(page.getByTestId('support-submit')).toBeEnabled();
  });

  test('successful submission returns a reference + success banner', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/support');
    await page.getByTestId('support-email').fill('probe-success@example.com');
    await page.getByTestId('support-category').selectOption('account');
    await page.getByTestId('support-description').fill('I cannot access my account after a device change.');
    await page.getByTestId('support-submit').click();
    await expect(page.getByTestId('support-success')).toBeVisible();
    const ref = await page.getByTestId('support-reference').textContent();
    expect(ref ?? '').toMatch(/^NXSUP-\d{8}-[A-Z2-9]{6}$/);
  });

  test('cross-origin POST is refused', async ({ page }) => {
    await claimAndAttach(page);
    // Send without the Origin header → same-origin check refuses.
    const r = await page.request.post('/api/support', {
      headers: { 'content-type': 'application/json' },
      data: {
        email: 'me@example.com',
        categoryId: 'account',
        description: 'A sufficiently long description for the probe.',
      },
    });
    expect(r.status()).toBe(403);
  });

  test('safety notice is visible to every visitor', async ({ page }) => {
    // Guest
    await page.goto('/support');
    await expect(page.getByTestId('support-safety-notice')).toContainText(/password|PIN/i);
    await expect(page.getByTestId('support-safety-notice')).toContainText(/card numbers/i);
  });

  test('mobile 390×844 renders without horizontal overflow', async ({ page }) => {
    await claimAndAttach(page);
    await page.goto('/support');
    const { scrollW, clientW } = await page.evaluate(() => ({
      scrollW: document.documentElement.scrollWidth,
      clientW: document.documentElement.clientWidth,
    }));
    expect(scrollW).toBeLessThanOrEqual(clientW + 1);
    await expect(page.getByTestId('support-form')).toBeVisible();
    await expect(page.getByTestId('support-category-list')).toBeVisible();
  });
});
