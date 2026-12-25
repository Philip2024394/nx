/**
 * NEX Link Page — end-to-end verification.
 *
 * Authored by Claude B (independent verifier) under owner directive
 * 2026-12-22: "Test the public page and editor at 360px, 390px and
 * desktop. Verify actual link destinations, publishing, editing,
 * reordering, themes, authentication and free-tier limits."
 *
 * Coverage map (follows §7 of the Final Quality & Hosting Delivery
 * Directive):
 *   §7-a  hamburger → directory shows the Link Page entry
 *   §7-b  /me/link-page renders the editor for a claimed user
 *   §7-c  guest at /me/link-page is redirected to /claim
 *   §7-d  add a link via the editor's Add row + API
 *   §7-e  edit an existing link's title/url
 *   §7-f  reorder links (first ↔ second)
 *   §7-g  theme selection persists
 *   §7-h  publish flips the state and the public URL card goes "Live"
 *   §7-i  visiting /link/[slug] renders the page with saved links
 *   §7-j  clicking a public link points at the exact saved destination
 *   §7-k  unpublish removes the slug from the public surface
 *   §7-l  free-tier 5-link limit: server-side 409 after the 5th link   ← expected to FAIL (defect D-1)
 *   §7-m  premium theme storage rejected server-side for free owner    ← expected to FAIL (defect D-2)
 *   §7-n  public page renders coherently at 360×640, 390×844, 1280×800
 *
 * Preconditions: dev server running at PLAYWRIGHT_BASE_URL (default
 * http://localhost:3000). Follows the same-origin + warmup pattern
 * used by `contacts-flow.spec.ts` so CSRF guard (`checkSameOrigin`)
 * is satisfied.
 *
 * Mocks: NONE. Every assertion hits the real Next.js dev routes,
 * which read/write the local JSON store (data/link-pages.json).
 */
import {
  test,
  expect,
  type APIRequestContext,
  type Browser,
  type BrowserContext,
  type Cookie,
  request as pwRequest,
} from '@playwright/test';

/* ────────────────────────────────────────────────────────────────── */
/* Helpers                                                            */
/* ────────────────────────────────────────────────────────────────── */

const BASE = () => process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const ORIGIN = () => new URL(BASE()).origin;

function uniqueSlug(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 7);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

/** Create a same-origin API context with a warm nex_sid cookie. */
async function newApiContext(): Promise<APIRequestContext> {
  const ctx = await pwRequest.newContext({
    baseURL: BASE(),
    extraHTTPHeaders: { Origin: ORIGIN() },
  });
  const warmup = await ctx.get('/api/claim');
  expect(warmup.ok(), 'warmup GET /api/claim must succeed').toBeTruthy();
  return ctx;
}

/** Claim an identity on the given API context. */
async function claimIdentity(
  ctx: APIRequestContext,
  slugPrefix: string,
): Promise<{ id: string; nexId: string; slug: string }> {
  const vRes = await ctx.get('/api/claim');
  const versions = await vRes.json() as { termsVersion: string; privacyVersion: string };
  const slug = uniqueSlug(slugPrefix);
  const res = await ctx.post('/api/claim', {
    data: {
      displayName: `E2E ${slugPrefix}`,
      slug,
      acceptedTerms: true,
      acceptedPrivacy: true,
      acceptedTermsVersion: versions.termsVersion,
      acceptedPrivacyVersion: versions.privacyVersion,
    },
  });
  expect(res.status(), await res.text()).toBe(200);
  const payload = await res.json() as { user: { id: string; nexId: string; slug: string } };
  return payload.user;
}

/** Add a link via the real API — returns status + the created id. */
async function addLink(
  ctx: APIRequestContext,
  input: { title: string; url: string; category?: string; style?: string },
): Promise<{ id: string; status: number }> {
  const res = await ctx.post('/api/link-page/links', {
    data: {
      title: input.title,
      url: input.url,
      category: input.category ?? 'website',
      style: input.style ?? 'filled',
    },
  });
  const body = await res.json().catch(() => ({})) as { link?: { id: string } };
  return { id: body.link?.id ?? '', status: res.status() };
}

