/**
 * /api/me/payment-accounts/[id]
 *
 * Seller-scoped update + soft-delete for a saved Payment Card.
 *
 * Owner directive 2026-12-30 — snapshot discipline: neither PATCH nor
 * DELETE mutates any `paymentCardPayload` already written into a chat
 * message. The store layer enforces this invariant (see
 * `src/lib/payment-accounts/snapshot.test.ts`).
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import {
  getPaymentAccount,
  softDeletePaymentAccount,
  updatePaymentAccount,
} from '@/lib/data/store';
import { updatePaymentAccountSchema } from '@/lib/payment-accounts/schemas';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

async function authorise(
  req: NextRequest,
  accountId: string,
): Promise<
  | { ok: true; visitorId: string }
  | { ok: false; response: NextResponse }
> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'forbidden_origin', reason: origin.reason },
        { status: 403 },
      ),
    };
  }
  const visitor = await getOrCreateVisitor();
  if (visitor.state !== 'claimed') {
    return {
      ok: false,
      response: NextResponse.json(
        { error: 'registration_required' },
        { status: 403 },
      ),
    };
  }
  if (!allow(`payment-accounts:mutate:${visitor.id}`, 40, 60_000)) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'rate_limited' }, { status: 429 }),
    };
  }
  const existing = await getPaymentAccount(accountId);
  if (!existing || existing.softDeletedAt) {
    return {
      ok: false,
      response: NextResponse.json({ error: 'not_found' }, { status: 404 }),
    };
  }
  if (existing.ownerUserId !== visitor.id) {
    // Deliberately return not_found rather than forbidden so we do not
    // leak the existence of another seller's account id.
    return {
      ok: false,
      response: NextResponse.json({ error: 'not_found' }, { status: 404 }),
    };
  }
  return { ok: true, visitorId: visitor.id };
}

export async function PATCH(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params;
  const auth = await authorise(req, id);
  if (!auth.ok) return auth.response;

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = updatePaymentAccountSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }
  const next = await updatePaymentAccount(id, parsed.data);
  if (!next) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ account: next });
}

export async function DELETE(
  req: NextRequest,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params;
  const auth = await authorise(req, id);
  if (!auth.ok) return auth.response;

  const ok = await softDeletePaymentAccount(id);
  if (!ok) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }
  return NextResponse.json({ ok: true });
}
