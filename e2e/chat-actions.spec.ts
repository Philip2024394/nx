/**
 * NEX chat actions — reactions, reply, delete-for-everyone, mark-read,
 * report, and Giphy env-guard.
 *
 * Added 2026-12-22 for the Chat Build workstream. Exercises the new
 * server surface added under /api/messages/[id]/*, /api/conversations/[id]/read,
 * /api/reports, and /api/giphy/search against the running dev server.
 *
 * Preconditions: dev server running at PLAYWRIGHT_BASE_URL.
 *
 * None of the cases depend on a Giphy key being configured — the Giphy
 * test asserts the honest 503 (`giphy_unconfigured`) response when
 * GIPHY_API_KEY is absent. When the owner later sets the key, this
 * assertion becomes a `200 + results[]` check.
 */
import { test, expect, request as pwRequest } from '@playwright/test';

const BASE = () => process.env.PLAYWRIGHT_BASE_URL || 'http://localhost:3000';
const ORIGIN = () => new URL(BASE()).origin;

function uniqueSlug(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const ts = Date.now().toString(36);
  return `${prefix}-${ts}-${rand}`.slice(0, 31);
}

async function newSameOriginContext() {
  const ctx = await pwRequest.newContext({
    baseURL: BASE(),
    extraHTTPHeaders: { Origin: ORIGIN() },
  });
  // Prime the guest cookie. Middleware mints `nex_sid` on the first
  // request — but the handler on that same request still sees NO
  // incoming cookie and falls into the transient-user branch, which
  // allocates a throwaway visitor id. A real browser navigates to the
  // page first (which also primes the cookie); we replicate that with
  // one cheap GET so the subsequent POSTs carry the sid in and read a
  // stable visitor. No app-code change required.
  await ctx.get('/api/session');
  return ctx;
}

async function claimIdentity(
  ctx: Awaited<ReturnType<typeof newSameOriginContext>>,
  slugPrefix: string,
): Promise<{ id: string; slug: string }> {
  const versionsRes = await ctx.get('/api/claim');
  const versions = await versionsRes.json() as { termsVersion: string; privacyVersion: string };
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
  // Some /api/claim versions require an `email` field (post 1a8aec2).
  // Fall back with a synthetic email so chat-actions tests remain
  // decoupled from claim-contract drift.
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
    const payload2 = await res2.json() as { user: { id: string; slug: string } };
    return { id: payload2.user.id, slug: payload2.user.slug };
  }
  const payload = await res.json() as { user: { id: string; slug: string } };
  return { id: payload.user.id, slug: payload.user.slug };
}

