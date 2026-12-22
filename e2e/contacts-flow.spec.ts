/**
 * NEX mutual-consent contacts — end-to-end coverage.
 *
 * Owner Stage 1 authorisation 2026-12-22: verify existing contact
 * management and deletion. No feature changes.
 *
 * Verified paths against the live dev server (same-origin, cookie-based
 * nex_sid session via getOrCreateVisitor):
 *   (a) Requester POST /api/contacts { nexId } → 'invitation_sent' and
 *       a valid invitation record is returned.
 *   (b) Requester GET /api/contacts → the recipient appears under
 *       `outgoing`; Recipient GET /api/contacts → the requester appears
 *       under `incoming`. Both parties see the same invitation id.
 *   (c) Recipient PATCH /api/contacts/requests/{id} { action: 'accept' }
 *       → 200. After accept, both parties see each other in `contacts`.
 *   (d) Requester DELETE /api/contacts?userId=... removes the
 *       relationship in both directions.
 *   (e) Reject path: a fresh pair → recipient PATCH with action:'reject'
 *       → 200 and the invitation does NOT appear in either party's
 *       accepted `contacts` list.
 *   (f) Validation / authorisation:
 *       - Non-recipient PATCH → 403 not_recipient.
 *       - PATCH on unknown invitation id → 404 not_found.
 *       - POST with malformed nexId → 400 invalid_nex_id.
 *       - POST with well-formed but unknown nexId → 404 not_found.
 *       - DELETE without userId → 400 missing_userId.
 *       - Cross-origin POST / DELETE / PATCH → 403 forbidden_origin.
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

async function newSameOriginContext() {
  const ctx = await pwRequest.newContext({
    baseURL: BASE(),
    extraHTTPHeaders: { Origin: ORIGIN() },
  });
  // Warmup: establish nex_sid cookie before any POST so middleware's
  // Set-Cookie is in the jar for subsequent state-changing calls.
  const warmup = await ctx.get('/api/claim');
  expect(warmup.ok(), 'warmup GET must succeed').toBeTruthy();
  return ctx;
}

interface ClaimedIdentity {
  id: string;
  nexId: string;
  slug: string;
}

async function claimIdentity(
  ctx: Awaited<ReturnType<typeof newSameOriginContext>>,
  slugPrefix: string,
): Promise<ClaimedIdentity> {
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
  });
  expect(res.status(), await res.text()).toBe(200);
  const payload = await res.json() as { user: ClaimedIdentity };
  // Claimed users must have an NX-###### public nexId per NEX_ID_RX.
  expect(payload.user.nexId).toMatch(/^NX-\d{6}$/);
  return payload.user;
}

test.describe('Contacts — mutual consent', () => {
  test('(a,b,c,d) invite → accept → remove end-to-end', async () => {
    const requesterCtx = await newSameOriginContext();
    const recipientCtx = await newSameOriginContext();
    try {
      const requester = await claimIdentity(requesterCtx, 'req');
      const recipient = await claimIdentity(recipientCtx, 'rcp');

      // (a) requester adds recipient by their public nexId.
      const post = await requesterCtx.post('/api/contacts', {
        headers: { 'content-type': 'application/json' },
        data: { nexId: recipient.nexId },
      });
      expect(post.status(), await post.text()).toBe(200);
      const postBody = await post.json() as {
        outcome: string;
        contact: { userId: string };
        invitation: { id: string; status: string };
      };
      expect(postBody.outcome).toBe('invitation_sent');
      expect(postBody.contact.userId).toBe(recipient.id);
      expect(postBody.invitation.status).toBe('pending');
      const invitationId = postBody.invitation.id;

      // (b) both sides see the pending request in their respective lists.
      const outList = await (await requesterCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
        incoming: Array<{ invitationId: string }>;
        outgoing: Array<{ invitationId: string; userId: string }>;
      };
      expect(outList.outgoing.some((o) => o.invitationId === invitationId)).toBeTruthy();
      expect(outList.contacts.some((c) => c.userId === recipient.id)).toBeFalsy();

      const inList = await (await recipientCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
        incoming: Array<{ invitationId: string; userId: string }>;
        outgoing: Array<{ invitationId: string }>;
      };
      expect(inList.incoming.some((i) => i.invitationId === invitationId)).toBeTruthy();

      // (c) recipient accepts.
      const accept = await recipientCtx.patch(`/api/contacts/requests/${invitationId}`, {
        headers: { 'content-type': 'application/json' },
        data: { action: 'accept' },
      });
      expect(accept.status(), await accept.text()).toBe(200);

      // Both parties should now see each other in `contacts`.
      const reqListAfter = await (await requesterCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
        outgoing: Array<{ invitationId: string }>;
      };
      expect(reqListAfter.contacts.some((c) => c.userId === recipient.id)).toBeTruthy();
      expect(reqListAfter.outgoing.some((o) => o.invitationId === invitationId)).toBeFalsy();

      const rcpListAfter = await (await recipientCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
        incoming: Array<{ invitationId: string }>;
      };
      expect(rcpListAfter.contacts.some((c) => c.userId === requester.id)).toBeTruthy();
      expect(rcpListAfter.incoming.some((i) => i.invitationId === invitationId)).toBeFalsy();

      // (d) requester removes the contact — both sides lose the relationship.
      const del = await requesterCtx.delete(
        `/api/contacts?userId=${encodeURIComponent(recipient.id)}`,
      );
      expect(del.status()).toBe(200);
      const delBody = await del.json() as { removed: boolean };
      expect(delBody.removed).toBeTruthy();

      const reqListFinal = await (await requesterCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
      };
      expect(reqListFinal.contacts.some((c) => c.userId === recipient.id)).toBeFalsy();

      const rcpListFinal = await (await recipientCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
      };
      expect(rcpListFinal.contacts.some((c) => c.userId === requester.id)).toBeFalsy();
    } finally {
      await requesterCtx.dispose();
      await recipientCtx.dispose();
    }
  });

  test('(e) reject path: recipient declines → not in either accepted list', async () => {
    const requesterCtx = await newSameOriginContext();
    const recipientCtx = await newSameOriginContext();
    try {
      const requester = await claimIdentity(requesterCtx, 'req-rj');
      const recipient = await claimIdentity(recipientCtx, 'rcp-rj');

      const post = await requesterCtx.post('/api/contacts', {
        headers: { 'content-type': 'application/json' },
        data: { nexId: recipient.nexId },
      });
      const { invitation } = await post.json() as { invitation: { id: string } };

      const rej = await recipientCtx.patch(`/api/contacts/requests/${invitation.id}`, {
        headers: { 'content-type': 'application/json' },
        data: { action: 'reject' },
      });
      expect(rej.status(), await rej.text()).toBe(200);

      const reqList = await (await requesterCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
      };
      expect(reqList.contacts.some((c) => c.userId === recipient.id)).toBeFalsy();

      const rcpList = await (await recipientCtx.get('/api/contacts')).json() as {
        contacts: Array<{ userId: string }>;
        incoming: Array<{ invitationId: string }>;
      };
      expect(rcpList.contacts.some((c) => c.userId === requester.id)).toBeFalsy();
      // Rejected invitation is removed from `incoming` — the pending tray
      // reflects the decision, not a lingering request.
      expect(rcpList.incoming.some((i) => i.invitationId === invitation.id)).toBeFalsy();
    } finally {
      await requesterCtx.dispose();
      await recipientCtx.dispose();
    }
  });

  test('(f-auth) non-recipient PATCH → 403 not_recipient; unknown id → 404 not_found', async () => {
    const requesterCtx = await newSameOriginContext();
    const recipientCtx = await newSameOriginContext();
    const strangerCtx = await newSameOriginContext();
    try {
      const recipient = await claimIdentity(recipientCtx, 'auth-rcp');
      await claimIdentity(requesterCtx, 'auth-req');
      await claimIdentity(strangerCtx, 'auth-str');

      const post = await requesterCtx.post('/api/contacts', {
        headers: { 'content-type': 'application/json' },
        data: { nexId: recipient.nexId },
      });
      const { invitation } = await post.json() as { invitation: { id: string } };

      // Stranger tries to accept — must fail with 403 not_recipient.
      const forbidden = await strangerCtx.patch(`/api/contacts/requests/${invitation.id}`, {
        headers: { 'content-type': 'application/json' },
        data: { action: 'accept' },
        failOnStatusCode: false,
      });
      expect(forbidden.status()).toBe(403);
      expect(((await forbidden.json()) as { error?: string }).error).toBe('not_recipient');

      // Unknown invitation id → 404 not_found.
      const unknown = await recipientCtx.patch('/api/contacts/requests/does-not-exist-123', {
        headers: { 'content-type': 'application/json' },
        data: { action: 'accept' },
        failOnStatusCode: false,
      });
      expect(unknown.status()).toBe(404);
      expect(((await unknown.json()) as { error?: string }).error).toBe('not_found');
    } finally {
      await requesterCtx.dispose();
      await recipientCtx.dispose();
      await strangerCtx.dispose();
    }
  });

  test('(f-validation) malformed / unknown / missing params rejected', async () => {
    const ctx = await newSameOriginContext();
    try {
      await claimIdentity(ctx, 'val');

      const badNex = await ctx.post('/api/contacts', {
        headers: { 'content-type': 'application/json' },
        data: { nexId: 'not-a-nex-id' },
        failOnStatusCode: false,
      });
      expect(badNex.status()).toBe(400);
      expect(((await badNex.json()) as { error?: string }).error).toBe('invalid_nex_id');

      const unknown = await ctx.post('/api/contacts', {
        headers: { 'content-type': 'application/json' },
        data: { nexId: 'NX-999999' },
        failOnStatusCode: false,
      });
      expect(unknown.status()).toBe(404);
      expect(((await unknown.json()) as { error?: string }).error).toBe('not_found');

      const noUserId = await ctx.delete('/api/contacts', { failOnStatusCode: false });
      expect(noUserId.status()).toBe(400);
      expect(((await noUserId.json()) as { error?: string }).error).toBe('missing_userId');
    } finally {
      await ctx.dispose();
    }
  });

  test('(f-csrf) cross-origin POST / DELETE / PATCH → 403 forbidden_origin', async () => {
    const ownCtx = await newSameOriginContext();
    try {
      const ownUser = await claimIdentity(ownCtx, 'csrf');
      // Separate hostile context carries an Origin header pointing at an
      // unrelated origin so checkSameOrigin flags each request.
      const hostile = await pwRequest.newContext({
        baseURL: BASE(),
        extraHTTPHeaders: { Origin: 'https://attacker.example' },
      });
      try {
        const post = await hostile.post('/api/contacts', {
          headers: { 'content-type': 'application/json' },
          data: { nexId: ownUser.nexId },
          failOnStatusCode: false,
        });
        expect(post.status()).toBe(403);
        expect(((await post.json()) as { error?: string }).error).toBe('forbidden_origin');

        const del = await hostile.delete(
          `/api/contacts?userId=${encodeURIComponent(ownUser.id)}`,
          { failOnStatusCode: false },
        );
        expect(del.status()).toBe(403);
        expect(((await del.json()) as { error?: string }).error).toBe('forbidden_origin');

        const patch = await hostile.patch('/api/contacts/requests/anything', {
          headers: { 'content-type': 'application/json' },
          data: { action: 'accept' },
          failOnStatusCode: false,
        });
        expect(patch.status()).toBe(403);
        expect(((await patch.json()) as { error?: string }).error).toBe('forbidden_origin');
      } finally {
        await hostile.dispose();
      }
    } finally {
      await ownCtx.dispose();
    }
  });
});
