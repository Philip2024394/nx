/**
 * Product upload flow — end-to-end coverage.
 *
 * Owner directive 2026-12-22 — "continue until fully build and test
 * flow and link in setting for user to start their first upload
 * product to their new shop · first page of their new shop will also
 * have the shop name".
 *
 * Covers the ported product system port landed in Stage 2 of the
 * mandate: the Settings → shop → category picker → composed editor →
 * POST /api/products → public product page chain. Each assertion
 * verifies a specific invariant the owner asked for by name.
 *
 * Preconditions: dev server at PLAYWRIGHT_BASE_URL; in-memory store
 * (no DB required — the ported JSON persistence covers everything
 * exercised here). Each test owns its own claimed user so runs stay
 * independent.
 */
import { test, expect, request as pwRequest, type APIRequestContext } from '@playwright/test';

function uniqueSlug(prefix = 'shop'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

function baseOrigin(): string {
  const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
  return new URL(base).origin;
}

interface ClaimedUser {
  ctx: APIRequestContext;
  slug: string;
  displayName: string;
}

async function newClaimedUser(displayName: string): Promise<ClaimedUser> {
  const ctx = await pwRequest.newContext({
    baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
    extraHTTPHeaders: { Origin: baseOrigin() },
  });
  const warmup = await ctx.get('/api/claim');
  if (!warmup.ok()) throw new Error(`warmup failed: ${warmup.status()}`);
  const versions = (await warmup.json()) as { termsVersion: string; privacyVersion: string };
  const slug = uniqueSlug();
  const res = await ctx.post('/api/claim', {
    data: {
      displayName,
      slug,
      country: 'GB',
      about: 'product-upload e2e probe',
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedTermsVersion: versions.termsVersion,
      acceptedPrivacyVersion: versions.privacyVersion,
    },
  });
  if (res.status() !== 200) throw new Error(`claim failed: ${res.status()} ${await res.text()}`);
  return { ctx, slug, displayName };
}

test.describe('Product upload flow', () => {
  test('(1) Settings hub → My Shop row surfaces first-upload discovery on mobile + desktop', async ({ browser }) => {
    // Owner directive 2026-12-22 (option-3 reconciliation): Settings
    // remains a navigation hub, and "My Shop" is a proper HubLink row
    // carrying the first-product discovery copy ("upload products" +
    // "first 5 published listings are free"). This test verifies the
    // row on BOTH a mobile viewport (default) and a desktop viewport —
    // per the owner's "verify the link works on mobile and desktop"
    // requirement — then confirms navigation to /me/shop actually
    // succeeds (not just the href attribute).
    const user = await newClaimedUser('Shop Probe');
    const cookies = await user.ctx.storageState();
    await user.ctx.dispose();

    for (const viewport of [
      { width: 390, height: 844, label: 'mobile' },   // iPhone 13
      { width: 1280, height: 800, label: 'desktop' }, // typical laptop
    ]) {
      const bctx = await browser.newContext({ storageState: cookies, viewport });
      const page = await bctx.newPage();
      try {
        const res = await page.goto('/me');
        expect(res?.status(), `[${viewport.label}] settings status`).toBeLessThan(400);
        const row = page.getByTestId('hub-link-shop');
        await expect(row, `[${viewport.label}] row visible`).toBeVisible();
        await expect(row, `[${viewport.label}] row label`).toContainText('My Shop');
        await expect(row, `[${viewport.label}] row description`).toContainText(
          'Open your shop, upload products and manage your listings.',
        );
        await expect(row, `[${viewport.label}] row free-5 hint`).toContainText(
          'Your first 5 published listings are free.',
        );
        await expect(row, `[${viewport.label}] row href`).toHaveAttribute('href', '/me/shop');
        // Confirm the link actually navigates (not just a static href).
        await Promise.all([page.waitForURL('**/me/shop'), row.click()]);
        await expect(page.getByRole('heading', { level: 1 }), `[${viewport.label}] shop H1`).toBeVisible();
      } finally {
        await bctx.close();
      }
    }
  });

  test('(2) Shop first page shows the owner\'s shop name, not a generic title', async ({ browser }) => {
    const shopName = 'Peach & Plum Studio';
    const user = await newClaimedUser(shopName);
    const cookies = await user.ctx.storageState();
    await user.ctx.dispose();

    const bctx = await browser.newContext({ storageState: cookies });
    const page = await bctx.newPage();
    try {
      const res = await page.goto('/me/shop');
      expect(res?.status(), 'shop page status').toBeLessThan(400);
      // The shop name must appear as the page title heading.
      const heading = page.getByRole('heading', { level: 1 });
      await expect(heading).toHaveText(shopName);
      // Empty shop gets the first-upload subtitle.
      await expect(page.getByText('Upload your first product')).toBeVisible();
    } finally {
      await bctx.close();
    }
  });

  test('(3) Category picker surfaces the registered taxonomy + free-5 messaging', async ({ browser }) => {
    const user = await newClaimedUser('Taxonomy Probe');
    const cookies = await user.ctx.storageState();
    await user.ctx.dispose();

    const bctx = await browser.newContext({ storageState: cookies });
    const page = await bctx.newPage();
    try {
      const res = await page.goto('/me/shop/new/category');
      expect(res?.status(), 'category picker status').toBeLessThan(400);
      await expect(page.getByText('first 5 published listings are free')).toBeVisible();
      // At least a handful of representative registered categories should render.
      // Use exact: true because "Men's Clothing" is a substring of
      // "Women's Clothing"; without exact Playwright matches both.
      await expect(page.getByRole('link', { name: "Men's Clothing", exact: true })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Mobile Phones & Accessories' })).toBeVisible();
    } finally {
      await bctx.close();
    }
  });

  test('(4) POST /api/products with ported payload creates a listing; cap of 5 enforced on 6th', async () => {
    const user = await newClaimedUser('Cap Probe');
    try {
      // Minimal published payload exercising the ported extensions:
      // departmentId, categoryId, spec (with substrate keys), stockStatus.
      function payload(name: string) {
        return {
          name,
          description: 'E2E probe listing.',
          priceMinor: 1999,
          currency: 'GBP',
          status: 'published' as const,
          images: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='],
          departmentId: 'fashion_clothing',
          categoryId: 'mens',
          spec: {
            size: 'M',
            colour: 'Black',
            material: '100% cotton',
            __market: { scope: 'local' },
            __delivery: {},
            __identity: {},
            __wholesale: {},
            __returns: {},
            __colors: {},
          },
          stockStatus: 'in_stock',
        };
      }

      // 5 free publishes allowed.
      for (let i = 1; i <= 5; i++) {
        const r = await user.ctx.post('/api/products', { data: payload(`Probe ${i}`) });
        expect(r.status(), await r.text()).toBe(200);
      }
      // 6th must be blocked by the free-5 cap.
      const sixth = await user.ctx.post('/api/products', { data: payload('Probe 6') });
      expect(sixth.status()).toBe(402);
      const body = (await sixth.json()) as { error?: string };
      expect(body.error).toBe('allowance_exceeded');
    } finally {
      await user.ctx.dispose();
    }
  });

  test('(5) Public product page renders a scrubbed spec (admin keys stripped)', async ({ browser }) => {
    const user = await newClaimedUser('Scrub Probe');
    try {
      const create = await user.ctx.post('/api/products', {
        data: {
          name: 'Scrub test item',
          description: 'E2E scrub probe.',
          priceMinor: 500,
          currency: 'GBP',
          status: 'published' as const,
          images: ['data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII='],
          departmentId: 'fashion_clothing',
          categoryId: 'mens',
          spec: {
            size: 'L',
            colour: 'Navy',
            material: 'Wool blend',
            __wholesale: { tiers: [{ minQty: 10, priceMinor: 400 }] },
            __landed_cost: { cost: 100 },
            __competitor_research: { url: 'https://example.com' },
            __xrated_category: 'should_not_leak',
            publicField: 'ok-to-show',
          },
          stockStatus: 'in_stock',
        },
      });
      expect(create.status(), await create.text()).toBe(200);
      const { product } = (await create.json()) as { product: { id: string } };

      const bctx = await browser.newContext();
      const page = await bctx.newPage();
      try {
        const res = await page.goto(`/${user.slug}/p/${product.id}`);
        expect(res?.status()).toBeLessThan(400);
        // HTML must not leak any of the admin substrate keys.
        const html = await page.content();
        expect(html).not.toContain('__wholesale');
        expect(html).not.toContain('__landed_cost');
        expect(html).not.toContain('__competitor_research');
        expect(html).not.toContain('__xrated_category');
        expect(html).not.toContain('should_not_leak');
      } finally {
        await bctx.close();
      }
    } finally {
      await user.ctx.dispose();
    }
  });
});
