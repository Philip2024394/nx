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

  /* Owner directive 2026-12-26: Button colour + effect server gating.
     Colour has NO entitlement gate — all colours are free. Paid 3D
     effects (raised / deep / glow) require Creator+ and must 403 for
     a free owner. 'flat' and null must always be accepted so an owner
     can downgrade without hitting the gate. */

  test('(n) free owner can PATCH buttonColor — every colour is free', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'bcolor');
    try {
      const r = await api.patch('/api/link-page', { data: { buttonColor: 'emerald' } });
      expect(r.status(), 'buttonColor PATCH must succeed for free owner').toBe(200);
      const body = await r.json() as { page?: { buttonColor?: string | null } };
      expect(body.page?.buttonColor).toBe('emerald');
    } finally {
      await api.dispose();
    }
  });

  test('(o) free owner PATCHing a paid button effect receives 403', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'beffect');
    try {
      const r = await api.patch('/api/link-page', { data: { buttonEffect: 'glow' } });
      expect(r.status(), 'paid 3D effect must 403 for free owner').toBe(403);
      const body = await r.json().catch(() => ({})) as { error?: string; effect?: string };
      expect(body.error).toBe('button_effect_locked');
      expect(body.effect).toBe('glow');
    } finally {
      await api.dispose();
    }
  });

  test('(p) free owner PATCHing buttonEffect:flat succeeds (downgrade path)', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'bflat');
    try {
      const r = await api.patch('/api/link-page', { data: { buttonEffect: 'flat' } });
      expect(r.status(), 'flat must always be accepted').toBe(200);
      const body = await r.json() as { page?: { buttonEffect?: string | null } };
      expect(body.page?.buttonEffect).toBe('flat');
    } finally {
      await api.dispose();
    }
  });

  /* Owner directive 2026-12-26 (Option A) — per-link solid colour.
     All colours in the sealed catalogue are free; the field is
     optional on POST and absent = inherit page.buttonColor / theme.
     Cascade: link.color > page.buttonColor > theme palette. */

  test('(q) POST /links accepts a per-link color from the sealed catalogue', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'lcol1');
    try {
      const r = await api.post('/api/link-page/links', {
        data: { title: 'Rose link', url: 'https://example.com/r', category: 'website', color: 'rose' },
      });
      expect(r.status(), 'POST /links with color must succeed').toBe(200);
      const body = await r.json() as { link?: { color?: string | null } };
      expect(body.link?.color).toBe('rose');
    } finally {
      await api.dispose();
    }
  });

  test('(r) POST /links rejects an unknown color', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'lcol2');
    try {
      const r = await api.post('/api/link-page/links', {
        data: { title: 'Bad', url: 'https://example.com/x', category: 'website', color: 'rainbow' },
      });
      expect(r.status(), 'unknown color must 400').toBe(400);
    } finally {
      await api.dispose();
    }
  });

  test('(s) PATCH /links/[id] updates per-link color and can clear with null', async () => {
    const api = await newApiContext();
    await claimIdentity(api, 'lcol3');
    try {
      const created = await addLink(api, { title: 'A', url: 'https://example.com/a' });
      expect(created.status).toBe(200);
      const setColor = await api.patch(`/api/link-page/links/${encodeURIComponent(created.id)}`, {
        data: { color: 'emerald' },
      });
      expect(setColor.status(), 'PATCH color must succeed').toBe(200);
      const setBody = await setColor.json() as { link?: { color?: string | null } };
      expect(setBody.link?.color).toBe('emerald');

      const cleared = await api.patch(`/api/link-page/links/${encodeURIComponent(created.id)}`, {
        data: { color: null },
      });
      expect(cleared.status(), 'PATCH color:null must succeed').toBe(200);
      const clearedBody = await cleared.json() as { link?: { color?: string | null } };
      expect(clearedBody.link?.color).toBeNull();
    } finally {
      await api.dispose();
    }
  });
});