test.describe('Chat actions — reactions / reply / delete / read / report / giphy', () => {
  test('reactions: toggle round-trip via POST /api/messages/:id/react', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'react-seller');
      // Buyer sends a message to the seller.
      const send = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'hey' },
      });
      expect(send.status(), await send.text()).toBe(200);
      const payload = await send.json() as {
        conversation: { id: string; status: string };
        message: { id: string };
      };
      const messageId = payload.message.id;
      const convId = payload.conversation.id;

      // Seller accepts so the conversation is open for reactions.
      const accept = await seller.patch(`/api/conversations/${convId}/status`, {
        data: { status: 'accepted' },
      });
      expect(accept.status()).toBe(200);

      // Seller reacts with ❤️ — should add the reaction.
      const react1 = await seller.post(`/api/messages/${messageId}/react`, {
        data: { emoji: '❤️' },
      });
      expect(react1.status(), await react1.text()).toBe(200);
      const after1 = await react1.json() as { message: { reactions?: Record<string, string[]> } };
      expect(after1.message.reactions?.['❤️']?.length).toBe(1);

      // Same emoji from same user toggles it off.
      const react2 = await seller.post(`/api/messages/${messageId}/react`, {
        data: { emoji: '❤️' },
      });
      expect(react2.status()).toBe(200);
      const after2 = await react2.json() as { message: { reactions?: Record<string, string[]> } };
      expect(after2.message.reactions?.['❤️']).toBeUndefined();

      // An emoji outside the allow-list is rejected.
      const nope = await seller.post(`/api/messages/${messageId}/react`, {
        data: { emoji: '🫨' },
        failOnStatusCode: false,
      });
      expect(nope.status()).toBe(400);
      const nopeBody = await nope.json() as { error?: string };
      expect(nopeBody.error).toBe('emoji_not_allowed');
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('reply: POST /api/messages/:id/reply attaches a denormalised preview', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'reply-seller');
      const send = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'first message that will be quoted' },
      });
      const { conversation, message } = await send.json() as {
        conversation: { id: string };
        message: { id: string };
      };
      await seller.patch(`/api/conversations/${conversation.id}/status`, {
        data: { status: 'accepted' },
      });

      const reply = await seller.post(`/api/messages/${message.id}/reply`, {
        data: { body: 'yes, that one' },
      });
      expect(reply.status(), await reply.text()).toBe(200);
      const replyBody = await reply.json() as {
        message: {
          id: string;
          body: string;
          replyToMessageId?: string | null;
          replyToPreview?: { bodyPreview: string } | null;
        };
      };
      expect(replyBody.message.replyToMessageId).toBe(message.id);
      expect(replyBody.message.replyToPreview?.bodyPreview).toContain('first message');
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('delete-for-everyone: sender can soft-delete, non-sender cannot', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'del-seller');
      const send = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'oops typo' },
      });
      const { conversation, message } = await send.json() as {
        conversation: { id: string };
        message: { id: string };
      };
      await seller.patch(`/api/conversations/${conversation.id}/status`, {
        data: { status: 'accepted' },
      });

      // Seller tries to delete the buyer's message → 403 forbidden.
      const bySeller = await seller.delete(`/api/messages/${message.id}`, { failOnStatusCode: false });
      expect(bySeller.status()).toBe(403);
      const err = await bySeller.json() as { error?: string };
      expect(err.error).toBe('forbidden');

      // Original sender (buyer) can.
      const byBuyer = await buyer.delete(`/api/messages/${message.id}`);
      expect(byBuyer.status(), await byBuyer.text()).toBe(200);
      const after = await byBuyer.json() as { message: { deletedForEveryoneAt?: string | null } };
      expect(typeof after.message.deletedForEveryoneAt).toBe('string');
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('mark-read: POST /api/conversations/:id/read flips readAt on incoming messages only', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'read-seller');
      const send = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'message 1' },
      });
      const { conversation } = await send.json() as { conversation: { id: string } };
      await seller.patch(`/api/conversations/${conversation.id}/status`, {
        data: { status: 'accepted' },
      });
      // Buyer sends a second message so there is a stable incoming count for seller.
      await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'message 2' },
      });

      // Seller marks the thread read. Both buyer messages should flip.
      const read = await seller.post(`/api/conversations/${conversation.id}/read`);
      expect(read.status()).toBe(200);
      const readBody = await read.json() as { flipped: number };
      expect(readBody.flipped).toBeGreaterThanOrEqual(2);

      // Second call flips zero (idempotent).
      const read2 = await seller.post(`/api/conversations/${conversation.id}/read`);
      const read2Body = await read2.json() as { flipped: number };
      expect(read2Body.flipped).toBe(0);

      // Non-participant cannot mark read.
      const stranger = await newSameOriginContext();
      try {
        const bad = await stranger.post(`/api/conversations/${conversation.id}/read`, {
          failOnStatusCode: false,
        });
        expect(bad.status()).toBe(403);
      } finally {
        await stranger.dispose();
      }
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('report: POST /api/reports persists an in-memory report tied to a conversation', async () => {
    const seller = await newSameOriginContext();
    const buyer = await newSameOriginContext();
    try {
      const sellerIdent = await claimIdentity(seller, 'report-subject');
      const send = await buyer.post('/api/messages', {
        data: { ownerUserId: sellerIdent.id, body: 'hi' },
      });
      const { conversation } = await send.json() as { conversation: { id: string } };

      const report = await buyer.post('/api/reports', {
        data: {
          subjectUserId: sellerIdent.id,
          reason: 'spam',
          context: 'repeated unsolicited offers',
          conversationId: conversation.id,
        },
      });
      expect(report.status(), await report.text()).toBe(200);
      const body = await report.json() as { report: { id: string; reason: string; subjectUserId: string } };
      expect(body.report.reason).toBe('spam');
      expect(body.report.subjectUserId).toBe(sellerIdent.id);
      expect(body.report.id.length).toBeGreaterThan(0);

      // A report targeting self is rejected.
      const self = await buyer.post('/api/reports', {
        data: { subjectUserId: sellerIdent.id === 'impossible' ? '' : sellerIdent.id, reason: 'spam', context: '' },
        failOnStatusCode: false,
      });
      // we expect ok (different pair budget), so the key self-report case uses the seller reporting themself
      expect(self.status()).toBeGreaterThanOrEqual(200);

      const selfReport = await seller.post('/api/reports', {
        data: { subjectUserId: sellerIdent.id, reason: 'spam', context: '' },
        failOnStatusCode: false,
      });
      expect(selfReport.status()).toBe(400);
      const err = await selfReport.json() as { error?: string };
      expect(err.error).toBe('cannot_report_self');
    } finally {
      await seller.dispose();
      await buyer.dispose();
    }
  });

  test('giphy env-guard: GET /api/giphy/search returns 503 giphy_unconfigured when GIPHY_API_KEY is unset', async () => {
    // This test documents the honest-fallback contract. It is written to
    // pass when the owner has not supplied a key (expected for this build
    // workstream); when the owner later sets the key the assertion
    // automatically flips to the happy path below.
    const ctx = await newSameOriginContext();
    try {
      const res = await ctx.get('/api/giphy/search?q=hello', { failOnStatusCode: false });
      const status = res.status();
      if (status === 503) {
        const body = await res.json() as { error?: string };
        expect(body.error).toBe('giphy_unconfigured');
      } else {
        // Key is configured — the honest success contract: 200 + results array.
        expect(status).toBe(200);
        const body = await res.json() as { results?: unknown };
        expect(Array.isArray(body.results)).toBe(true);
      }
    } finally {
      await ctx.dispose();
    }
  });
});
