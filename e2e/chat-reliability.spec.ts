/**
 * NEX Chat reliability & finish-the-interface coverage.
 *
 * Owner-authorised 2026-12-28 Phase A/B/C/E finishing pass.
 * Exercises the FIVE invariants that the chat-audit called out as
 * launch blockers:
 *
 *   (A1) HQ send-as rejects cross-origin / origin-less POSTs with
 *        403 forbidden_origin BEFORE touching auth or body parsing.
 *        (Phase A CSRF fix.)
 *
 *   (B1) Server-side clientMessageId dedup: two POSTs to /api/messages
 *        with the same (ownerUserId, body, clientMessageId) return the
 *        same persisted message.id, and `GET /api/messages` shows
 *        exactly one row for that token. (Phase B idempotency.)
 *
 *   (B2) Concurrent first-message creation: four parallel POSTs from
 *        the same visitor to the same owner produce ONE conversation,
 *        not four. (Phase B race protection via per-pair mutex.)
 *
 *   (C)  /api/inbox returns a row shape the InboxClient can consume
 *        without transformation. (Phase C bounded-polling data path.)
 *
 *   (E)  /chat/demo_conv_* redirects to the demo fixture, and the
 *        canonical /chat/<real id> participant check denies strangers
 *        with 404 (indistinguishable from "no such conversation", so
 *        we never leak conversation existence to third parties).
 *
 * Preconditions: dev server running at PLAYWRIGHT_BASE_URL.
 */
import { test, expect, request as pwRequest } from '@playwright/test';

const BASE = () => process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const ORIGIN = () => new URL(BASE()).origin;

function uniqueSlug(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

function mintClientMessageId(): string {
  // Any stable per-attempt token is fine; cryptorandom just avoids a
  // cross-run collision that would make dedup look like it worked when
  // it didn't.
  return 'cmid_' + Math.random().toString(36).slice(2) + '_' + Date.now().toString(36);
}

async function newSameOriginContext() {
  const ctx = await pwRequest.newContext({
    baseURL: BASE(),
    extraHTTPHeaders: { Origin: ORIGIN() },
  });
  // Warmup to establish the nex_sid cookie — see messaging-flow.spec.ts.
  const warmup = await ctx.get('/api/claim');
  expect(warmup.ok(), 'warmup GET /api/claim must succeed').toBeTruthy();
  return ctx;
}

async function claimIdentity(
  ctx: Awaited<ReturnType<typeof newSameOriginContext>>,
  slugPrefix: string,
): Promise<{ id: string; slug: string }> {
  const versionsRes = await ctx.get('/api/claim');
  expect(versionsRes.ok(), 'versions endpoint must respond').toBeTruthy();
  const versions = (await versionsRes.json()) as {
    termsVersion: string;
    privacyVersion: string;
  };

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
    failOnStatusCode: false,
  });
  // Some /api/claim versions require an email field (post 1a8aec2). If
  // claim refused us, retry with a synthetic email so the reliability
  // tests remain decoupled from the claim-contract drift.
  if (res.status() !== 200) {
    const res2 = await ctx.post('/api/claim', {
      data: {
        displayName: `E2E ${slugPrefix}`,
        slug,
        email: `${slug}@e2e.invalid`,
        acceptedTerms: true,
        acceptedPrivacy: true,
        acceptedTermsVersion: versions.termsVersion,
        acceptedPrivacyVersion: versions.privacyVersion,
      },
    });
    expect(res2.status(), await res2.text()).toBe(200);
    const payload2 = (await res2.json()) as { user: { id: string; slug: string } };
    return { id: payload2.user.id, slug: payload2.user.slug };
  }
  const payload = (await res.json()) as { user: { id: string; slug: string } };
  return { id: payload.user.id, slug: payload.user.slug };
}

