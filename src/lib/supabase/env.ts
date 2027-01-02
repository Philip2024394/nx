/**
 * NEX ⇄ Supabase binding — environment access layer.
 *
 * Purpose: single place that reads the Supabase env vars and enforces
 * the project-reference isolation rule. If the URL in NEX_SUPABASE_URL
 * does not match NEX_SUPABASE_PROJECT_REF, we throw rather than quietly
 * talking to the wrong project.
 *
 * Why not use @supabase/supabase-js yet:
 *   - Owner audit established scope narrowly as "connect + verify",
 *     not "migrate persistence". A fetch-based thin wrapper proves
 *     connectivity without silently expanding the dependency graph.
 *   - When we're ready to migrate `store.ts` onto Supabase, we add
 *     the official SDK in that work-plan — not as a side-effect here.
 *
 * SAFE TO IMPORT: server-only. The anon key is prefixed `sb_publishable_`
 * and is explicitly designed for client embedding (subject to RLS), but
 * our `store.ts` persistence still runs on the JSON file, so this module
 * is currently only consumed by server route handlers.
 *
 * Sandbox loopback escape hatch (owner decision D4-A, sealed 2027-01-02):
 *   When `NEX_SUPABASE_ALLOW_LOOPBACK=1` AND `NODE_ENV !== 'production'`,
 *   the URL check additionally permits `http://127.0.0.1:<port>` /
 *   `http://localhost:<port>` paired with the synthetic project-ref
 *   marker `nx-local-sandbox`. This exists ONLY to allow integration
 *   testing of the Next.js runtime against the local Supabase Docker
 *   sandbox. The opt-in is fail-closed: in production, the var has no
 *   effect and the canonical HTTPS check is the only path.
 */

const SANDBOX_PROJECT_REF = 'nx-local-sandbox';

export interface SupabaseEnv {
  url: string;
  anonKey: string;
  projectRef: string;
}

let cached: SupabaseEnv | null = null;

/**
 * True when the loopback escape hatch is permitted: opt-in flag set AND
 * NODE_ENV is not 'production'. Exported for tests and for the one call
 * site in `supabase-admin.ts` that needs to decide whether service_role
 * against localhost is allowed.
 */
export function loopbackAllowed(): boolean {
  if (process.env.NODE_ENV === 'production') return false;
  return process.env.NEX_SUPABASE_ALLOW_LOOPBACK === '1';
}

/**
 * Resolve the Supabase env. Throws a loud error if the configuration
 * is missing or inconsistent — we would rather fail at startup than
 * silently point at the wrong project.
 */
export function supabaseEnv(): SupabaseEnv {
  if (cached) return cached;

  const url = process.env.NEX_SUPABASE_URL ?? '';
  const anonKey = process.env.NEX_SUPABASE_ANON_KEY ?? '';
  const projectRef = process.env.NEX_SUPABASE_PROJECT_REF ?? '';

  if (!url) throw new Error('supabase_env_missing_url');
  if (!anonKey) throw new Error('supabase_env_missing_anon_key');
  if (!projectRef) throw new Error('supabase_env_missing_project_ref');

  // Isolation check: the URL must contain the declared project ref.
  // This is the belt-and-braces guard against copy-paste from another
  // project's config and against accidental edits to just one of the
  // two vars.
  const canonical = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i);
  if (canonical && canonical[1]?.toLowerCase() === projectRef.toLowerCase()) {
    cached = { url: url.replace(/\/$/, ''), anonKey, projectRef };
    return cached;
  }

  // Sandbox loopback branch — only when the opt-in is set and we are
  // not running in production. The URL must be loopback-only; the
  // project ref must be the synthetic sandbox marker. Any mismatch
  // falls through to the mismatch throw below.
  if (loopbackAllowed()) {
    const loopback = url.match(/^http:\/\/(?:127\.0\.0\.1|localhost):\d+\/?$/i);
    if (loopback && projectRef === SANDBOX_PROJECT_REF) {
      cached = { url: url.replace(/\/$/, ''), anonKey, projectRef };
      return cached;
    }
  }

  throw new Error('supabase_env_project_ref_mismatch');
}

/** Non-throwing variant for health checks. */
export function supabaseEnvOrNull(): SupabaseEnv | null {
  try { return supabaseEnv(); } catch { return null; }
}

/**
 * Test-only: reset the memoised env so unit tests can vary env vars
 * between cases. Not exported for production call sites.
 */
export function __resetSupabaseEnvCacheForTests(): void {
  cached = null;
}
