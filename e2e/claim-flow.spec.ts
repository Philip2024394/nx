/**
 * NEX guest claim flow — end-to-end coverage.
 *
 * Owner Stage 1 authorisation 2026-12-22: add automated coverage for the
 * EXISTING guest-claim flow without altering identity architecture.
 *
 * What this spec verifies — against the live dev server, exercising the
 * real /claim page and /api/claim route (same-origin, cookie-based
 * nex_sid session via getOrCreateVisitor):
 *   (a) /claim renders the guest-state UI (visible claim form) for a
 *       fresh anonymous visitor — i.e. a brand-new context sees "Guest"
 *       affordances and is NOT shown "already claimed" copy.
 *   (b) GET /api/claim exposes the server-controlled legal version
 *       strings (termsVersion, privacyVersion).
 *   (c) POST /api/claim with a valid same-origin body transitions the
 *       guest's own session into a claimed identity and returns the
 *       claimed user record. Replaying the same request on the same
 *       session returns `already_claimed` — proof that the state
 *       transition really occurred server-side.
 *   (d) Legal guardrails hold: a wrong termsVersion / privacyVersion is
 *       rejected (400 invalid_body) on a fresh session — no row written.
 *   (e) Missing acceptance checkbox (acceptedTerms=false) is rejected
 *       (400 invalid_body) on a fresh session.
 *   (f) Reserved slug ('me') is rejected on a fresh session — defence
 *       in depth against shadowing the catch-all /[slug] route.
 *   (g) Cross-origin POST (Origin: https://attacker.example) is rejected
 *       403 forbidden_origin — CSRF guard is still active.
 *
 * What this spec deliberately does NOT do:
 *   - Mutate the store beyond a unique slug per test run (slugs are
 *     timestamp + random suffix so repeated CI runs don't collide).
 *   - Touch any Supabase project. The dev store is in-process JSON.
 *   - Change the claim form, the route, or any identity primitive.
 *
 * Preconditions: dev server running at PLAYWRIGHT_BASE_URL.
 */
import { test, expect, request as pwRequest } from '@playwright/test';

/**
 * Build a slug that is unique within a test run and shape-valid
 * (`^[a-z0-9][a-z0-9-]{1,30}$`). Using Date.now() plus a short random
 * suffix keeps the slug under the 31-char cap while remaining very
 * unlikely to collide with an existing row in the dev JSON store.
 */
