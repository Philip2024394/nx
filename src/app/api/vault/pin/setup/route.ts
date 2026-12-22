/**
 * POST /api/vault/pin/setup — first-time PIN registration.
 *
 * Body: { pin: "1234" } — exactly 4 digits (owner directive 2026-12-21).
 *
 * Side effects:
 *   - Generates a per-record salt and PBKDF2 hashes the PIN.
 *   - Generates a one-time recovery code, hashes it with its own salt.
 *   - Inserts a `vault_auth` row and a `vault_quotas` row for the owner.
 *   - Returns the plaintext recovery code EXACTLY ONCE so the user can
 *     write it down. It is never stored in clear and never returned
 *     again by any API.
 *   - Issues a short-TTL unlock cookie so the setup flow doesn't force
 *     the user to re-enter the PIN they just typed.
 *
 * Idempotency: if a `vault_auth` row already exists for this owner the
 * route rejects with `pin_already_set` — PIN rotation uses a separate
 * (not-yet-implemented) endpoint that requires knowledge of the current
 * PIN or recovery code. This protects against a stolen session silently
 * replacing a legitimate owner's PIN.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { hashSecret, isValidPin, generateRecoveryCode } from '@/lib/server/vault-crypto';
import { issueUnlock } from '@/lib/server/vault-unlock';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const dynamic = 'force-dynamic';

export async function POST(req: Request): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  // Rate limit — PIN setup is a one-time action per owner, so the budget
  // only needs to suppress typo-retry storms, not real attackers.
  if (!allow(`vault-pin-setup:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: unknown = null;
  try { body = await req.json(); } catch { /* fall through */ }
  const pin = (body as { pin?: unknown } | null)?.pin;
  if (!isValidPin(pin)) {
    return NextResponse.json({ error: 'invalid_pin_shape' }, { status: 400 });
  }

  const client = admin();

  // Idempotency check — reject if a row already exists.
  const existing = await client
    .from('vault_auth')
    .select('owner_id')
    .eq('owner_id', me.id)
    .maybeSingle();
  if (existing.data) {
    return NextResponse.json({ error: 'pin_already_set' }, { status: 409 });
  }

  const pinHashed = hashSecret(pin);
  const recoveryCode = generateRecoveryCode();
  const recoveryHashed = hashSecret(recoveryCode);

  const authInsert = await client.from('vault_auth').insert({
    owner_id: me.id,
    pin_algo: pinHashed.algo,
    pin_salt: pinHashed.salt,
    pin_hash: pinHashed.hash,
    pin_iterations: pinHashed.iterations,
    recovery_algo: recoveryHashed.algo,
    recovery_salt: recoveryHashed.salt,
    recovery_hash: recoveryHashed.hash,
    recovery_iterations: recoveryHashed.iterations,
    failed_attempts: 0,
    cooldown_until: null,
  });
  if (authInsert.error) {
    return NextResponse.json({ error: 'persist_failed', detail: authInsert.error.message }, { status: 500 });
  }

  // Seed quota row so later UI reads return bytesUsed=0 cleanly.
  await client
    .from('vault_quotas')
    .insert({ owner_id: me.id, bytes_used: 0, item_count: 0 })
    .select()
    .maybeSingle();

  await issueUnlock(me.id);

  // Recovery code is returned exactly once. The UI copy must make this
  // clear and require the user to confirm they've stored it.
  return NextResponse.json({ ok: true, recoveryCode });
}
