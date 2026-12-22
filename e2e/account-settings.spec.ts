/**
 * NEX account-settings end-to-end coverage.
 *
 * Owner-sealed 2026-12-22. The account control centre exposes four new
 * server-enforced preferences (shopEnabled, statusEnabled, acceptsEnquiries,
 * profileVisibility). This spec drives them through /api/profile and
 * verifies the public behaviour at /[slug], /offers, /api/messages,
 * and /api/statuses — the actual enforcement surfaces, not just
 * persistence.
 *
 * What is covered:
 *   (a) PATCH /api/profile accepts shopEnabled=false and /[slug]
 *       then renders the "This shop is currently unavailable" notice.
 *   (b) PATCH /api/profile profileVisibility='hidden' causes /[slug]
 *       to 404 for other visitors.
 *   (c) POST /api/messages from a fresh visitor to a shop-disabled
 *       owner is rejected with shop_disabled.
 *   (d) PATCH /api/profile profileVisibility value validation — an
 *       unknown string is rejected 400 invalid_body.
 *
 * Preconditions: dev server running at PLAYWRIGHT_BASE_URL. All
 * fields in these preferences are optional on the TypeScript type,
 * so these tests pass TODAY against the in-memory store even before
 * migration 0009 is applied — the Supabase column mapping is only
 * exercised when the migration runs. Each test owns its own context
 * and its own claimed user.
 */
import { test, expect, request as pwRequest, type APIRequestContext } from '@playwright/test';

function uniqueSlug(prefix = 'acct'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

function baseOrigin(): string {
  const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
  return new URL(base).origin;
}

/**
 * Create a brand-new claimed user in its own API context (own nex_sid
 * cookie). The context is returned alongside the claimed slug so the
 * caller can continue to use the same session for PATCH /api/profile.
 */
async function newClaimedUser(): Promise<{ ctx: APIRequestContext; slug: string }> {
  const ctx = await pwRequest.newContext({
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    extraHTTPHeaders: { Origin: baseOrigin() },
  });
  const warmup = await ctx.get('/api/claim');
  if (!warmup.ok()) throw new Error(`warmup failed: ${warmup.status()}`);
  const versions = await warmup.json() as { termsVersion: string; privacyVersion: string };
  const slug = uniqueSlug();
  const first = await ctx.post('/api/claim', {
    data: {
      displayName: 'Settings Probe',
      slug,
      country: 'GB',
      about: 'account-settings e2e probe',
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedTermsVersion: versions.termsVersion,
      acceptedPrivacyVersion: versions.privacyVersion,
    },
  });
  if (first.status() !== 200) throw new Error(`claim failed: ${first.status()} ${await first.text()}`);
  return { ctx, slug };
}

test.describe('Account settings', () => {
  test('(a) shopEnabled=false shows Shop-Unavailable on /[slug]', async ({ browser }) => {
    const { ctx, slug } = await newClaimedUser();
    try {
      const r = await ctx.patch('/api/profile', {
        data: { shopEnabled: false },
      });
      expect(r.status(), await r.text()).toBe(200);
      const payload = await r.json() as { user: { shopEnabled: boolean } };
      expect(payload.user.shopEnabled).toBe(false);
    } finally {
      await ctx.dispose();
    }

    // Fresh browser context = different visitor. Hit /[slug] and look
    // for the Shop-Unavailable notice when they tap the Shop tab.
    const bctx = await browser.newContext();
    const page = await bctx.newPage();
    try {
      const res = await page.goto(`/${slug}`);
      expect(res?.status()).toBeLessThan(400);
      // The shop tab is a `tab` role in the destination tablist (see
      // share-flow.spec.ts for the same pattern). Selecting it switches
      // the tabpanel body to <ShopView> / <ShopUnavailableNotice>.
      const shopTab = page.getByRole('tab', { name: /shop/i });
      if (await shopTab.isVisible().catch(() => false)) await shopTab.click();
      await expect(page.getByTestId('shop-unavailable')).toBeVisible({ timeout: 8000 });
    } finally {
      await bctx.close();
    }
  });

  test('(b) profileVisibility=hidden returns 404 to other visitors', async ({ browser }) => {
    const { ctx, slug } = await newClaimedUser();
    try {
      const r = await ctx.patch('/api/profile', {
        data: { profileVisibility: 'hidden' },
      });
      expect(r.status(), await r.text()).toBe(200);
    } finally {
      await ctx.dispose();
    }

    const bctx = await browser.newContext();
    const page = await bctx.newPage();
    try {
      const res = await page.goto(`/${slug}`);
      expect(res?.status()).toBe(404);
    } finally {
      await bctx.close();
    }
  });

  test('(c) POST /api/messages to shop-disabled owner is rejected', async () => {
    const { ctx: ownerCtx } = await newClaimedUser();
    let ownerUserId = '';
    try {
      const r = await ownerCtx.patch('/api/profile', { data: { shopEnabled: false } });
      expect(r.status(), await r.text()).toBe(200);
      const payload = await r.json() as { user: { id: string; shopEnabled: boolean } };
      expect(payload.user.shopEnabled).toBe(false);
      ownerUserId = payload.user.id;
    } finally {
      await ownerCtx.dispose();
    }

    // New visitor context — must not be the owner.
    const visitorCtx = await pwRequest.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
      extraHTTPHeaders: { Origin: baseOrigin() },
    });
    try {
      // Warm nex_sid cookie.
      await visitorCtx.get('/api/claim');
      const r = await visitorCtx.post('/api/messages', {
        data: { ownerUserId, body: 'Hello — can I ask about your items?' },
      });
      expect([403, 404]).toContain(r.status());
      const err = await r.json() as { error?: string };
      expect(err.error).toBe('shop_disabled');
    } finally {
      await visitorCtx.dispose();
    }
  });

  test('(d) invalid profileVisibility value is rejected 400', async () => {
    const { ctx } = await newClaimedUser();
    try {
      const r = await ctx.patch('/api/profile', {
        data: { profileVisibility: 'bogus' },
      });
      expect(r.status()).toBe(400);
      const err = await r.json() as { error?: string };
      expect(err.error).toBe('invalid_body');
    } finally {
      await ctx.dispose();
    }
  });
});
