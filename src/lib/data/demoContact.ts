/**
 * Temporary preview-mode mock contact.
 *
 * NOT persisted — this data only exists in client memory when a page is
 * loaded with `?demo=1`. Nothing here is written to the server store,
 * Supabase, or any production database.
 *
 * Remove the preview by:
 *  - closing the tab, or
 *  - clicking the "Remove demo" link that appears in /inbox when demo
 *    mode is on, or
 *  - stripping `?demo=1` from the URL.
 */
import type { ContactRow } from '@/components/ContactsDrawer';

export const DEMO_USER_ID = 'demo-user-nova-chen';
export const DEMO_NEX_ID = 'NEX-000042';
export const DEMO_CONVERSATION_ID = 'demo-conv-nova-chen';

/**
 * Tiny inline SVG image used as the pre-seeded "photo message". A
 * self-contained data URL is enough to exercise the existing photo
 * branch in Thread (`dataUrl.startsWith('data:image/')`) without
 * shipping a binary file. Describes a warm walnut-coloured rectangle so
 * it looks vaguely like a product photo.
 */
export const DEMO_SAMPLE_PHOTO_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 200" width="320" height="200">
       <defs>
         <linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
           <stop offset="0%" stop-color="#8B5A2B"/>
           <stop offset="100%" stop-color="#5E3A1E"/>
         </linearGradient>
       </defs>
       <rect width="320" height="200" fill="url(#g)"/>
       <g fill="#FFF8EE" opacity="0.9" font-family="system-ui, sans-serif" font-size="14">
         <text x="160" y="100" text-anchor="middle" font-weight="700">DEMO PHOTO</text>
         <text x="160" y="120" text-anchor="middle" font-size="11">Walnut side table — sample image</text>
       </g>
     </svg>`
  );

/** Demo contact row rendered in the ContactsDrawer when demo mode is on. */
export function makeDemoContactRow(): ContactRow {
  return {
    userId: DEMO_USER_ID,
    nexId: DEMO_NEX_ID,
    slug: null,
    displayName: 'Nova Chen',
    state: 'claimed',
    profileImage: null,
    acceptedAt: new Date().toISOString(),
  };
}

/**
 * Demo inbox row (conversation + pre-seeded sample messages exercising
 * every message type the chat currently knows how to render):
 *
 *   1. Plain text (both directions)
 *   2. Photo attachment (data-URL SVG)
 *   3. Quote-request card (informational, no action buttons)
 *   4. Connection-request card (Accept/Reject rendered but DISABLED —
 *      invitationId is intentionally omitted so the existing card's
 *      `disabled={busy || !payload.invitationId}` guard prevents any
 *      real `/api/contacts/requests/{id}` traffic)
 *   5. Connection-status pill (center informational chip)
 *
 * `meId` is the real session user id so the Thread's bubble alignment
 * (sender === meId) and "mine" branches in the card components work
 * identically to a production conversation.
 */
export function makeDemoInboxRow(meId: string) {
  const now = Date.now();
  const iso = (offsetMs: number) => new Date(now + offsetMs).toISOString();

  const quoteBody =
    `[QUOTE_REQUEST]${JSON.stringify({ reference: 'NX-QUOTE-DEMO-001' })}\n` +
    `Walnut side table — 45 cm wide, live edge.\nDelivery to Bristol.\nBudget: flexible.`;

  // invitationId is intentionally omitted — the card renders normally
  // but the Accept/Reject buttons stay disabled, preventing any real
  // backend write while still letting the admin see the card layout.
  const connectReqBody =
    `[CONNECTION_REQUEST]${JSON.stringify({
      requesterNexId: DEMO_NEX_ID,
      requesterDisplayName: 'Nova Chen',
      expiresAt: null,
    })}\n` +
    `Hey 👋 — want to connect so we can discuss the commission?`;

  const connectStatusBody =
    `[CONNECTION_STATUS]${JSON.stringify({ state: 'accepted', at: iso(0), invitationId: 'demo-inv-noop' })}`;

  return {
    conversation: {
      id: DEMO_CONVERSATION_ID,
      ownerUserId: meId,
      visitorUserId: DEMO_USER_ID,
      status: 'accepted' as const,
      firstMessagePreview: 'Hey! Love the walnut side table on your destination page.',
      lastMessageAt: iso(-60_000),
    },
    visitor: {
      nexId: DEMO_NEX_ID,
      displayName: 'Nova Chen',
      state: 'claimed' as const,
    },
    messages: [
      { id: 'demo-m1', senderUserId: DEMO_USER_ID, body: 'Hey! Love the walnut side table on your destination page.', createdAt: iso(-900_000) },
      { id: 'demo-m2', senderUserId: meId,         body: 'Thanks Nova — the figured one with the live edge?', createdAt: iso(-840_000) },
      { id: 'demo-m3', senderUserId: DEMO_USER_ID, body: `[📷 photo]\n${DEMO_SAMPLE_PHOTO_DATA_URL}`, createdAt: iso(-780_000) },
      { id: 'demo-m4', senderUserId: DEMO_USER_ID, body: 'This is the corner it would sit in — about 45 cm wide works best.', createdAt: iso(-720_000) },
      { id: 'demo-m5', senderUserId: DEMO_USER_ID, body: quoteBody, createdAt: iso(-600_000) },
      { id: 'demo-m6', senderUserId: meId,         body: 'Got it — I can put a rough quote together today.', createdAt: iso(-540_000) },
      { id: 'demo-m7', senderUserId: DEMO_USER_ID, body: connectReqBody, createdAt: iso(-420_000) },
      { id: 'demo-m8', senderUserId: DEMO_USER_ID, body: connectStatusBody, createdAt: iso(-360_000) },
      { id: 'demo-m9', senderUserId: meId,         body: 'Perfect. I\'ll send pricing by this evening.', createdAt: iso(-60_000) },
    ],
  };
}

/**
 * Compute a demo reply to the admin's typed message. Supports slash
 * commands so the admin can exercise each message type on demand
 * without seeding more data.
 */
export function makeDemoResponder(adminBody: string, replyId: string, nowIso: string): { senderUserId: string; body: string; id: string; createdAt: string } {
  const trimmed = adminBody.trim().toLowerCase();

  if (trimmed === '/photo') {
    return {
      id: replyId,
      senderUserId: DEMO_USER_ID,
      createdAt: nowIso,
      body: `[📷 photo]\n${DEMO_SAMPLE_PHOTO_DATA_URL}`,
    };
  }

  if (trimmed === '/quote') {
    return {
      id: replyId,
      senderUserId: DEMO_USER_ID,
      createdAt: nowIso,
      body:
        `[QUOTE_REQUEST]${JSON.stringify({ reference: `NX-QUOTE-DEMO-${Math.floor(Math.random() * 900 + 100)}` })}\n` +
        `Follow-up quote request — walnut nightstand, 40 cm wide.`,
    };
  }

  if (trimmed === '/connect') {
    return {
      id: replyId,
      senderUserId: DEMO_USER_ID,
      createdAt: nowIso,
      body:
        `[CONNECTION_REQUEST]${JSON.stringify({
          requesterNexId: DEMO_NEX_ID,
          requesterDisplayName: 'Nova Chen',
          expiresAt: null,
        })}\n` +
        `(demo) Resending the connection request so you can see the card again.`,
    };
  }

  if (trimmed === '/status') {
    return {
      id: replyId,
      senderUserId: DEMO_USER_ID,
      createdAt: nowIso,
      body: `[CONNECTION_STATUS]${JSON.stringify({ state: 'accepted', at: nowIso, invitationId: 'demo-inv-noop' })}`,
    };
  }

  if (trimmed === '/help' || trimmed === '/?') {
    return {
      id: replyId,
      senderUserId: DEMO_USER_ID,
      createdAt: nowIso,
      body:
        '(demo) Slash commands you can try in this preview:\n' +
        '/photo — resend a sample photo\n' +
        '/quote — resend a quote request card\n' +
        '/connect — resend a connection-request card (buttons stay disabled in demo)\n' +
        '/status — append a connection-status pill',
    };
  }

  return {
    id: replyId,
    senderUserId: DEMO_USER_ID,
    createdAt: nowIso,
    body: '(demo) Got it — thanks! Type /help to see the demo commands.',
  };
}

export function isDemoConversationId(id: string): boolean {
  return id === DEMO_CONVERSATION_ID;
}
export function isDemoContactUserId(id: string): boolean {
  return id === DEMO_USER_ID;
}