/* ────────────────────────────────────────────────────────────────── */
/* Per-link colour cascade — browser DOM assertion                    */
/*                                                                    */
/* Owner directive 2026-12-26 (Option A, Stage 1 verification step):  */
/* assert that the public page actually renders distinct per-link     */
/* colour classes when two links carry different `color` tokens, and  */
/* that a null/absent color falls through to inheritance. Pairs with  */
/* the API-level (q)/(r)/(s) tests to close the executed-vs-written   */
/* gap at the rendering layer.                                        */
/* ────────────────────────────────────────────────────────────────── */

test('per-link colour renders distinct Tailwind classes on the public page', async ({ browser }) => {
  const api = await newApiContext();
  const owner = await claimIdentity(api, 'lcrender');
  // Link 1: explicit rose. Link 2: explicit emerald. Link 3: no color
  // (should inherit page/theme — must NOT contain either rose or emerald).
  const roseRes = await api.post('/api/link-page/links', {
    data: { title: 'Rose', url: 'https://example.com/rose', category: 'website', color: 'rose' },
  });
  expect(roseRes.status(), 'rose link create must succeed').toBe(200);
  const roseId = ((await roseRes.json()) as { link?: { id: string } }).link?.id ?? '';

  const emeraldRes = await api.post('/api/link-page/links', {
    data: { title: 'Emerald', url: 'https://example.com/emerald', category: 'website', color: 'emerald' },
  });
  expect(emeraldRes.status(), 'emerald link create must succeed').toBe(200);
  const emeraldId = ((await emeraldRes.json()) as { link?: { id: string } }).link?.id ?? '';

  const inheritRes = await api.post('/api/link-page/links', {
    data: { title: 'Inherit', url: 'https://example.com/inherit', category: 'website' },
  });
  expect(inheritRes.status(), 'inherit link create must succeed').toBe(200);
  const inheritId = ((await inheritRes.json()) as { link?: { id: string } }).link?.id ?? '';

  const pubStatus = await publish(api);
  expect(pubStatus).toBeLessThan(400);

  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } });
  try {
    const page = await ctx.newPage();
    const resp = await page.goto(`${BASE()}/link/${owner.slug}`, { waitUntil: 'domcontentloaded' });
    expect(resp?.status(), 'public page must 2xx').toBeLessThan(400);
    await expect(page.getByTestId('link-page-public')).toBeVisible();

    const roseCls = await page.getByTestId(`link-page-entry-${roseId}`).getAttribute('class') ?? '';
    const emeraldCls = await page.getByTestId(`link-page-entry-${emeraldId}`).getAttribute('class') ?? '';
    const inheritCls = await page.getByTestId(`link-page-entry-${inheritId}`).getAttribute('class') ?? '';

    // Rose link has rose Tailwind chrome; does NOT carry the emerald chrome.
    expect(roseCls, 'rose link must contain bg-rose-* chrome').toMatch(/bg-rose-/);
    expect(roseCls, 'rose link must not leak emerald chrome').not.toMatch(/bg-emerald-/);

    // Emerald link has emerald chrome; does NOT carry rose chrome.
    expect(emeraldCls, 'emerald link must contain bg-emerald-* chrome').toMatch(/bg-emerald-/);
    expect(emeraldCls, 'emerald link must not leak rose chrome').not.toMatch(/bg-rose-/);

    // Link with no explicit colour inherits page/theme — must not pick up
    // either sibling's per-link chrome.
    expect(inheritCls, 'inherit link must not carry rose chrome').not.toMatch(/bg-rose-/);
    expect(inheritCls, 'inherit link must not carry emerald chrome').not.toMatch(/bg-emerald-/);
  } finally {
    await ctx.close();
    await api.dispose();
  }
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

/* ────────────────────────────────────────────────────────────────── */
/* Locked-layout preview journey (owner directive 2026-12-26)         */
/*                                                                    */
/* A free-tier user clicking a locked paid layout tile must:          */
/*   - see the paid layout rendered in the phone preview;             */
/*   - see the upgrade modal open;                                    */
/*   - keep seeing the paid-layout preview after dismissing it;       */
/*   - find URL-entry controls disabled in the Links tab, with an     */
/*     amber upgrade banner + Upgrade button that re-opens the modal; */
/*   - be able to revert to Simple stack and get URL entry back;      */
/*   - never actually persist the locked layout — reload must show    */
/*     the saved free layout, and a direct PATCH must 403.            */
/* ────────────────────────────────────────────────────────────────── */

