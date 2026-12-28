#!/usr/bin/env node
/**
 * HQ Managed Accounts — idempotent seed CLI (owner-sealed 2026-12-28).
 *
 * Marks Alex + Clare as managedByHq=true (without changing any other
 * field) and inserts the 18 additional operational accounts defined in
 * src/lib/hq/accounts/seed.ts.
 *
 * Usage:
 *   node --experimental-strip-types scripts/hq-seed-accounts.ts
 *
 * Side effects:
 *   • Mutates data/store.json via the same persistence path the running
 *     dev server uses. Safe to run while the dev server is stopped; the
 *     dev server will pick up the new rows on next load().
 *   • Prints a one-line JSON summary with counts so a wrapping harness
 *     can assert the expected totals.
 */
import { applyHqSeed } from '../src/lib/hq/accounts/apply-seed.ts';
import { __unsafe_persistSoon } from '../src/lib/data/store.ts';

async function main(): Promise<void> {
  const report = await applyHqSeed();
  // Trigger a persist so the CLI completes with the store written to disk.
  await __unsafe_persistSoon();
  // Give the debounced persist 100ms to flush.
  await new Promise((r) => setTimeout(r, 100));
  const summary = JSON.stringify(report);
  // eslint-disable-next-line no-console
  console.log(summary);
  if (report.totalManaged < report.expectedManaged) {
    // eslint-disable-next-line no-console
    console.error(
      `[hq-seed] total managed (${report.totalManaged}) below expected (${report.expectedManaged})`,
    );
    process.exit(2);
  }
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error('[hq-seed] failed', err);
  process.exit(1);
});