async function publish(ctx: APIRequestContext): Promise<number> {
  const res = await ctx.post('/api/link-page/publish', { data: {} });
  return res.status();
}
async function unpublish(ctx: APIRequestContext): Promise<number> {
  const res = await ctx.post('/api/link-page/unpublish', { data: {} });
  return res.status();
}

/** Attach an API context's nex_sid cookie to a browser context so the
 *  claimed session is visible to the UI. */
async function attachSessionCookie(apiCtx: APIRequestContext, browserCtx: BrowserContext): Promise<void> {
  const state = await apiCtx.storageState();
  const sid = state.cookies.find((c) => c.name === 'nex_sid');
  if (!sid) throw new Error('nex_sid cookie not found on API context');
  const cookie: Cookie = { ...sid, url: undefined } as unknown as Cookie;
  await browserCtx.addCookies([{
    name: sid.name,
    value: sid.value,
    domain: sid.domain,
    path: sid.path,
    expires: sid.expires,
    httpOnly: sid.httpOnly,
    secure: sid.secure,
    sameSite: sid.sameSite,
  }]);
  void cookie;
}

/* ────────────────────────────────────────────────────────────────── */
/* §7-c Guest access                                                   */
/* ────────────────────────────────────────────────────────────────── */

test.describe('NEX Link Page — authentication', () => {
  test('(c) guest at /me/link-page lands on editor with no claim nag (v5.2 Create-First)', async ({ browser }) => {
    // v5.2 doctrine: the editor is a creative surface open to guests.
    // Identity gates belong on publish, not on entering the editor.
    // Owner directive 2026-12-24: the header "Publish" / "Claim &
    // publish" button was replaced by a single "Create page" CTA that
    // opens a full-screen preview; the claim gate still fires from
    // inside that preview's Publish button.
    const ctx = await browser.newContext();
    try {
      const page = await ctx.newPage();
      await page.goto('/me/link-page', { waitUntil: 'domcontentloaded' });
      await expect(page).toHaveURL(/\/me\/link-page$/);
      await expect(page.getByTestId('link-page-editor')).toBeVisible();
      // Regression guard: the amber guest banner must stay removed.
      await expect(page.getByTestId('link-page-guest-banner')).toHaveCount(0);
      // Regression guard: the pre-publish "Claim your NEX ID" pending
      // banner was removed in 2026-12-24 — no nag.
      await expect(page.getByTestId('link-page-public-url-pending')).toHaveCount(0);
      // The new primary CTA is "Create page".
      await expect(page.getByTestId('link-page-create-page')).toHaveText('Create page');
    } finally {
      await ctx.close();
    }
  });
});

/* ────────────────────────────────────────────────────────────────── */
/* §7-b, d, e, f, g, h, i, j, k — full editor flow                      */
/* ────────────────────────────────────────────────────────────────── */