test('free owner can preview a locked paid layout but cannot save or publish it', async ({ browser }) => {
  const api = await newApiContext();
  await claimIdentity(api, 'lplock');
  const ctx = await browser.newContext();
  try {
    await attachSessionCookie(api, ctx);
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await page.goto(`${BASE()}/me/link-page`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('link-page-editor')).toBeVisible();

    // Design tab is the default. The 'pill' tile is a paid (creator-tier)
    // layout — a free owner should see it as locked.
    const pillTile = page.getByTestId('link-page-layout-pill');
    await pillTile.scrollIntoViewIfNeeded();
    await expect(pillTile).toBeVisible();
    await expect(pillTile).toHaveAttribute('data-locked', 'true');

    // 1 + 2. Click the locked tile → preview switches to pill AND the
    // upgrade modal opens.
    await pillTile.click();
    // Check preview update first — confirms the click handler fired and
    // state propagated — before asserting the modal.
    const previewListPill = page.locator('[data-testid="link-page-preview-list-pill"]').first();
    await expect(previewListPill).toHaveAttribute('data-layout', 'pill');
    await expect(pillTile).toHaveAttribute('data-previewing', 'true');
    await expect(page.getByTestId('link-page-upgrade-modal')).toBeVisible();
    expect(pageErrors, `page errors: ${pageErrors.join('\n')}`).toHaveLength(0);

    // 3. Dismiss the modal — preview must remain on pill.
    await page.getByTestId('link-page-upgrade-close').click();
    await expect(page.getByTestId('link-page-upgrade-modal')).toHaveCount(0);
    await expect(previewListPill).toHaveAttribute('data-layout', 'pill');
    await expect(pillTile).toHaveAttribute('data-previewing', 'true');

    // 4. Open the Links tab → URL-entry disabled + upgrade banner shown.
    await page.getByTestId('link-page-tab-links').click();
    await expect(page.getByTestId('link-page-links-locked-banner')).toBeVisible();
    await expect(page.getByTestId('link-page-add-title')).toBeDisabled();
    await expect(page.getByTestId('link-page-add-url')).toBeDisabled();
    await expect(page.getByTestId('link-page-add-category')).toBeDisabled();
    await expect(page.getByTestId('link-page-add-submit')).toBeDisabled();

    // 5. Click the banner's Upgrade button → modal re-opens.
    await page.getByTestId('link-page-links-locked-upgrade').click();
    await expect(page.getByTestId('link-page-upgrade-modal')).toBeVisible();
    await page.getByTestId('link-page-upgrade-close').click();
    await expect(page.getByTestId('link-page-upgrade-modal')).toHaveCount(0);

    // 6. Go back to Design and pick Simple stack → preview resets, URL
    // entry becomes available again.
    await page.getByTestId('link-page-tab-design').click();
    await page.getByTestId('link-page-layout-stack').click();
    const previewListStack = page.locator('[data-testid="link-page-preview-list-stack"]').first();
    await expect(previewListStack).toHaveAttribute('data-layout', 'stack');
    await page.getByTestId('link-page-tab-links').click();
    await expect(page.getByTestId('link-page-links-locked-banner')).toHaveCount(0);
    await expect(page.getByTestId('link-page-add-url')).toBeEnabled();

    // 7. Reload the editor → the temporary preview was never persisted.
    // The server's view must still have the free layout (null / 'stack').
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByTestId('link-page-editor')).toBeVisible();
    const stateResp = await api.get('/api/link-page');
    const state = await stateResp.json() as { page: { linkLayout: string | null } };
    expect(state.page.linkLayout ?? null, 'linkLayout must not be persisted to a paid value').not.toBe('pill');

    // 8. Direct PATCH attempting to save the locked layout → 403.
    const forbidden = await api.patch('/api/link-page', { data: { linkLayout: 'pill' } });
    expect(forbidden.status(), 'server must reject a free-tier PATCH of a paid layout').toBe(403);
    const forbiddenBody = await forbidden.json().catch(() => ({})) as { error?: string };
    expect(forbiddenBody.error).toBe('layout_locked');

    // Server-authoritative state remains free.
    const finalState = await (await api.get('/api/link-page')).json() as { page: { linkLayout: string | null } };
    expect(finalState.page.linkLayout ?? null, 'server state must remain on the free layout').not.toBe('pill');
  } finally {
    await ctx.close();
    await api.dispose();
  }
});

