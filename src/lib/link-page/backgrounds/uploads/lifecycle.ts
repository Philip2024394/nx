/**
 * NEX Link Page — upload lifecycle helpers.
 *
 * The upload ledger tracks three states: active, replaced, deleted.
 * This module centralises the transitions so every caller agrees on
 * the rules — the resolver, the upload endpoint, and the reconciliation
 * script all go through here.
 *
 * Rules (owner directive 2026-12-25 safeguard "No orphans"):
 *   - When an owner swaps backgrounds, the previously-referenced upload
 *     is marked 'replaced' immediately — even before the storage bytes
 *     are removed. This prevents a window where the renderer would
 *     silently serve the old photo if the new one failed to persist.
 *   - 'replaced' rows are kept for a retention window so a reconciler
 *     can safely free storage bytes in a later pass.
 *   - 'deleted' rows have had both ledger metadata and storage bytes
 *     removed; they stay in the ledger log for a time-bounded audit
 *     trail. BUILD 8's migration enforces a 30-day TTL.
 */
import type { UploadLedger } from './ledger.ts';
import type { UploadStorageAdapter } from './adapter.ts';

export interface LifecycleDeps {
  ledger: UploadLedger;
  adapter: UploadStorageAdapter;
}

/**
 * Mark an upload as 'replaced'. Idempotent — calling twice is a no-op.
 * Enforces owner match so a hostile caller can't flip someone else's row.
 * Returns true when the row existed and was flipped.
 */
export function markReplaced(
  ownerUserId: string,
  uploadRef: string,
  ledger: UploadLedger,
): boolean {
  const row = ledger.get(uploadRef);
  if (!row) return false;
  if (row.ownerUserId !== ownerUserId) return false;
  if (row.state === 'replaced' || row.state === 'deleted') return true;
  return ledger.setState(uploadRef, 'replaced');
}

/**
 * Hard delete: flip state to 'deleted' AND remove bytes. Used by the
 * reconciliation pass for rows past the retention window and by the
 * owner's "remove permanently" affordance (BUILD 8).
 */
export async function hardDelete(
  ownerUserId: string,
  uploadRef: string,
  deps: LifecycleDeps,
): Promise<boolean> {
  const row = deps.ledger.get(uploadRef);
  if (!row) return false;
  if (row.ownerUserId !== ownerUserId) return false;
  await deps.adapter.remove(row.storageKey).catch(() => false);
  return deps.ledger.setState(uploadRef, 'deleted');
}
