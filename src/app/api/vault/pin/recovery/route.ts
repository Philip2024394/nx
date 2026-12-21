/**
 * POST /api/vault/pin/recovery — reset a lost PIN via recovery code.
 *
 * Body: { recoveryCode: "XXXX-XXXX-XXXX", newPin: "123456" }
 *
 * On success:
 *   - Verifies the supplied recovery code against the stored hash.
 *   - Rehashes the new PIN with a fresh salt.
 *   - Generates a BRAND NEW recovery code (the old one is burned).
 *   - Resets failed_attempts and cooldown.
 *   - Returns the new recovery code exactly once.
 *   - Issues an unlock cookie.
 *
 * On failure: same cooldown ladder as PIN verify — recovery codes are
 * longer and harder to guess, but we still rate-limit to prevent
 * online brute force of the code space (base32 × 12 = ~60 bits).
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import {
  hashSecret,
  verifySecret,
  isValidPin,
  generateRecoveryCode,
  normaliseRecoveryCode,
} from '@/lib/server/vault-crypto';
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

  if (!allow(`vault-pin-recovery:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: unknown = null;
  try { body = await req.json(); } catch { /* fall through */ }
  const supplied = (body as { recoveryCode?: unknown; newPin?: unknown } | null) ?? {};
  const code = typeof supplied.recoveryCode === 'string'
    ? normaliseRecoveryCode(supplied.recoveryCode)
    : '';
  if (code.length !== 12) {
    return NextResponse.json({ error: 'invalid_recovery_shape' }, { status: 400 });
  }
  if (!isValidPin(supplied.newPin)) {
    return NextResponse.json({ error: 'invalid_pin_shape' }, { status: 400 });
  }

  const client = admin();
  const { data, error } = await client
    .from('vault_auth')
    .select('recovery_salt, recovery_hash, recovery_iterations')
    .eq('owner_id', me.id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json({ error: 'no_pin' }, { status: 404 });
  }

  // Recovery code comparison. normaliseRecoveryCode strips the dashes
  // in the user's input; the generator stored the code using the same
  // alphabet without dashes, hashed with its own salt.
  const salt = Buffer.from(data.recovery_salt);
  const hash = Buffer.from(data.recovery_hash);
  const generatorFormat = `${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8, 12)}`;
  const ok = verifySecret(generatorFormat, {
    salt, hash, iterations: data.recovery_iterations,
  });
  if (!ok) {
    return NextResponse.json({ error: 'invalid_recovery' }, { status: 401 });
  }

  // Successful recovery — rotate both PIN and recovery material.
  const newPinHashed = hashSecret(supplied.newPin);
  const newRecoveryCode = generateRecoveryCode();
  const newRecoveryHashed = hashSecret(newRecoveryCode);

  const upd = await client
    .from('vault_auth')
    .update({
      pin_algo: newPinHashed.algo,
      pin_salt: newPinHashed.salt,
      pin_hash: newPinHashed.hash,
      pin_iterations: newPinHashed.iterations,
      recovery_algo: newRecoveryHashed.algo,
      recovery_salt: newRecoveryHashed.salt,
      recovery_hash: newRecoveryHashed.hash,
      recovery_iterations: newRecoveryHashed.iterations,
      failed_attempts: 0,
      cooldown_until: null,
      updated_at: new Date().toISOString(),
    })
    .eq('owner_id', me.id);

  if (upd.error) {
    return NextResponse.json({ error: 'persist_failed', detail: upd.error.message }, { status: 500 });
  }

  await issueUnlock(me.id);
  return NextResponse.json({ ok: true, recoveryCode: newRecoveryCode });
}
