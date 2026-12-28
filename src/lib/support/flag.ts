/**
 * NEX support — Supabase persistence feature flag (Stage S1).
 *
 * Default: OFF. The S1 directive is explicit: the production flag stays
 * off until migration 0033 has been separately reviewed, applied to
 * yhjbhovxzjpfsdktqenb, and verified against real database behaviour.
 *
 * Enabled when `process.env.NX_SUPABASE_SUPPORT_STORE === '1'`. Any
 * other value — including 'true', '0', '', or unset — reads as OFF.
 *
 * Read-at-call-time (not at module load) so tests can set the variable
 * before invoking the predicate. Matches the convention established by
 * `src/lib/link-page/backgrounds/flag.ts`.
 *
 * All callers MUST route through `isSupabaseSupportStoreEnabled()` or
 * the internal test variant below. Do not read the env var directly
 * from route handlers — a future replacement (e.g. entitlement-driven
 * rollout, per-region flag) should be a single-file change here.
 */
export function isSupabaseSupportStoreEnabled(): boolean {
  return process.env.NX_SUPABASE_SUPPORT_STORE === '1';
}

/**
 * Test seam: swap the predicate without touching `process.env`.
 * Do NOT call this from production code paths.
 */
let overrideFn: (() => boolean) | null = null;

export function __setSupabaseSupportFlagForTests(
  fn: (() => boolean) | null,
): void {
  overrideFn = fn;
}

export function isSupabaseSupportStoreEnabledInternal(): boolean {
  if (overrideFn) return overrideFn();
  return isSupabaseSupportStoreEnabled();
}
