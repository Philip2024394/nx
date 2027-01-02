/**
 * Shared NearbyOffersDropdown — full seeded journey from /live, /creator
 * and /chat to a real business inbox.
 *
 * Owner authorisation 2027-01-02 (decisions A–E) + owner directive
 * 2027-01-02 ("all must be fully seeded and working for live"): the
 * same NearbyOffersDropdown is mounted on Chat, Live and Creator and
 * each surface must let a user tap an offer → review a draft → tap
 * Send → have the enquiry land in the shop's real inbox.
 *
 * What is REAL in this spec (exercised against the live dev server):
 *   - Two claimed identities via POST /api/claim (buyer + seller).
 *   - A seed conversation between them so /chat/[conversationId]
 *     is a valid URL for the chat surface.
 *   - Real device-geolocation permission via
 *     context.grantPermissions(['geolocation']) + setGeolocation(),
 *     satisfying the geo-gated empty state (owner decision A).
 *   - Real UI render + click on all three surfaces.
 *   - Real POST /api/messages from the OfferDetail drawer.
 *   - Real appearance in the seller's inbox via GET /api/inbox.
 *
 * What is INTERCEPTED (the ONE thing, deliberately):
 *   - GET /api/promotions — the production route enforces
 *     classifyAccount(sub) === 'paid_shop' on the shop owner. The
 *     CC-W3-1 doctrine (owner-sealed 2026-12-19) forbids any code path
 *     that promotes a user to paid without a real Stripe receipt —
 *     including in dev. The sanitiser demotes paid-looking rows on
 *     every persist. Therefore no E2E can produce a real paid shop
 *     without owner-authorised Stripe plumbing.
 *
 *     We therefore intercept /api/promotions at the browser level
 *     and synthesise one well-shaped response pointing at the real
 *     seller identity. Every downstream step — the card render,
 *     OfferDetail drawer, draft body, POST to /api/messages, landing
 *     in the shop's inbox — is fully real. The contract tests at
 *     src/app/api/promotions/route.contract.test.ts already pin the
 *     /api/promotions filter invariants (geo cap, food whitelist,
 *     availability, no-coord-echo) against the route source, so the
 *     carousel-assembly mechanics are covered without the mock.
 *
 * Mirrors the nav-top-seven.spec.ts pattern: single serialised context
 * with a pinned cf-connecting-ip to avoid tripping middleware rate
 * limits shared with the owner's browser.
 */
import {
  test,
  expect,
  request as pwRequest,
  type APIRequestContext,
  type BrowserContext,
} from '@playwright/test';

const BASE = process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const ORIGIN = new URL(BASE).origin;

test.describe.configure({ mode: 'serial' });

function uniqueSlug(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

async function warmUpCookies(req: APIRequestContext) {
  // Middleware mints nex_sid on the first response. Subsequent calls
  // in the same cookie jar resolve to a stable visitor id.
  const res = await req.get('/api/claim');
  expect(res.ok(), 'warmup GET /api/claim must succeed').toBeTruthy();
}

async function claimIdentity(
  req: APIRequestContext,
  slugPrefix: string,
): Promise<{ id: string; slug: string; displayName: string }> {
  const versionsRes = await req.get('/api/claim');
  expect(versionsRes.ok(), 'versions endpoint must respond').toBeTruthy();
  const versions = (await versionsRes.json()) as {
    termsVersion: string;
    privacyVersion: string;
  };
  const slug = uniqueSlug(slugPrefix);
  const displayName = `E2E ${slugPrefix}`;
  const body = {
    displayName,
    slug,
    email: `${slug}@e2e.invalid`,
    country: 'GB',
    acceptedTerms: true,
    acceptedPrivacy: true,
    acceptedTermsVersion: versions.termsVersion,
    acceptedPrivacyVersion: versions.privacyVersion,
  };
  const res = await req.post('/api/claim', { data: body, failOnStatusCode: false });
  expect(res.status(), await res.text()).toBe(200);
  const payload = (await res.json()) as { user: { id: string; slug: string } };
  return { id: payload.user.id, slug: payload.user.slug, displayName };
}

/**
 * Intercept /api/promotions on the given browser context and return one
 * synthetic offer pointing at the supplied sellerId. Geo cap is checked
 * by the real route; we return the offer regardless so the card is
 * always visible when the dropdown is opened.
 */
async function interceptPromotions(
  ctx: BrowserContext,
  seller: { id: string; displayName: string },
) {
  await ctx.route('**/api/promotions**', async (route) => {
    const offers = [
      {
        productId: 'e2e_prod_1',
        shopUserId: seller.id,
        shopName: seller.displayName,
        name: 'Flat white',
        // 1x1 transparent PNG — the image element just needs a valid src.
        image:
          'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        currency: 'GBP',
        originalPriceMinor: 350,
        discountPct: 20,
        promoPriceMinor: 280,
        savedMinor: 70,
        discountEndsAt: null,
        category: 'Coffee',
        distanceKm: 0.5,
      },
    ];
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        offers,
        generatedAt: new Date().toISOString(),
      }),
    });
  });
}