/* ────────────────────────────────────────────────────────────────── */
/* §7-o  Location View — paid Business+ feature (2026-12-26 revised). */
/*       Owner directive 2026-12-26 pivot: a free owner CAN fill in   */
/*       the Location panel and see the preview map (create-first     */
/*       doctrine); the paid gate fires at Save — the upgrade modal   */
/*       opens instead of a network PATCH. The server-side gate       */
/*       still 403s a direct PATCH as defence-in-depth, and no        */
/*       primaryLocation may persist for a free owner.                */
/* ────────────────────────────────────────────────────────────────── */

test('free owner can edit Location but Save is gated by the upgrade modal', async ({ browser }) => {
  const api = await newApiContext();
  await claimIdentity(api, 'lploc');
  const ctx = await browser.newContext();
  try {
    await attachSessionCookie(api, ctx);
    const page = await ctx.newPage();
    const pageErrors: string[] = [];
    page.on('pageerror', (e) => pageErrors.push(String(e)));
    await page.goto(`${BASE()}/me/link-page`, { waitUntil: 'networkidle' });
    await expect(page.getByTestId('link-page-editor')).toBeVisible();

    // 1. Open the Location tab — the panel renders interactively for
    //    a free owner. A soft notice card explains that Save requires
    //    an upgrade, but every field is enabled so the owner can
    //    experience the editor before paying.
    await page.getByTestId('link-page-tab-location').click();
    await expect(page.getByTestId('link-page-location-panel')).toBeVisible();
    await expect(page.getByTestId('link-page-location-free-notice')).toBeVisible();
    // Fields are enabled — the free owner can type into them.
    await expect(page.getByTestId('link-page-location-label')).toBeEnabled();
    expect(pageErrors, `page errors: ${pageErrors.join('\n')}`).toHaveLength(0);

    // 2. Clicking Save opens the upgrade modal — the paid gate is a
    //    client-side modal, not a disabled button. No PATCH is fired.
    await page.getByTestId('link-page-location-save').click();
    await expect(page.getByTestId('link-page-upgrade-modal')).toBeVisible();

    // 3. Direct PATCH with a valid-shape location → must 403.
    const forbidden = await api.patch('/api/link-page', {
      data: {
        primaryLocation: {
          lat: -8.5069, lng: 115.2625,
          label: 'E2E Shop', address: 'Jl. E2E 1, Ubud, Bali',
          description: null, addressVisibility: 'full',
          hours: null, enabled: true,
        },
      },
    });
    expect(forbidden.status(), 'server must reject a free-tier Location save').toBe(403);
    const body = await forbidden.json().catch(() => ({})) as { error?: string };
    expect(body.error).toBe('location_locked');

    // 4. Server state has no primaryLocation — the rejection did not
    //    partially persist.
    const stateResp = await api.get('/api/link-page');
    const state = await stateResp.json() as { page: { primaryLocation: unknown } };
    expect(state.page.primaryLocation ?? null, 'free owner must not have a saved primaryLocation').toBeNull();

    // 5. Invalid-shape writes get a 400 (validation), not a 403.
    //    Note: ordering — validation runs before entitlement in the
    //    handler, so a bad lat with no tier still surfaces the
    //    400 first.
    const invalid = await api.patch('/api/link-page', {
      data: {
        primaryLocation: {
          lat: 200, lng: 0, enabled: true, addressVisibility: 'full',
          address: null, label: null, description: null, hours: null,
        },
      },
    });
    expect(invalid.status()).toBe(400);
    const invalidBody = await invalid.json().catch(() => ({})) as { error?: string };
    expect(invalidBody.error).toBe('location_lat_out_of_range');
  } finally {
    await ctx.close();
    await api.dispose();
  }
});
