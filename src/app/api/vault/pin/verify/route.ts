/**
 * POST /api/vault/pin/verify — unlock the vault by PIN.
 *
 * Body: { pin: "123456" }
 *
 * Failure handling (owner directive 2026-12-21):
 *   - 1st–2nd wrong PIN  → increment counter, 401 invalid_pin.
 *   - 3rd–4th wrong PIN  → progressive cooldown (30s / 2min).
 *   - 5th+ wrong PIN     → 24-HOUR cooldown, still never auto-deletes.
 *   - Correct PIN        → reset counter, issue unlock cookie.
 *
 * Why 24h on the 5th: PIN is only 4 digits (10,000-space) so the
 * cooldown is the primary brute-force barrier. A sustained attacker
 * only gets 5 attempts per day, capping the expected crack time to
 * ~5 years for a random PIN — well past the attacker's attention span
 * on a stolen device. A legitimate user who typo'd 5 times still has
 * the recovery code as an immediate fallback.
 *
 * Constant-time comparison is handled inside `verifySecret`; this route
 * only decides branch policy.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { verifySecret, isValidPin } from '@/lib/server/vault-crypto';
import { issueUnlock } from '@/lib/server/vault-unlock';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';

export const dynamic = 'force-dynamic';

/** Returns cooldown target in ms-from-now for a given attempt count,
 *  or 0 if no cooldown should be applied at this attempt level. */
function cooldownMsFor(attempts: number): number {
  if (attempts < 3) return 0;
  if (attempts === 3) return 30_000;          // 30 seconds
  if (attempts === 4) return 2 * 60_000;      // 2 minutes
  return 24 * 60 * 60_000;                    // 24 hours (owner directive 2026-12-21)
}

export async function POST(req: Request): Promise<NextResponse> {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  // Rate limit the route itself so even a fast attacker can't bypass
  // the DB-side cooldown by hammering before the counter persists.
  if (!allow(`vault-pin-verify:${me.id}`, 30, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: unknown = null;
  try { body = await req.json(); } catch { /* fall through */ }
  const pin = (body as { pin?: unknown } | null)?.pin;
  if (!isValidPin(pin)) {
    return NextResponse.json({ error: 'invalid_pin_shape' }, { status: 400 });
  }

  const client = admin();
  const { data, error } = await client
    .from('vault_auth')
    .select('pin_salt, pin_hash, pin_iterations, failed_attempts, cooldown_until')
    .eq('owner_id', me.id)
    .maybeSingle();

  if (error || !data) {
    // Deliberately opaque — don't tell an unauthenticated poking caller
    // whether the owner even has a PIN registered.
    return NextResponse.json({ error: 'no_pin' }, { status: 404 });
  }

  // Cooldown gate — if the user is inside an active cooldown window
  // we don't even run the PBKDF2 comparison, saving CPU and preventing
  // the pepper from being exercised during a lockout.
  if (data.cooldown_until) {
    const until = new Date(data.cooldown_until).getTime();
    if (until > Date.now()) {
      return NextResponse.json(
        { error: 'cooldown', until: new Date(until).toISOString() },
        { status: 423 }
      );
    }
  }

  const salt = Buffer.from(data.pin_salt);
  const hash = Buffer.from(data.pin_hash);
  const ok = verifySecret(pin, { salt, hash, iterations: data.pin_iterations });

  if (!ok) {
    const nextAttempts = (data.failed_attempts ?? 0) + 1;
    const cooldownMs = cooldownMsFor(nextAttempts);
    const cooldownUntil = cooldownMs > 0
      ? new Date(Date.now() + cooldownMs).toISOString()
      : null;

    await client
      .from('vault_auth')
      .update({
        failed_attempts: nextAttempts,
        cooldown_until: cooldownUntil,
        updated_at: new Date().toISOString(),
      })
      .eq('owner_id', me.id);

    if (cooldownUntil) {
      return NextResponse.json(
        { error: 'cooldown', until: cooldownUntil, attempts: nextAttempts },
        { status: 423 }
      );
    }
    return NextResponse.json({ error: 'invalid_pin', attempts: nextAttempts }, { status: 401 });
  }

  // Success — clear the failure counters and mint an unlock cookie.
  await client
    .from('vault_auth')
    .update({
      failed_attempts: 0,
      cooldown_until: null,
      updated_at: new Date().toISOString(),
    })
    .eq('owner_id', me.id);

  const issued = await issueUnlock(me.id);
  return NextResponse.json({
    ok: true,
    expiresAt: new Date(issued.expiresAtSeconds * 1000).toISOString(),
  });
}