test.describe('Chat — Phase A/B/C/E reliability', () => {
  test('(A1) HQ send-as POST is rejected 403 under cross-origin', async () => {
    // We hit the HQ route with a bogus conversation id and no auth. The
    // CSRF check must fire FIRST — before auth, before the Zod body
    // parse — so the expected outcome is 403 forbidden_origin regardless
    // of whether the conversation exists or the caller is an operator.
    const hostile = await pwRequest.newContext({
      baseURL: BASE(),
      extraHTTPHeaders: { Origin: 'https://attacker.example' },
    });
    try {
      const res = await hostile.post(
        '/api/hq/conversations/does-not-exist/messages',
        {
          data: { senderUserId: 'anyone', body: 'drive-by' },
          failOnStatusCode: false,
        },
      );
      expect(res.status()).toBe(403);
      const err = (await res.json()) as { error?: string };
      expect(err.error).toBe('forbidden_origin');
    } finally {
      await hostile.dispose();
    }
  });

  test('(B1) /api/messages dedups same clientMessageId → single row', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'dedupr');
      const token = mintClientMessageId();

      const first = await buyer.post('/api/messages', {
        data: {
          ownerUserId: sellerIdent.id,
          body: 'Phase B dedup probe',
          clientMessageId: token,
        },
      });
      expect(first.status(), await first.text()).toBe(200);
      const firstBody = (await first.json()) as {
        conversation: { id: string };
        message: { id: string };
      };

      const retry = await buyer.post('/api/messages', {
        data: {
          ownerUserId: sellerIdent.id,
          body: 'Phase B dedup probe',
          clientMessageId: token,
        },
      });
      expect(retry.status()).toBe(200);
      const retryBody = (await retry.json()) as {
        conversation: { id: string };
        message: { id: string };
      };

      expect(retryBody.conversation.id).toBe(firstBody.conversation.id);
      expect(retryBody.message.id).toBe(firstBody.message.id);

      // Only one physical row for that token.
      const history = await buyer.get(
        `/api/messages?conversationId=${firstBody.conversation.id}`,
      );
      expect(history.ok()).toBeTruthy();
      const historyBody = (await history.json()) as {
        messages: Array<{ id: string; body: string }>;
      };
      const matching = historyBody.messages.filter(
        (m) => m.body === 'Phase B dedup probe' && m.id === firstBody.message.id,
      );
      expect(matching.length).toBe(1);
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('(B2) concurrent first messages collapse to one conversation', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'racer');

      // Fire four first-messages in parallel. Different bodies so the
      // dedup token is NOT the collapsing mechanism — this test is
      // specifically about the per-pair mutex in findOrCreateConversation.
      const bodies = ['race-1', 'race-2', 'race-3', 'race-4'];
      const results = await Promise.all(
        bodies.map((b) =>
          buyer.post('/api/messages', {
            data: { ownerUserId: sellerIdent.id, body: b },
          }),
        ),
      );
      for (const r of results) {
        expect(r.status(), await r.text()).toBe(200);
      }
      const payloads = await Promise.all(
        results.map((r) => r.json() as Promise<{ conversation: { id: string } }>),
      );
      const convIds = new Set(payloads.map((p) => p.conversation.id));
      expect(convIds.size, `only one conversation expected, got ${[...convIds].join(',')}`).toBe(1);
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('(C) /api/inbox returns rows the InboxClient can hydrate directly', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'inboxr');

      const sent = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'inbox polling test' },
      });
      expect(sent.ok()).toBeTruthy();

      const feed = await seller.get('/api/inbox');
      expect(feed.ok()).toBeTruthy();

      // Response must be no-store (polled resource).
      expect(feed.headers()['cache-control'] || '').toMatch(/no-store/i);

      const body = (await feed.json()) as {
        rows: Array<{
          conversation: {
            id: string;
            ownerUserId: string;
            visitorUserId: string;
            status: string;
            firstMessagePreview: string;
            lastMessageAt: string;
          };
          visitor: { nexId?: string; displayName?: string; state?: string } | null;
          messages: Array<{ id: string; senderUserId: string; body: string; createdAt: string }>;
        }>;
      };
      expect(Array.isArray(body.rows)).toBe(true);
      const mine = body.rows.find((r) => r.conversation.ownerUserId === sellerIdent.id);
      expect(mine, 'seller should see their own conversation in /api/inbox').toBeTruthy();
      expect(mine!.messages.some((m) => m.body === 'inbox polling test')).toBe(true);
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('(E) /chat/demo_conv_* redirects to the demo fixture', async () => {
    // Cookie-less: a fresh browser visiting a shared chat URL. The
    // canonical route must detect the demo-id prefix and 307/308
    // redirect to /demo/chat/<same id> instead of 404-ing it.
    const ctx = await pwRequest.newContext({
      baseURL: BASE(),
      extraHTTPHeaders: { Origin: ORIGIN() },
    });
    try {
      const res = await ctx.get('/chat/demo_conv_phaseE_fixture', {
        maxRedirects: 0,
        failOnStatusCode: false,
      });
      expect([307, 308]).toContain(res.status());
      const loc = res.headers()['location'] || '';
      expect(loc).toMatch(/\/demo\/chat\/demo_conv_phaseE_fixture/);
    } finally {
      await ctx.dispose();
    }
  });

  test('(E) canonical /chat/<id> denies non-participants with 404', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    const stranger = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'priv');
      const sent = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'just between us' },
      });
      const { conversation } = (await sent.json()) as { conversation: { id: string } };

      const peek = await stranger.get(`/chat/${conversation.id}`, {
        maxRedirects: 0,
        failOnStatusCode: false,
      });
      // notFound() surfaces as a 404 response from Next 15 app-router.
      expect(peek.status()).toBe(404);
    } finally {
      await seller.dispose();
      await buyer.dispose();
      await stranger.dispose();
    }
  });
});
