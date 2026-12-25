/**
 * NEX Link Page — upload reconciliation CLI (read-only).
 *
 * Reads the in-memory upload ledger and link-page store, cross-references
 * them, and prints a report. Does NOT mutate state.
 *
 * Usage:
 *   node --experimental-strip-types scripts/link-page-reconcile.ts
 *
 * Exits 0 even when orphans are present — the owner uses the report to
 * decide whether to run a cleanup pass. CI can grep for "ORPHANED" to
 * make it fail on regressions.
 */
import { ensureLoaded } from '../src/lib/link-page/store.ts';
import { getDefaultUploadLedger } from '../src/lib/link-page/backgrounds/uploads/ledger.ts';
import { reconcile } from '../src/lib/link-page/backgrounds/uploads/reconcile.ts';

async function main(): Promise<void> {
  await ensureLoaded();
  // NOTE: In v1 the link-page store does not expose an "all pages" iterator
  // (reads are owner-scoped). The reconciler therefore accepts an empty
  // activeReferences list and reports the full in-memory ledger contents.
  // BUILD 8 extends this with a real database query when migrations land.
  const ledger = getDefaultUploadLedger();
  const rows = ledger.listByOwner('*'); // placeholder — returns [] by design today
  const report = reconcile({
    ledgerRows: rows,
    activeReferences: [],
  });

  // eslint-disable-next-line no-console
  console.log('--- NEX Link Page upload reconciliation ---');
  // eslint-disable-next-line no-console
  console.log('Counts by state :', report.countsByState);
  // eslint-disable-next-line no-console
  console.log('Active bytes    :', report.activeBytes);
  // eslint-disable-next-line no-console
  console.log('ORPHANED active :', report.orphanedActive.length);
  // eslint-disable-next-line no-console
  console.log('Dangling refs   :', report.danglingReferences.length);
  // eslint-disable-next-line no-console
  console.log('Retention expired:', report.retentionExpired.length);
}

main().catch((e) => {
  // eslint-disable-next-line no-console
  console.error('reconcile failed:', e);
  process.exit(1);
});
