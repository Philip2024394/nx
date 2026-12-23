/**
 * POST /api/live/connect/[id] { action: 'accept'|'decline'|'withdraw'|'block' }
 *
 * - accept   — recipient only. Creates a contact via the main-store
 *              contact-invitation accept flow (NOT by writing directly
 *              to the contact graph).
 * - decline  — recipient only. Request tombstone kept so the sender's
 *              outgoing list can show "declined".
 * - withdraw — sender only. Removes the pending request from the
 *              recipient's inbox; allows a future re-send.
 * - block    — recipient only. Rejects + records a Live-scoped block so
 *              the sender cannot re-send or comment/view the recipient's
 *              content. Does NOT affect the main-store block surface.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { decideConnectRequest, ensureLoaded, getConnectRequest, setBlock } from '@/lib/live/store';
import { decideConnectSchema } from '@/lib/live/validation';
import { addContact } from '@/lib/data/store';
import { isDemoEnabled } from '@/lib/live/demo/enabled';
import { decideDemoConnect, parseDemoConnectId } from '@/lib/live/demo/registry';

export const dynamic = 'force-dynamic';

interface Params { params: Promise<{ id: string }> }

export async function POST(req: Request, ctx: Params) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  const { id } = await ctx.params;
  if (!allow(`live_connect_decide:${me.id}`, 30, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const parsed = decideConnectSchema.safeParse(json);
  if (!parsed.success) return NextResponse.json({ error: 'invalid_payload' }, { status: 400 });

  // Demo Connect requests are synthetic — route to the in-memory decider.
  // Never touches the real contacts store on accept.
  if (isDemoEnabled() && parseDemoConnectId(id)) {
    const demoRes = decideDemoConnect(id, me.id, parsed.data.action, new Date().toISOString());
    if (!demoRes.ok) {
      const statusCode = demoRes.reason === 'forbidden' ? 403 : demoRes.reason === 'not_found' ? 404 : 409;
      return NextResponse.json({ error: demoRes.reason }, { status: statusCode });
    }
    return NextResponse.json({ ok: true, request: demoRes.request });
  }

  const result = await decideConnectRequest({
    id,
    byUserId: me.id,
    action: parsed.data.action,
    now: new Date().toISOString(),
  });
  if (!result.ok) {
    const statusCode = result.reason === 'forbidden' ? 403 : result.reason === 'not_found' ? 404 : 409;
    return NextResponse.json({ error: result.reason }, { status: statusCode });
  }

  // Post-decision side effects.
  if (parsed.data.action === 'accept') {
    // Route acceptance through the main contact-add flow so the usual
    // NEX contact rules apply (mutual consent, no silent overwrite).
    // addContact is idempotent and will not create duplicates.
    try {
      await addContact(result.request.recipientUserId, result.request.senderUserId);
      await addContact(result.request.senderUserId, result.request.recipientUserId);
    } catch (err) {
      // Non-fatal; log and continue. The request is still 'accepted'.
      // eslint-disable-next-line no-console
      console.warn('[live/connect] addContact failed after accept:', err);
    }
  } else if (parsed.data.action === 'block') {
    await setBlock(me.id, result.request.senderUserId, new Date().toISOString(), true);
  }

  return NextResponse.json({ ok: true, request: result.request });
}