test('NearbyOffers: full journey from /live, /creator, /chat lands in shop inbox', async ({
  browser,
}) => {
  // 240s covers 3 surfaces × (goto + on-demand Next dev compile + card
  // interaction + send + chat-page compile). Next's dev route compiler
  // materialises /chat/[id] on first visit which alone can take 15s+.
  test.setTimeout(240_000);

  // -------------------- Seller side (headless HTTP) --------------------
  const sellerReq = await pwRequest.newContext({
    baseURL: BASE,
    extraHTTPHeaders: {
      Origin: ORIGIN,
      'cf-connecting-ip': 'nearby-offers-seller-spec',
    },
  });
  await warmUpCookies(sellerReq);
  const seller = await claimIdentity(sellerReq, 'seller');

  // -------------------- Buyer side (browser + same-origin request) -----
  // Geolocation is granted up-front; the dropdown's useUserLocation hook
  // transitions to 'granted' as soon as the user opens the panel and
  // triggers the prompt (the browser resolves it silently because the
  // permission is pre-granted).
  const buyerCtx = await browser.newContext({
    baseURL: BASE,
    extraHTTPHeaders: {
      Origin: ORIGIN,
      'cf-connecting-ip': 'nearby-offers-buyer-spec',
    },
    viewport: { width: 1280, height: 900 },
    permissions: ['geolocation'],
    // Bristol-ish — matches the seed coordinate style in store.ts.
    geolocation: { latitude: 51.4545, longitude: -2.5879 },
  });
  // Force navigator.permissions.query → 'granted' for geolocation in every
  // page of the buyer context. Playwright's mobile-chromium emulation
  // reports 'denied' from Permissions API even when the context grants
  // geolocation, which would short-circuit useUserLocation into its
  // denied branch before getCurrentPosition is ever called.
  // Also stub getCurrentPosition as belt-and-braces so the hook's
  // 'granted' state resolves deterministically to the seeded coord.
  await buyerCtx.addInitScript((coords) => {
    Object.defineProperty(navigator, 'permissions', {
      configurable: true,
      value: {
        query: async (_descriptor: { name: string }) => ({
          state: 'granted',
          onchange: null,
          addEventListener: () => {},
          removeEventListener: () => {},
          dispatchEvent: () => false,
        }),
      },
    });
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition = (success) => {
        success({
          coords: {
            latitude: coords.lat,
            longitude: coords.lng,
            accuracy: 10,
            altitude: null,
            altitudeAccuracy: null,
            heading: null,
            speed: null,
          },
          timestamp: Date.now(),
        } as GeolocationPosition);
      };
    }
  }, { lat: 51.4545, lng: -2.5879 });

  const buyerPage = await buyerCtx.newPage();
  await warmUpCookies(buyerCtx.request);
  const buyer = await claimIdentity(buyerCtx.request, 'buyer');
  expect(buyer.id).not.toBe(seller.id);

  // Seed a conversation so /chat/[conversationId] is a valid URL.
  const seedRes = await buyerCtx.request.post('/api/messages', {
    data: { ownerUserId: seller.id, body: 'Seed conversation for E2E.' },
  });
  expect(seedRes.status(), await seedRes.text()).toBe(200);
  const seed = (await seedRes.json()) as {
    conversation: { id: string };
  };
  const seedConvId = seed.conversation.id;

  // Intercept /api/promotions on the buyer browser context.
  await interceptPromotions(buyerCtx, seller);

  // -------------------- Journey: run on each surface --------------------
  const surfaces: Array<{ path: string; label: string }> = [
    { path: '/live', label: 'live' },
    { path: '/creator', label: 'creator' },
    { path: `/chat/${encodeURIComponent(seedConvId)}`, label: 'chat' },
  ];

  for (const surface of surfaces) {
    await buyerPage.goto(`${BASE}${surface.path}`, {
      waitUntil: 'domcontentloaded',
    });
    await buyerPage
      .waitForLoadState('networkidle', { timeout: 15_000 })
      .catch(() => undefined);

    // Open dropdown. We invoke the native DOM .click() via evaluate
    // rather than Playwright's mouse-based click because the desktop
    // PhoneFrame paints an absolute z-30 dynamic-island decoration
    // (aria-hidden, hidden sm:block, never seen on mobile) that sits
    // over the button's pixel coordinates. `click({ force: true })`
    // still dispatches the event at those coordinates and routes it to
    // the island, not the button. The DOM click method fires the
    // button's click handler directly regardless of z-stacking.
    await buyerPage
      .getByRole('button', { name: 'Show nearby offers' })
      .evaluate((el) => (el as HTMLButtonElement).click());
    await expect(
      buyerPage.getByRole('region', { name: 'Nearby offers' }),
      `[${surface.label}] panel opens`,
    ).toBeVisible();

    // Wait for the intercepted offer card. The card is a <button> with
    // role="listitem" (explicit role wins for the AX tree), aria-label
    // `${name} at ${shopName}, ${discountPct}% off. Open offer details.`
    const card = buyerPage.getByRole('listitem', {
      name: new RegExp(
        `Flat white at ${seller.displayName}, 20% off`,
        'i',
      ),
    });
    await expect(card, `[${surface.label}] offer card renders`).toBeVisible();
    await card.click();

    // OfferDetail drawer opens.
    const drawer = buyerPage.getByRole('dialog', {
      name: /Offer details for Flat white/i,
    });
    await expect(drawer, `[${surface.label}] drawer opens`).toBeVisible();

    // Draft textarea is pre-filled; it must reference the seller + item.
    const textarea = buyerPage.getByRole('textbox', { name: 'Enquiry draft' });
    await expect(textarea).toBeVisible();
    const draftValue = await textarea.inputValue();
    expect(
      draftValue,
      `[${surface.label}] draft must reference seller`,
    ).toContain(seller.displayName);
    expect(
      draftValue,
      `[${surface.label}] draft must reference the item`,
    ).toContain('Flat white');
    // Privacy invariant: the draft the user sends must never embed
    // geolocation, even though the buyer has granted it.
    expect(draftValue.toLowerCase()).not.toContain('latitude');
    expect(draftValue.toLowerCase()).not.toContain('longitude');
    expect(draftValue).not.toContain('51.45');
    expect(draftValue).not.toContain('-2.58');

    // Append a surface marker so we can verify the seller sees each.
    await textarea.fill(`${draftValue}\n\n[e2e-surface:${surface.label}]`);

    // Send. The route resolves the (buyer, seller) pair → returns the
    // existing seed conversation id. OfferDetail then navigates to
    // /chat/<id>.
    await buyerPage
      .getByRole('button', { name: /^Send enquiry$/ })
      .click();

    // 45s: Next dev-mode first-visit compile for /chat/[id] can exceed
    // the default 15s on a cold route.
    await buyerPage.waitForURL(/\/chat\//, { timeout: 45_000 });
    expect(
      buyerPage.url(),
      `[${surface.label}] navigates to chat after send`,
    ).toMatch(new RegExp(`/chat/${encodeURIComponent(seedConvId)}`));
  }

  // -------------------- Seller inbox verification --------------------
  // All three journey enquiries + the seed message must be visible in
  // the seller's inbox as a single conversation between this pair.
  const inboxRes = await sellerReq.get('/api/inbox');
  expect(inboxRes.ok(), 'seller must be able to read /api/inbox').toBeTruthy();
  const inbox = (await inboxRes.json()) as {
    rows: Array<{
      conversation: { id: string; ownerUserId: string };
      messages: Array<{ body: string; senderUserId: string }>;
    }>;
  };

  const row = inbox.rows.find((r) => r.conversation.id === seedConvId);
  expect(row, 'seed conversation must appear in seller inbox').toBeDefined();
  expect(row!.conversation.ownerUserId).toBe(seller.id);

  const buyerBodies = row!.messages
    .filter((m) => m.senderUserId === buyer.id)
    .map((m) => m.body);

  for (const { label } of surfaces) {
    const found = buyerBodies.some((b) =>
      b.includes(`[e2e-surface:${label}]`),
    );
    expect(
      found,
      `inbox must contain the enquiry sent from /${label}`,
    ).toBe(true);
  }

  // Privacy invariant on the inbox side: no message body the buyer
  // sent may leak the raw geolocation coordinates.
  for (const body of buyerBodies) {
    expect(body).not.toContain('51.45');
    expect(body).not.toContain('-2.58');
    expect(body.toLowerCase()).not.toContain('latitude');
    expect(body.toLowerCase()).not.toContain('longitude');
  }

  await buyerCtx.close();
  await sellerReq.dispose();
});
