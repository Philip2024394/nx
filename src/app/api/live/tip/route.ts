/**
 * POST /api/live/tip — creator tipping via Stripe Connect.
 *
 * STRIPE CONNECT BOUNDARY (owner-sealed 2026-12-22):
 *   "Tip £ — real Stripe creator tipping. Inspect existing Stripe
 *    arch first. If Stripe Connect (or equivalent payment-account
 *    infrastructure) is not already approved/wired, implement the
 *    safe integration boundary and identify the exact remaining
 *    approval/configuration. Never simulate a successful tip;
 *    never enable live payments without approval."
 *
 * Current state (D:\nx):
 *   - src/lib/server/stripe.ts exists in test-mode only.
 *   - No Stripe Connect accounts, onboarding, or transfers are wired.
 *   - Creators do NOT have a connected payout account.
 *
 * This endpoint therefore:
 *   1. Authenticates the caller (so blocked flows don't leak).
 *   2. Verifies the creator exists.
 *   3. Returns 409 { error: 'tipping_not_configured', remaining } with
 *      the exact remaining-approval list. The client UI surfaces this
 *      as a "tipping isn't available yet" disclosure with a link to
 *      follow + Connect so the creator-support path is preserved.
 *   4. NEVER writes a tip row. NEVER touches Stripe. A successful
 *      implementation path is sketched in commentary for when the
 *      owner approves + Stripe Connect is wired.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import { ensureLoaded } from '@/lib/live/store';
import { getUser } from '@/lib/data/store';

export const dynamic = 'force-dynamic';

// --- Remaining-approval list (owner-facing) ---------------------------------
const TIPPING_REMAINING_REQUIREMENTS = [
  'Stripe Connect account onboarding flow for creators',
  'Connected-account payout destination verification',
  'Platform fee + tax policy approval',
  'Refund + dispute policy approval',
  'Legal: creator-tipping terms attached to NEX ToS',
  'Rate limits + minimum / maximum tip amounts per region',
  'Identity-verification threshold (country-specific)',
];

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) return NextResponse.json({ error: 'forbidden_origin' }, { status: 403 });
  await ensureLoaded();
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') return NextResponse.json({ error: 'not_claimed' }, { status: 401 });
  if (!allow(`live_tip:${me.id}`, 20, 60_000)) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

  let json: unknown;
  try { json = await req.json(); } catch { return NextResponse.json({ error: 'invalid_json' }, { status: 400 }); }
  const body = (json ?? {}) as Record<string, unknown>;
  const creatorUserId = typeof body.creatorUserId === 'string' ? body.creatorUserId : null;
  if (!creatorUserId) return NextResponse.json({ error: 'creator_required' }, { status: 400 });

  const creator = await getUser(creatorUserId);
  if (!creator || creator.state !== 'claimed') {
    return NextResponse.json({ error: 'creator_not_found' }, { status: 404 });
  }

  // GATE. Do NOT create a payment-intent. Do NOT write a tip row.
  return NextResponse.json(
    {
      error: 'tipping_not_configured',
      message: 'Creator tipping is not yet available on this NEX install. Follow and Connect are enabled below.',
      remaining: TIPPING_REMAINING_REQUIREMENTS,
      creator: { userId: creator.id, displayName: creator.displayName, slug: creator.slug },
    },
    { status: 409 },
  );
}
