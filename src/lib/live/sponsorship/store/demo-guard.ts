/**
 * NEX Live — Creator Sponsorship server-side demo guard.
 *
 * Owner safeguard 2026-12-23: a client-supplied `__demo` flag is NEVER
 * the security boundary. The server:
 *
 *   1. Refuses any write when `isDemoEnabled()` is false.
 *   2. Strips any client-supplied `__demo` field from the request
 *      payload before processing.
 *   3. Server-assigns `__demo: true` + `demo_` id prefix on every
 *      created record.
 *   4. Provides `assertDemoOnly(record)` for read / list / reset paths
 *      so a reviewer can see the demo-only filter in one place.
 *
 * Every API route in this surface MUST use `requireDemoMode()` as the
 * first statement. There is no non-demo code path through this store.
 */

import { isDemoEnabled, DEMO_PREFIX, isDemoId } from '../../demo/enabled.ts';

// ---------------------------------------------------------------------------
// Error — distinguish "demo mode off" from generic HTTP 500.
// ---------------------------------------------------------------------------

export class DemoModeDisabledError extends Error {
  constructor() {
    super(
      'NEX Live Sponsorship: demo mode is disabled. Set NEX_LIVE_DEMO=1 to enable.',
    );
    this.name = 'DemoModeDisabledError';
  }
}

export class NonDemoRecordError extends Error {
  constructor(id: string) {
    super(
      `NEX Live Sponsorship: refusing to operate on non-demo record ${JSON.stringify(id)}.`,
    );
    this.name = 'NonDemoRecordError';
  }
}

// ---------------------------------------------------------------------------
// Boundary assertion.
// ---------------------------------------------------------------------------

export function requireDemoMode(): void {
  if (!isDemoEnabled()) {
    throw new DemoModeDisabledError();
  }
}

// ---------------------------------------------------------------------------
// Payload sanitisation — strip client-supplied __demo and any attempt
// to spoof a non-`demo_` id prefix.
// ---------------------------------------------------------------------------

/**
 * Return a shallow copy of `payload` with any client-supplied `__demo`
 * field removed. Also removes `id` if the client tries to control it —
 * ids are server-assigned.
 *
 * This is NOT a schema validator. It is a boundary that guarantees the
 * server, not the client, owns the demo flag + id. Schema validation
 * (Zod / typed route handler) is the responsibility of the API route.
 */
export function sanitiseIncomingPayload<T extends Record<string, unknown>>(
  payload: T,
): Omit<T, '__demo' | 'id'> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { __demo, id, ...rest } = payload as T & {
    __demo?: unknown;
    id?: unknown;
  };
  return rest as Omit<T, '__demo' | 'id'>;
}

// ---------------------------------------------------------------------------
// Server-side id + demo-flag assignment.
// ---------------------------------------------------------------------------

/**
 * Generate a server-assigned `demo_<ns>_<rand>` id. Namespace tags are
 * purely for human readability in the sidecar — the demo-ness is
 * carried by `DEMO_PREFIX`, not the namespace.
 */
export function newDemoId(namespace: string): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const nanoTime = Date.now().toString(36);
  return `${DEMO_PREFIX}${namespace}_${nanoTime}_${rand}`;
}

/**
 * Stamp `__demo: true` on a record about to be persisted. Used by the
 * store layer, never by request handlers directly.
 */
export function stampDemo<T extends object>(record: T): T & { __demo: true } {
  return { ...record, __demo: true as const };
}

// ---------------------------------------------------------------------------
// Read-side assertion — called by list / get / reset / manage paths.
// ---------------------------------------------------------------------------

export function assertDemoOnly(record: {
  id: string;
  __demo?: unknown;
}): void {
  if (!isDemoId(record.id) || record.__demo !== true) {
    throw new NonDemoRecordError(record.id);
  }
}

/**
 * Filter a map of records to only those bearing the demo markers.
 * Used by `/api/live/sponsorship/demo/reset/route.ts` so the reset
 * predicate is enforced server-side, not UI-side.
 */
export function selectDemoRecords<T extends { id: string; __demo?: unknown }>(
  records: Record<string, T>,
): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, record] of Object.entries(records)) {
    if (isDemoId(record.id) && record.__demo === true) {
      out[key] = record;
    }
  }
  return out;
}

/**
 * Inverse: returns records that do NOT bear the demo markers. Reset
 * code asserts this set is EMPTY before deleting anything, so a bug
 * that somehow wrote a real record into the sponsorship store cannot
 * be silently wiped by reset.
 */
export function selectNonDemoRecords<
  T extends { id: string; __demo?: unknown },
>(records: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [key, record] of Object.entries(records)) {
    if (!isDemoId(record.id) || record.__demo !== true) {
      out[key] = record;
    }
  }
  return out;
}
