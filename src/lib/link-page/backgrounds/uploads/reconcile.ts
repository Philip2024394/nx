/**
 * NEX Link Page — upload reconciliation.
 *
 * Owner directive safeguard "no orphans": every upload row must be
 * either (a) referenced by exactly one LinkPage, or (b) in a 'replaced'
 * / 'deleted' state. A reconciler compares the ledger against the live
 * link-page records and produces a report.
 *
 * Reconciliation is a diagnostic — it does NOT mutate state. BUILD 8
 * ships the actual retention policy that acts on the report. Keeping
 * detection separate from action makes it safe to run frequently.
 */
import type { LinkPageUploadRow, LinkPageUploadState } from './types.ts';

export interface ReconcileInputs {
  /** All upload rows in the ledger, any state. */
  ledgerRows: ReadonlyArray<LinkPageUploadRow>;
  /** Pairs of (ownerUserId, uploadRef) actively referenced by a LinkPage.background. */
  activeReferences: ReadonlyArray<{ ownerUserId: string; uploadRef: string }>;
  /** Current time for state-age calculations. Defaults to now(). */
  now?: Date;
}

export interface ReconcileReport {
  /** Rows marked 'active' that no page references — orphans needing cleanup. */
  orphanedActive: LinkPageUploadRow[];
  /** Rows a page still references but ledger says 'replaced' or 'deleted' — data corruption. */
  danglingReferences: Array<{ ownerUserId: string; uploadRef: string; actualState: LinkPageUploadState | 'missing' }>;
  /** Rows in 'replaced' state older than the retention window — candidates for hardDelete. */
  retentionExpired: LinkPageUploadRow[];
  /** Counts by state for quick inspection. */
  countsByState: Record<LinkPageUploadState, number>;
  /** Total bytes across still-active rows (owner storage footprint). */
  activeBytes: number;
}

/** Days a 'replaced' row is retained before the reconciler flags it for hardDelete. */
export const REPLACED_RETENTION_DAYS = 30;

export function reconcile(inputs: ReconcileInputs): ReconcileReport {
  const now = inputs.now ?? new Date();
  const activeSet = new Set<string>(
    inputs.activeReferences.map((r) => `${r.ownerUserId}:${r.uploadRef}`),
  );

  const orphanedActive: LinkPageUploadRow[] = [];
  const retentionExpired: LinkPageUploadRow[] = [];
  const countsByState: Record<LinkPageUploadState, number> = { active: 0, replaced: 0, deleted: 0 };
  let activeBytes = 0;

  const byId = new Map<string, LinkPageUploadRow>();
  for (const row of inputs.ledgerRows) {
    byId.set(row.id, row);
    countsByState[row.state] = (countsByState[row.state] ?? 0) + 1;
    const key = `${row.ownerUserId}:${row.id}`;
    if (row.state === 'active') {
      activeBytes += row.byteSize;
      if (!activeSet.has(key)) orphanedActive.push(row);
    } else if (row.state === 'replaced') {
      const createdAt = Date.parse(row.createdAt);
      if (!Number.isNaN(createdAt)) {
        const ageDays = (now.getTime() - createdAt) / (1000 * 60 * 60 * 24);
        if (ageDays >= REPLACED_RETENTION_DAYS) retentionExpired.push(row);
      }
    }
  }

  const danglingReferences: ReconcileReport['danglingReferences'] = [];
  for (const ref of inputs.activeReferences) {
    const row = byId.get(ref.uploadRef);
    if (!row) {
      danglingReferences.push({ ...ref, actualState: 'missing' });
      continue;
    }
    if (row.state !== 'active') {
      danglingReferences.push({ ...ref, actualState: row.state });
    }
  }

  return {
    orphanedActive,
    danglingReferences,
    retentionExpired,
    countsByState,
    activeBytes,
  };
}
