/**
 * GET /api/translator/status — authoritative translator entitlement.
 *
 * Reads `entitlement_grants` via the single resolver. Never consults
 * client state, cookies, or localStorage. This is the ONLY source the
 * client may trust when deciding whether the translator is active.
 *
 * Response shape — stable, versioned implicitly by field set:
 *   {
 *     state: 'active' | 'grace' | 'inactive',
 *     active: boolean,                 // true iff state === 'active'
 *     inGrace: boolean,                // true iff state === 'grace'
 *     graceUntil: string | null,       // ISO8601 when state === 'grace'
 *   }
 *
 * Entitlement decisions for actual translation requests MUST re-check
 * server-side at the call site; this route is a read API only and is
 * not a substitute for per-request authorisation.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { resolveEntitlementSnapshot, toTranslatorView } from '@/lib/server/entitlement-resolver';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const me = await getVisitorOrNull();
  if (!me) {
    return NextResponse.json(
      { state: 'inactive', active: false, inGrace: false, graceUntil: null },
      { status: 200 },
    );
  }
  const snap = await resolveEntitlementSnapshot(me.id);
  const v = toTranslatorView(snap);
  const g = snap.byCapability['translator'];
  const state: 'active' | 'grace' | 'inactive' = v.enabled
    ? (v.inGrace ? 'grace' : 'active')
    : 'inactive';
  return NextResponse.json({
    state,
    active: state === 'active',
    inGrace: state === 'grace',
    graceUntil: state === 'grace' ? (g?.graceUntil ?? null) : null,
  });
}