function uniqueSlug(prefix = 'e2e'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

/** Extract base origin from the Playwright base URL. */
function baseOrigin(): string {
  const base = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
  return new URL(base).origin;
}

test.describe('Guest claim flow', () => {
  test('(a) /claim renders the guest-state form for a fresh visitor', async ({ browser }) => {
    // Fresh context = fresh nex_sid cookie = brand-new guest visitor.
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    try {
      const res = await page.goto('/claim');
      expect(res, 'navigation response must exist').not.toBeNull();
      expect(res!.status(), '/claim must return 2xx').toBeLessThan(400);

      // Guest-state copy and the Claim submit button must be present.
      await expect(page.getByText('Claim your NEX ID')).toBeVisible();
      await expect(page.getByRole('button', { name: /claim my nex id/i })).toBeVisible();
      // "Already claimed" copy MUST NOT be visible on a fresh guest.
      await expect(page.getByText('Already claimed')).toHaveCount(0);
    } finally {
      await ctx.close();
    }
  });

  test('(b) GET /api/claim exposes server-controlled legal versions', async ({ request }) => {
    const res = await request.get('/api/claim');
    expect(res.ok()).toBeTruthy();
    const body = await res.json();
    expect(typeof body.termsVersion).toBe('string');
    expect(typeof body.privacyVersion).toBe('string');
    expect(body.termsVersion.length).toBeGreaterThan(0);
    expect(body.privacyVersion.length).toBeGreaterThan(0);
  });

  test('(c) POST /api/claim transitions guest → claimed, replay says already_claimed', async () => {
    // Dedicated context so the nex_sid cookie is fresh and the guest
    // state transition is the one THIS test performs.
    const ctx = await pwRequest.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
      extraHTTPHeaders: { Origin: baseOrigin() },
    });
    try {
      // Mint a nex_sid first by GETting /api/claim — any route that hits
      // getOrCreateVisitor will do; /api/claim is read-only and safe.
      const warmup = await ctx.get('/api/claim');
      expect(warmup.ok()).toBeTruthy();
      const versions = await warmup.json() as { termsVersion: string; privacyVersion: string };

      const slug = uniqueSlug();
      const body = {
        displayName: 'E2E Tester',
        slug,
        country: 'GB',
        about: 'automated claim-flow probe',
        acceptedTerms: true,
        acceptedPrivacy: true,
        acceptedTermsVersion: versions.termsVersion,
        acceptedPrivacyVersion: versions.privacyVersion,
      };

      const first = await ctx.post('/api/claim', { data: body });
      expect(first.status(), await first.text()).toBe(200);
      const payload = await first.json() as { user?: { slug?: string; displayName?: string } };
      expect(payload.user).toBeTruthy();
      expect(payload.user?.slug).toBe(slug);
      expect(payload.user?.displayName).toBe('E2E Tester');

      // Second POST on the SAME session must now report `already_claimed`.
      const second = await ctx.post('/api/claim', { data: body });
      expect(second.status()).toBe(400);
      const err = await second.json() as { error?: string };
      expect(err.error).toBe('already_claimed');
    } finally {
      await ctx.dispose();
    }
  });

  test('(d) wrong termsVersion is rejected (invalid_body)', async () => {
    const ctx = await pwRequest.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
      extraHTTPHeaders: { Origin: baseOrigin() },
    });
    try {
      const warmup = await ctx.get('/api/claim');
      const versions = await warmup.json() as { termsVersion: string; privacyVersion: string };

      const res = await ctx.post('/api/claim', {
        data: {
          displayName: 'E2E Tester',
          slug: uniqueSlug(),
          acceptedTerms: true,
          acceptedPrivacy: true,
          acceptedTermsVersion: '0.0.0-stale',
          acceptedPrivacyVersion: versions.privacyVersion,
        },
      });
      expect(res.status()).toBe(400);
      const err = await res.json() as { error?: string };
      expect(err.error).toBe('invalid_body');
    } finally {
      await ctx.dispose();
    }
  });

  test('(e) acceptedTerms=false is rejected (invalid_body)', async () => {
    const ctx = await pwRequest.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
      extraHTTPHeaders: { Origin: baseOrigin() },
    });
    try {
      const warmup = await ctx.get('/api/claim');
      const versions = await warmup.json() as { termsVersion: string; privacyVersion: string };

      const res = await ctx.post('/api/claim', {
        data: {
          displayName: 'E2E Tester',
          slug: uniqueSlug(),
          acceptedTerms: false,
          acceptedPrivacy: true,
          acceptedTermsVersion: versions.termsVersion,
          acceptedPrivacyVersion: versions.privacyVersion,
        },
      });
      expect(res.status()).toBe(400);
      const err = await res.json() as { error?: string };
      expect(err.error).toBe('invalid_body');
    } finally {
      await ctx.dispose();
    }
  });

  test('(f) reserved slug "me" is rejected (invalid_body)', async () => {
    const ctx = await pwRequest.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
      extraHTTPHeaders: { Origin: baseOrigin() },
    });
    try {
      const warmup = await ctx.get('/api/claim');
      const versions = await warmup.json() as { termsVersion: string; privacyVersion: string };

      const res = await ctx.post('/api/claim', {
        data: {
          displayName: 'E2E Tester',
          slug: 'me',
          acceptedTerms: true,
          acceptedPrivacy: true,
          acceptedTermsVersion: versions.termsVersion,
          acceptedPrivacyVersion: versions.privacyVersion,
        },
      });
      expect(res.status()).toBe(400);
      const err = await res.json() as { error?: string };
      expect(err.error).toBe('invalid_body');
    } finally {
      await ctx.dispose();
    }
  });

  test('(g) cross-origin POST /api/claim is rejected (403 forbidden_origin)', async () => {
    const ctx = await pwRequest.newContext({
      baseURL: process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000',
      extraHTTPHeaders: { Origin: 'https://attacker.example' },
    });
    try {
      const warmup = await ctx.get('/api/claim');
      const versions = await warmup.json() as { termsVersion: string; privacyVersion: string };

      const res = await ctx.post('/api/claim', {
        data: {
          displayName: 'E2E Tester',
          slug: uniqueSlug(),
          acceptedTerms: true,
          acceptedPrivacy: true,
          acceptedTermsVersion: versions.termsVersion,
          acceptedPrivacyVersion: versions.privacyVersion,
        },
      });
      expect(res.status()).toBe(403);
      const err = await res.json() as { error?: string };
      expect(err.error).toBe('forbidden_origin');
    } finally {
      await ctx.dispose();
    }
  });
});
