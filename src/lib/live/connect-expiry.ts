/**
 * NEX Live — 72-hour Connect request expiry helpers.
 *
 * The actual sweep lives in src/lib/live/store.ts (sweepExpired). This
 * file collects the pure helpers used by both the store and the unit
 * tests so the 72-hour boundary logic has one definition and one test
 * surface.
 *
 * This module is intentionally **free of any `node:` imports** so it can
 * be imported from client components (e.g. ConnectInbox.tsx) without
 * pulling the server-only persistence layer into the browser bundle.
 * The TTL constant is defined here and re-exported from `store.ts`.
 */

/** Exactly 72 hours in milliseconds — exported for tests, UI and store. */
export const CONNECT_TTL_MS = 72 * 60 * 60 * 1000;

/** Compute the exact expiry timestamp for a request created at `createdAtIso`. */
export function expiresAtFor(createdAtIso: string): string {
  const createdMs = Date.parse(createdAtIso);
  if (!Number.isFinite(createdMs)) {
    throw new Error(`invalid createdAt: ${createdAtIso}`);
  }
  return new Date(createdMs + CONNECT_TTL_MS).toISOString();
}

/** Is a request past its 72h deadline as of `nowIso`? */
export function isExpiredAt(expiresAtIso: string, nowIso: string): boolean {
  return Date.parse(expiresAtIso) <= Date.parse(nowIso);
}

/** Human-friendly remaining-time label. Exact to the minute; defaults to
 *  "expired" if the deadline has passed. Used by the Notifications inbox
 *  and the Connect button on profiles. */
export function remainingLabel(expiresAtIso: string, nowIso: string): string {
  const diffMs = Date.parse(expiresAtIso) - Date.parse(nowIso);
  if (diffMs <= 0) return 'expired';
  const diffMin = Math.floor(diffMs / 60_000);
  const h = Math.floor(diffMin / 60);
  const m = diffMin % 60;
  if (h >= 24) {
    const d = Math.floor(h / 24);
    const rh = h % 24;
    return rh > 0 ? `${d}d ${rh}h left` : `${d}d left`;
  }
  if (h > 0) return m > 0 ? `${h}h ${m}m left` : `${h}h left`;
  return `${m}m left`;
}
