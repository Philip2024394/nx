/**
 * Slug-claim mutex — a single-process async lock serialising the
 * critical section of a slug claim.
 *
 * Node runs one JS line at a time, so today's `claimGuest` body —
 * which contains a single `await load()` followed by purely
 * synchronous check+write before returning — is already atomic on a
 * single process. This mutex is DEFENCE IN DEPTH:
 *
 *   1. Makes the critical-section boundary EXPLICIT in the source, so
 *      a future refactor that inserts an `await` between the uniqueness
 *      check and the write cannot silently reopen the TOCTOU race.
 *   2. Serialises reserved-slug + uniqueness validation across all
 *      concurrent callers that pass through `withSlugClaimLock`.
 *
 * Honest limit: this is a PER-PROCESS lock. On a multi-worker deploy
 * backed by the current `store.json` persistence, two workers can still
 * race their own in-memory snapshots and clobber the file. True
 * cross-process atomicity requires the real DB (unique index on slug).
 * Documented in the wiring site.
 */

let chain: Promise<void> = Promise.resolve();

/**
 * Run `fn` under the slug-claim lock. Returns whatever `fn` returns.
 * Errors propagate unchanged; the lock is always released.
 */
export async function withSlugClaimLock<T>(fn: () => Promise<T>): Promise<T> {
  // Queue onto the current tail. We don't propagate the previous
  // chain's error to the next waiter — each caller gets its own result.
  const previous = chain;
  let release!: () => void;
  const next = new Promise<void>((r) => { release = r; });
  chain = next;

  try {
    // Wait for prior holders to finish (success or failure).
    await previous.catch(() => undefined);
    return await fn();
  } finally {
    release();
  }
}

/** Test-only: reset the internal chain so one failing test cannot
 *  deadlock the whole suite. Not exported from a barrel; tests import
 *  the symbol directly. */
export function __resetSlugClaimLockForTests(): void {
  chain = Promise.resolve();
}
