/**
 * GET /api/vault/pin/status — Vault session snapshot.
 *
 * Reports whether the caller has a PIN on file and the current unlock
 * state (no-pin | locked | cooldown | unlocked). No PIN material or
 * recovery code is returned.
 *
 * Boundary B (ownership): resolved via NEX HMAC session. If there is no
 * session, treat as no-pin / no-unlock. The route never touches the
 * `subscriptions` / `billing_events` tables.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { readUnlock } from '@/lib/server/vault-unlock';
import type { VaultSession, VaultUnlockState } from '@/lib/vault/types';

export const dynamic = 'force-dynamic';

export async function GET(): Promise<NextResponse> {
  const me = await getVisitorOrNull();
  if (!me) {
    return NextResponse.json<VaultSession>({ hasPin: false, unlock: { status: 'no-pin' } });
  }

  const client = admin();
  const { data, error } = await client
    .from('vault_auth')
    .select('cooldown_until, failed_attempts')
    .eq('owner_id', me.id)
    .maybeSingle();

  if (error || !data) {
    return NextResponse.json<VaultSession>({ hasPin: false, unlock: { status: 'no-pin' } });
  }

  // Cooldown check — if a prior burst of failed attempts put us in a
  // cooldown window that hasn't elapsed, report it exactly.
  const now = Date.now();
  if (data.cooldown_until) {
    const cooldownMs = new Date(data.cooldown_until).getTime();
    if (cooldownMs > now) {
      const state: VaultUnlockState = {
        status: 'cooldown',
        until: new Date(cooldownMs).toISOString(),
        attempts: data.failed_attempts ?? 0,
      };
      return NextResponse.json<VaultSession>({ hasPin: true, unlock: state });
    }
  }

  // Unlock cookie check — presence of a valid, owner-scoped unlock cookie
  // means the vault is currently open for this identity.
  const unlock = await readUnlock(me.id);
  if (unlock) {
    const state: VaultUnlockState = {
      status: 'unlocked',
      expiresAt: new Date(unlock.expiresAtSeconds * 1000).toISOString(),
    };
    return NextResponse.json<VaultSession>({ hasPin: true, unlock: state });
  }

  return NextResponse.json<VaultSession>({ hasPin: true, unlock: { status: 'locked' } });
}
