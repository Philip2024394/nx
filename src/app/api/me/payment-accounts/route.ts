/**
 * /api/me/payment-accounts
 *
 * Seller's Payment Cards CRUD endpoint — companion to
 * /api/me/payment-accounts/[id]. Lists the caller's saved accounts
 * (GET) and creates a new one (POST). Soft-deleted rows are excluded
 * from GET by default.
 *
 * Owner directive 2026-12-30 (project_nx_payment_cards_and_move_to_
 * live.md). No payment processing is performed by this route. Sending
 * a saved card into a chat conversation lives on a separate endpoint
 * under /api/messages/payment-card (Workstream A.4).
 *
 * Auth model:
 *   • Caller must have a NEX session (same-origin + session cookie).
 *   • Guest callers are rejected with `registration_required` — a
 *     payment account is meaningless without a claimed identity.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { getOrCreateVisitor } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { allow } from '@/lib/ratelimit';
import {
  createPaymentAccount,
  listPaymentAccountsByOwner,
} from '@/lib/data/store';
import { createPaymentAccountSchema } from '@/lib/payment-accounts/schemas';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(): Promise<NextResponse> {
  const visitor = await getOrCreateVisitor();
  if (visitor.state !== 'claimed') {
    return NextResponse.json(
      { error: 'registration_required' },
      { status: 403 },
    );
  }
  const accounts = await listPaymentAccountsByOwner(visitor.id);
  return NextResponse.json({ accounts });
}

export async function POST(req: NextRequest): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const visitor = await getOrCreateVisitor();
  if (visitor.state !== 'claimed') {
    return NextResponse.json(
      { error: 'registration_required' },
      { status: 403 },
    );
  }

  if (!allow(`payment-accounts:create:${visitor.id}`, 20, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const parsed = createPaymentAccountSchema.safeParse(raw);
  if (!parsed.success) {
    return NextResponse.json(
      { error: 'validation', issues: parsed.error.issues },
      { status: 400 },
    );
  }

  const account = await createPaymentAccount({
    ownerUserId: visitor.id,
    label: parsed.data.label,
    currency: parsed.data.currency,
    countryIso: parsed.data.countryIso,
    holderName: parsed.data.holderName,
    bankName: parsed.data.bankName,
    accountDetails: parsed.data.accountDetails,
    qrAssetId: parsed.data.qrAssetId ?? null,
    isDefaultForCurrency: parsed.data.isDefaultForCurrency,
  });
  return NextResponse.json({ account }, { status: 201 });
}