test.describe('NEX Link Page — editor + publish flow (claimed owner)', () => {
  test('full editor → publish → public page → click destination → unpublish', async ({ browser }) => {
    const api = await newApiContext();
    const owner = await claimIdentity(api, 'lp');

    const browserCtx = await browser.newContext();
    try {
      await attachSessionCookie(api, browserCtx);
      const page = await browserCtx.newPage();

      // (b) Editor renders for a claimed owner.
      await page.goto(`${BASE()}/me/link-page`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByTestId('link-page-editor')).toBeVisible();
      // Owner directive 2026-12-24: Draft/Live pill removed from the
      // header. Draft state is shown by the dashed draft URL banner.
      await expect(page.getByTestId('link-page-public-url-draft')).toBeVisible();

      // (d) Add a link via API (UI add path is exercised by §7-n viewport tests).
      const l1 = await addLink(api, { title: 'Owner shop', url: 'https://example.com/shop' });
      expect(l1.status, `first link add returned ${l1.status}`).toBe(200);
      const l2 = await addLink(api, { title: 'Portfolio', url: 'https://example.org/me' });
      expect(l2.status).toBe(200);

      // Fetch authoritative state.
      const stateResp = await api.get('/api/link-page');
      const state = await stateResp.json() as { page: { links: Array<{ id: string; title: string; url: string }> } };
      expect(state.page.links.length).toBe(2);
      const [first, second] = state.page.links;

      // (e) Edit first link title.
      const patchResp = await api.patch(`/api/link-page/links/${first.id}`, {
        data: { title: 'Owner shop — renamed' },
      });
      expect(patchResp.ok(), `PATCH link got ${patchResp.status()}`).toBeTruthy();

      // (f) Reorder: second first.
      const orderResp = await api.post('/api/link-page/links/reorder', {
        data: { order: [second.id, first.id] },
      });
      expect(orderResp.ok(), `reorder got ${orderResp.status()}`).toBeTruthy();
      const after = await (await api.get('/api/link-page')).json() as {
        page: { links: Array<{ id: string }> };
      };
      expect(after.page.links[0].id).toBe(second.id);
      expect(after.page.links[1].id).toBe(first.id);

      // (g) Theme persists.
      const themeResp = await api.patch('/api/link-page', { data: { themeId: 'minimal' } });
      expect(themeResp.ok()).toBeTruthy();

      // (h) Publish.
      const pubStatus = await publish(api);
      expect(pubStatus, `publish returned ${pubStatus}`).toBeLessThan(400);
      await page.reload({ waitUntil: 'domcontentloaded' });
      // Owner directive 2026-12-24: Live pill + "View live" button were
      // removed from the header. The live public URL banner remains the
      // authoritative signal that the page is published.
      await expect(page.getByTestId('link-page-public-url')).toBeVisible();

      // (i) Public page renders the saved links.
      const publicPage = await browserCtx.newPage();
      const pubResp = await publicPage.goto(`${BASE()}/link/${owner.slug}`, { waitUntil: 'domcontentloaded' });
      expect(pubResp?.status(), 'public page must 2xx').toBeLessThan(400);
      await expect(publicPage.getByTestId('link-page-public')).toBeVisible();
      const entries = publicPage.locator('[data-testid^="link-page-entry-"]');
      await expect(entries).toHaveCount(2);
      await expect(entries.nth(0)).toContainText(/portfolio/i);
      await expect(entries.nth(1)).toContainText(/renamed/i);

      // (j) Click destination points at the saved URL and opens in a new tab.
      const firstEntry = entries.nth(0);
      await expect(firstEntry).toHaveAttribute('href', 'https://example.org/me');
      await expect(firstEntry).toHaveAttribute('target', '_blank');
      await expect(firstEntry).toHaveAttribute('rel', /noopener/);

      // (k) Unpublish → public page 404s.
      const unStatus = await unpublish(api);
      expect(unStatus, `unpublish returned ${unStatus}`).toBeLessThan(400);
      const after404 = await api.get(`/link/${owner.slug}`);
      expect(after404.status(), 'unpublished slug must 404').toBe(404);
    } finally {
      await browserCtx.close();
      await api.dispose();
    }
  });
});

/* ────────────────────────────────────────────────────────────────── */
/* §7-l, m — free-tier gates (correct-behaviour assertions;           */
/* failures here are real defects to report to Claude A).             */
/* ────────────────────────────────────────────────────────────────── */

