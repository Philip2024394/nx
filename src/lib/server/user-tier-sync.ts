/**
 * users.tier cache + user_tier_events ledger synchronisation.
 *
 * Called from the Stripe webhook after any lifecycle event that could
 * flip a user's paid/free status. Idempotent — when the computed tier
 * matches the current cached value, no event row is written and no
 * update is issued.
 *
 * Authority order (same doctrine as src/lib/tier/gate.ts):
 *   1. Any row in `subscriptions` with status in (active, trialing,
 *      past_due) → tier = 'paid'.
 *   2. Otherwise → tier = 'free'.
 *
 * `users.tier` is a CACHE for fast reads at the hot path; the gate
 * still consults `subscriptions` as the authority on reads that can
 * afford it.
 *
 * Writes:
 *   • `users.tier`                    — updated if changed.
 *   • `user_tier_events`              — one row per transition.
 */
import 'server-only';
import { admin } from './supabase-admin';

export type Tier = 'free' | 'paid';

export interface SyncResult {
  ownerId: string;
  previousTier: Tier | null;
  newTier: Tier;
  changed: boolean;
  reason: string;
  subscriptionId: string | null;
}

async function computeAuthoritativeTier(
  ownerId: string,
): Promise<{ tier: Tier; subscriptionId: string | null }> {
  const client = admin();
  const { data, error } = await client
    .from('subscriptions')
    .select('provider_subscription_id, status')
    .eq('owner_id', ownerId)
    .in('status', ['active', 'trialing', 'past_due'])
    .limit(1);
  if (error) {
    // Reads of `subscriptions` should not fail during a Stripe
    // webhook callback — if they do, we fail CLOSED (return 'free')
    // rather than falsely granting paid access. The webhook wraps
    // this call in a try/catch that logs via captureRouteError.
    throw new Error(`subscription_read_failed: ${error.message}`);
  }
  if (Array.isArray(data) && data.length > 0) {
    const row = data[0] as { provider_subscription_id?: string | null };
    return { tier: 'paid', subscriptionId: row.provider_subscription_id ?? null };
  }
  return { tier: 'free', subscriptionId: null };
}

async function readCachedTier(ownerId: string): Promise<Tier | null> {
  const client = admin();
  const { data, error } = await client
    .from('users')
    .select('tier')
    .eq('id', ownerId)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(`users_read_failed: ${error.message}`);
  const t = (data as { tier?: string } | null)?.tier;
  if (t === 'free' || t === 'paid') return t;
  return null;
}

/**
 * Recompute and persist the user's tier based on the authoritative
 * billing tables. Call after any Stripe event that could change
 * subscription state.
 *
 * @param reason  Short tag identifying the trigger (webhook event
 *                type) — stored on the ledger row for audit.
 */
export async function syncUserTierFromBilling(
  ownerId: string,
  reason: string,
): Promise<SyncResult> {
  const { tier: newTier, subscriptionId } = await computeAuthoritativeTier(ownerId);
  const previousTier = await readCachedTier(ownerId);

  if (previousTier === newTier) {
    return {
      ownerId,
      previousTier,
      newTier,
      changed: false,
      reason,
      subscriptionId,
    };
  }

  const client = admin();
  const { error: updErr } = await client
    .from('users')
    .update({ tier: newTier })
    .eq('id', ownerId);
  if (updErr) {
    throw new Error(`users_tier_update_failed: ${updErr.message}`);
  }

  const { error: logErr } = await client.from('user_tier_events').insert({
    user_id: ownerId,
    from_tier: previousTier,
    to_tier: newTier,
    reason,
    subscription_id: subscriptionId,
  });
  if (logErr) {
    // The tier change itself succeeded; the ledger insert failing is
    // worth logging but not worth undoing the tier. Surface for
    // observability.
    // eslint-disable-next-line no-console
    console.warn(
      '[user-tier-sync] user_tier_events insert failed:',
      logErr.message,
    );
  }

  return {
    ownerId,
    previousTier,
    newTier,
    changed: true,
    reason,
    subscriptionId,
  };
}
