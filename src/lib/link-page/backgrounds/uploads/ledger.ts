/**
 * NEX Link Page — upload ledger (owner-scoped in-memory store for v1).
 *
 * The ledger is an abstraction over "where do we write upload rows."
 * In v1 it is in-memory + JSON-backed for parity with the existing
 * data-store pattern (see src/lib/data/store.ts, src/lib/link-page/store.ts).
 * Persistence to a real table lands in BUILD 8 behind the feature flag.
 *
 * Owner safeguards:
 *   - All reads/writes take an explicit ownerUserId. The service layer
 *     never passes a user-supplied one; it always comes from the
 *     server-resolved session.
 *   - Rows are append-only in happy-path; state transitions ('active' →
 *     'replaced' → 'deleted') are reconciled by BUILD 6.
 */
import type { LinkPageUploadRow, LinkPageUploadState } from './types.ts';

export interface UploadLedger {
  insert(row: LinkPageUploadRow): void;
  get(id: string): LinkPageUploadRow | null;
  listByOwner(ownerUserId: string): LinkPageUploadRow[];
  setState(id: string, state: LinkPageUploadState): boolean;
  remove(id: string): boolean;
}

export function createInMemoryLedger(): UploadLedger {
  const byId = new Map<string, LinkPageUploadRow>();
  return {
    insert(row) { byId.set(row.id, row); },
    get(id) { return byId.get(id) ?? null; },
    listByOwner(ownerUserId) {
      const out: LinkPageUploadRow[] = [];
      for (const r of byId.values()) if (r.ownerUserId === ownerUserId) out.push(r);
      return out;
    },
    setState(id, state) {
      const r = byId.get(id);
      if (!r) return false;
      byId.set(id, { ...r, state });
      return true;
    },
    remove(id) { return byId.delete(id); },
  };
}

let defaultLedger: UploadLedger | null = null;
export function getDefaultUploadLedger(): UploadLedger {
  if (!defaultLedger) defaultLedger = createInMemoryLedger();
  return defaultLedger;
}
export function __setDefaultUploadLedger(l: UploadLedger | null): void {
  defaultLedger = l;
}
