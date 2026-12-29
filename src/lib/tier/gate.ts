/**
 * NX tier gate — server entry point.
 *
 * Owner-sealed two-tier architecture (2026-12-28).
 *
 * Single server-side authority for deciding whether a given user's
 * private data is persisted to Supabase (paid) or relayed through a
 * short-lived encrypted buffer (free). The gate resolves tier from the
 * authoritative billing tables first, then falls back to the cached
 * column on `users.tier` for performance.
 *
 * DOCTRINE
 * --------
 *   • Tier of free     → private chat history, private chat media,
 *                        call metadata DO NOT go to Supabase. Server
 *                        acts as a short-TTL encrypted relay only
 *                        (Durable Objects / SSE). The device is the
 *                        canonical store.
 *   • Tier of paid     → all paid-tier writes persist to Supabase.
 *                        Attachments go to R2.
 *   • Shared / public  → always Supabase, independent of tier.
 *
 * The gate NEVER returns 'paid' based solely on `users.tier`: it
 * verifies against `subscriptions`/`entitlements` and uses the column
 * only when the authoritative lookup is unavailable (DB unreachable).
 *
 * Pure logic lives in `./gate-pure.ts` so it is unit-testable without
 * dragging the Next.js server runtime into the Node test process.
 */
import 'server-only';
import { adminOrNull } from '../server/supabase-admin';
import {
  resolveTierWithClient,
  type GateAdminClient,
  type ResolveTierOptions,
  type TierContext,
} from './gate-pure';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

export {
  persistenceTarget,
  type DataClass,
  type PersistenceTarget,
  type Tier,
  type TierContext,
  type ResolveTierOptions,
} from './gate-pure';

/**
 * Resolve the tier for a given user id, using the default admin client
 * unless one is injected in `opts`.
 */
export async function resolveTier(
  userId: string | null,
  opts: ResolveTierOptions = {},
): Promise<TierContext> {
  const injected = opts.adminClient;
  const client: GateAdminClient | null =
    injected !== undefined
      ? (injected as GateAdminClient | null)
      : (adminOrNull() as unknown as GateAdminClient | null);
  return resolveTierWithClient(userId, client);
}

/**
 * Convenience predicate for the common "is this user paid?" check in
 * route handlers. Prefer this over reading `tier` and comparing to
 * 'paid' at the call site.
 */
export async function isPaid(userId: string | null): Promise<boolean> {
  const ctx = await resolveTier(userId);
  return ctx.tier === 'paid';
}

/**
 * Hard gate for destructive paid-only actions (purge, refund, cancel).
 * Returns false for anonymous callers, for free users, and for cache /
 * default resolutions. Callers must branch on this and fail closed.
 */
export async function isPaidForDestructiveAction(
  userId: string | null,
): Promise<boolean> {
  const ctx = await resolveTier(userId);
  return ctx.tier === 'paid' && ctx.destructiveSafe;
}