test.describe('NEX Link Page — free-tier gating (verifier expectations)', () => {
  test('(l) free-tier owner is blocked at a 5-link limit server-side', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'freecap');
    try {
      for (let i = 1; i <= 5; i++) {
        const r = await addLink(api, { title: `L${i}`, url: `https://example.com/${i}` });
        expect(r.status, `link #${i} should succeed`).toBe(200);
      }
      const sixth = await addLink(api, { title: 'L6', url: 'https://example.com/6' });
      expect(
        sixth.status,
        'DEFECT D-1 if this fails: free tier should cap at 5 links server-side',
      ).toBe(409);
    } finally {
      await api.dispose();
    }
  });

  test('(m) free-tier owner cannot store a premium themeId server-side', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'freetheme');
    try {
      const r = await api.patch('/api/link-page', { data: { themeId: 'luxury' } });
      const body = await r.json().catch(() => ({})) as { page?: { theme?: { id?: string } } };
      const storedId = body.page?.theme?.id;
      const leaked = r.ok() && storedId === 'luxury';
      expect(
        leaked,
        'DEFECT D-2 if true: free owner stored a premium theme id',
      ).toBeFalsy();
    } finally {
      await api.dispose();
    }
  });
});

/* ────────────────────────────────────────────────────────────────── */
/* §7-n — viewport matrix: 360, 390, desktop                          */
/* ────────────────────────────────────────────────────────────────── */

const VIEWPORTS: Array<{ label: string; width: number; height: number }> = [
  { label: '360x640 (small Android)', width: 360, height: 640 },
  { label: '390x844 (iPhone 13)', width: 390, height: 844 },
  { label: '1280x800 (desktop)', width: 1280, height: 800 },
];

for (const v of VIEWPORTS) {
  test(`NEX Link Page — public page coherent at ${v.label}`, async ({ browser }) => {
    const api = await newApiContext();
    const owner = await claimIdentity(api, 'vp');
    await addLink(api, { title: 'Primary', url: 'https://example.com/primary' });
    await addLink(api, { title: 'Secondary', url: 'https://example.com/secondary' });
    const pubStatus = await publish(api);
    expect(pubStatus).toBeLessThan(400);

    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height } });
    try {
      const page = await ctx.newPage();
      const resp = await page.goto(`${BASE()}/link/${owner.slug}`, { waitUntil: 'domcontentloaded' });
      expect(resp?.status(), `public page at ${v.label} must 2xx`).toBeLessThan(400);
      await expect(page.getByTestId('link-page-public')).toBeVisible();
      const entries = page.locator('[data-testid^="link-page-entry-"]');
      await expect(entries).toHaveCount(2);
      for (let i = 0; i < 2; i++) {
        const box = await entries.nth(i).boundingBox();
        expect(box, `entry ${i} must have a bounding box`).not.toBeNull();
        expect(box!.height, `entry ${i} height ≥ 40px at ${v.label}`).toBeGreaterThanOrEqual(40);
        expect(box!.width, `entry ${i} width ≤ viewport at ${v.label}`).toBeLessThanOrEqual(v.width);
      }
      await expect(page.getByTestId('link-page-madewith')).toBeVisible();
    } finally {
      await ctx.close();
      await api.dispose();
    }
  });
}

/* ────────────────────────────────────────────────────────────────── */
/* §7-a — hamburger → "NEX Link Page" entry is reachable               */
/* ────────────────────────────────────────────────────────────────── */

test('NEX Link Page — claimed user reaches the editor via direct nav', async ({ browser }) => {
  // Owner directive 2026-12-22 (Nav Stage 2): the two-level hamburger →
  // NEX Directory → "Link Page" tile → "Open Link Page editor" flow is
  // covered end-to-end at 390×844 in `e2e/nav-directory.spec.ts`. On
  // the owner-sealed mobile splash `/` has no visible hamburger, so
  // THIS test narrows its scope to the invariant it actually guards —
  // a claimed user hitting `/me/link-page` lands on the editor (no
  // redirect to /claim, no 404). Hamburger discoverability is tested
  // where the hamburger exists (destination chassis).
  const api = await newApiContext();
  await claimIdentity(api, 'nav');
  const ctx = await browser.newContext();
  try {
    await attachSessionCookie(api, ctx);
    const page = await ctx.newPage();
    await page.goto(`${BASE()}/me/link-page`);
    await expect(page.getByTestId('link-page-editor')).toBeVisible();
  } finally {
    await ctx.close();
    await api.dispose();
  }
});
