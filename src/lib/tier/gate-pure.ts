/**
 * NX tier gate — pure logic.
 *
 * This module holds the types + pure functions + admin-injected
 * resolver for tier decisions. It intentionally does NOT import
 * `server-only` so the unit test can load it directly under
 * `node --test --experimental-strip-types`.
 *
 * The server-facing entry point `./gate.ts` re-exports this and adds
 * the `server-only` guard + default admin-client wiring.
 *
 * See `./gate.ts` for the doctrine this gate enforces.
 */

export type Tier = 'free' | 'paid';

export interface TierContext {
  /** The resolved tier. */
  tier: Tier;
  /** How the resolution was reached.
   *   'authoritative'       → verified against subscriptions.
   *   'cache'               → read from users.tier when authoritative
   *                           was unavailable. Not destructive-safe.
   *   'default-anonymous'   → no user id supplied (anonymous caller).
   *                           Safe to route as free.
   *   'default-no-admin'    → no admin client bound (local dev without
   *                           service_role). Safe to route as free.
   *   'default-lookup-failed' → admin IS bound but both subscriptions
   *                           and users reads errored. This is a
   *                           PRODUCTION FAILURE — the caller must
   *                           NOT silently route a paid user through
   *                           the free relay; prefer 503 over free
   *                           semantics. */
  source:
    | 'authoritative'
    | 'cache'
    | 'default-anonymous'
    | 'default-no-admin'
    | 'default-lookup-failed';
  /** True if the resolution is safe to use for a destructive paid
   *  decision (purge, refund, downgrade). Only 'authoritative' is
   *  safe. */
  destructiveSafe: boolean;
}

/**
 * Minimal admin-client shape the resolver needs. Keeping this narrow
 * means gate-pure can be unit tested without depending on the full
 * Supabase client type surface (which pulls server-only transitively).
 */
export interface GateAdminClient {
  from(table: string): unknown;
}

export interface ResolveTierOptions {
  /** Callers that already have an admin client may inject it. Tests
   *  rely on this. When omitted at the server entry point, a real
   *  admin client is used. */
  adminClient?: GateAdminClient | null;
}

/**
 * Resolve the tier for a given user id. Pure w.r.t. injected admin.
 */
export async function resolveTierWithClient(
  userId: string | null,
  client: GateAdminClient | null,
): Promise<TierContext> {
  if (!userId) {
    return {
      tier: 'free',
      source: 'default-anonymous',
      destructiveSafe: false,
    };
  }
  if (!client) {
    // No admin binding (local dev without service_role, or startup
    // race before env is wired). Safe to route as free; callers that
    // gate destructive paid-only actions MUST check destructiveSafe.
    return { tier: 'free', source: 'default-no-admin', destructiveSafe: false };
  }

  let subscriptionLookupFailed = false;

  // Authoritative check — any row in `subscriptions` with an active
  // paid status gates the user into the paid tier. We accept 'active',
  // 'trialing', and 'past_due' as still-paid (grace decisions live in
  // the billing module, not here).
  try {
    const q = client.from('subscriptions') as {
      select: (s: string) => {
        eq: (k: string, v: string) => {
          in: (k: string, v: string[]) => {
            limit: (n: number) => Promise<{
              data: unknown;
              error: { message?: string } | null;
            }>;
          };
        };
      };
    };
    // Column name matches the physical schema shipped by 0003_vault.sql
    // (`plan_code`, not `plan` or `plan_id`). The earlier draft queried
    // `plan`, which doesn't exist in any applied migration — the eq+in
    // filters still worked but the response row would carry an undefined
    // `plan` field. Corrected 2026-12-29.
    const { data, error } = await q
      .select('status, plan_code')
      .eq('owner_id', userId)
      .in('status', ['active', 'trialing', 'past_due'])
      .limit(1);
    if (!error && Array.isArray(data) && data.length > 0) {
      return { tier: 'paid', source: 'authoritative', destructiveSafe: true };
    }
    if (!error) {
      return { tier: 'free', source: 'authoritative', destructiveSafe: true };
    }
    subscriptionLookupFailed = true;
  } catch {
    subscriptionLookupFailed = true;
  }

  // Authoritative lookup failed — try cache column on users.
  try {
    const q = client.from('users') as {
      select: (s: string) => {
        eq: (k: string, v: string) => {
          limit: (n: number) => {
            maybeSingle: () => Promise<{
              data: { tier?: string } | null;
              error: { message?: string } | null;
            }>;
          };
        };
      };
    };
    const { data, error } = await q
      .select('tier')
      .eq('id', userId)
      .limit(1)
      .maybeSingle();
    if (!error && data && (data.tier === 'paid' || data.tier === 'free')) {
      return { tier: data.tier as Tier, source: 'cache', destructiveSafe: false };
    }
  } catch {
    // fall through to lookup-failed
  }

  // Admin WAS bound but the authoritative read failed AND the cache
  // read either errored or returned nothing. Report this as a distinct
  // failure mode so gate callers do not silently downgrade a paid user
  // to the free relay.
  return {
    tier: 'free',
    source: subscriptionLookupFailed
      ? 'default-lookup-failed'
      : 'default-no-admin',
    destructiveSafe: false,
  };
}

/**
 * Describe where a given data class should live for a given user.
 * The server-side persistence layer consumes this to route writes.
 */
export type DataClass =
  | 'private-chat'         // between individuals, not public
  | 'private-chat-media'   // attachments in private chat
  | 'call-metadata'        // call-event rows (start/end/participants)
  | 'public-profile'       // always-shared
  | 'public-product'       // always-shared
  | 'public-live-feed'     // always-shared
  | 'public-link-page'     // always-shared
  | 'hire-enquiry'         // paid feature
  | 'work-order'           // paid feature
  | 'vault'                // paid feature
  | 'billing'              // always-Supabase (tier source of truth)
  | 'analytics'            // always-Supabase
  | 'hq'                   // always-Supabase
  | 'support-request';     // always-Supabase

export type PersistenceTarget =
  | 'supabase'             // write to Supabase
  | 'device-relay'         // ephemeral server relay; device is canonical
  | 'denied';              // caller is not entitled; reject with 403

export function persistenceTarget(
  dataClass: DataClass,
  tier: Tier,
): PersistenceTarget {
  switch (dataClass) {
    case 'public-profile':
    case 'public-product':
    case 'public-live-feed':
    case 'public-link-page':
    case 'billing':
    case 'analytics':
    case 'hq':
    case 'support-request':
      return 'supabase';

    case 'hire-enquiry':
    case 'work-order':
    case 'vault':
      return tier === 'paid' ? 'supabase' : 'denied';

    case 'private-chat':
    case 'private-chat-media':
    case 'call-metadata':
      return tier === 'paid' ? 'supabase' : 'device-relay';
  }
}
