/**
 * Per-request tier cache — shared between the server-only loader and
 * the client-safe synchronous accessors. Kept module-level so an owner
 * hydrated at route entry is instantly readable by downstream sync
 * callers.
 *
 * This file is import-safe for both client and server contexts. It
 * contains no Supabase client, no server-only side-effects; just a Map.
 *
 * The cache is a best-effort memo. It is NOT a security boundary —
 * entitlement checks still happen server-side in the loader. Clients
 * that manage to construct arbitrary owner-ids cannot populate this
 * cache because the loader is server-only.
 */
import type { LinkPageTier } from './themes.ts';

const tierMemo = new Map<string, LinkPageTier>();

export function readCachedTier(ownerUserId: string): LinkPageTier {
  return tierMemo.get(ownerUserId) ?? 'free';
}

export function writeCachedTier(ownerUserId: string, tier: LinkPageTier): void {
  tierMemo.set(ownerUserId, tier);
}

export function clearCachedTier(ownerUserId?: string): void {
  if (ownerUserId) tierMemo.delete(ownerUserId);
  else tierMemo.clear();
}
