/**
 * POST /api/live/connect   — send a 72-hour Connect request.
 * GET  /api/live/connect?direction=incoming|outgoing[&status=pending]
 *   — list my Connect requests. Expiry sweep runs server-side first.
 *
 * Owner directive (2026-12-22):
 *   - Sending a request MUST NOT add the sender to the recipient's
 *     contacts (Principle #2).
 *   - Expires after exactly 72h; the recipient CANNOT accept after that.
 *   - Duplicate pending requests from the same sender to the same
 *     recipient are rejected — withdraw or wait first.
 *   - The recipient's chosen action (accept / decline / block) is the
 *     only trigger that creates a contact; acceptance is routed through
 *     the main contact-invitation flow at the application layer.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import {
  createConnectRequest,
  ensureLoaded,
  listConnectRequestsFor,
} from '@/lib/live/store';
import { createConnectSchema } from '@/lib/live/validation';
import { internalId } from '@/lib/ids';
import { getUser } from '@/lib/data/store';
import type { ConnectRequestStatus } from '@/lib/live/types';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import { getDemoCreator, getDemoIncomingRequestsFor } from '@/lib/live/demo/registry';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  if (!allow(`live_connect_create:${me.id}`, 20, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = createConnectSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload', details: parsed.error.flatten() }, { status: 400 });

  const recipient = await getUser(parsed.data.recipientUserId);
  if (!recipient) {
    // Demo recipients are synthetic — accept the request as a demonstration
    // outgoing-request record without persisting to the real store.
    const demoRecipient = isDemoEnabled() ? getDemoCreator(parsed.data.recipientUserId) : null;
    if (demoRecipient) {
      const now = new Date().toISOString();
      return NextResponse.json(
        {
          ok: true,
          request: {
            id: `demo_cr_out_${internalId()}`,
            senderUserId: me.id,
            recipientUserId: demoRecipient.id,
            sourcePostId: parsed.data.sourcePostId,
            message: parsed.data.message ?? null,
            status: 'pending' as ConnectRequestStatus,
            createdAt: now,
            decidedAt: null,
            expiresAt: new Date(new Date(now).getTime() + 72 * 60 * 60 * 1000).toISOString(),
          },
        },
        { status: 201 },
      );
    }
    return NextResponse.json({ error: 'recipient_not_found' }, { status: 404 });
  }
  if (recipient.state !== 'claimed') {
    return NextResponse.json({ error: 'recipient_not_found' }, { status: 404 });
  }

  const now = new Date().toISOString();
  const result = await createConnectRequest({
    id: internalId(),
    senderUserId: me.id,
    recipientUserId: recipient.id,
    sourcePostId: parsed.data.sourcePostId,
    message: parsed.data.message,
    now,
  });
  if (!result.ok) {
    const status = result.reason === 'blocked' ? 403 : 409;
    return NextResponse.json({ error: result.reason }, { status });
  }
  return NextResponse.json({ ok: true, request: result.request }, { status: 201 });
}

export async function GET(req: Request) {
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const url = new URL(req.url);
  const direction = url.searchParams.get('direction') === 'outgoing' ? 'outgoing' : 'incoming';
  const statusParam = url.searchParams.get('status') as ConnectRequestStatus | null;
  const validStatuses: ConnectRequestStatus[] = ['pending', 'accepted', 'declined', 'withdrawn', 'expired', 'blocked'];
  const status = statusParam && validStatuses.includes(statusParam) ? statusParam : undefined;
  const now = new Date().toISOString();
  const persisted = await listConnectRequestsFor(me.id, { direction, status, now });
  // Build a non-mutating view; append synthetic incoming demo requests
  // when demo mode is on so the store's returned array isn't polluted.
  const rows = [...persisted];
  if (isDemoEnabled() && direction === 'incoming') {
    const demoRows = getDemoIncomingRequestsFor(me.id, now);
    for (const r of demoRows) {
      if (status && r.status !== status) continue;
      rows.push(r);
    }
  }
  // Resolve the counterpart display info for the UI.
  const resolved = await Promise.all(
    rows.map(async (r) => {
      const otherId = direction === 'incoming' ? r.senderUserId : r.recipientUserId;
      const other = await getUser(otherId);
      const demoOther = !other && isDemoEnabled() ? getDemoCreator(otherId) : null;
      const counterpartSrc = other ?? demoOther;
      return {
        request: r,
        counterpart: counterpartSrc
          ? {
              userId: counterpartSrc.id,
              displayName: counterpartSrc.displayName,
              slug: counterpartSrc.slug,
              nexId: counterpartSrc.nexId,
              profileImage: counterpartSrc.profileImage,
              tagline: counterpartSrc.tagline ?? null,
            }
          : null,
      };
    }),
  );
  return NextResponse.json({ ok: true, direction, requests: resolved });
}
