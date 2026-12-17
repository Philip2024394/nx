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
 */

export interface SupabaseEnv {
  url: string;
  anonKey: string;
  projectRef: string;
}

let cached: SupabaseEnv | null = null;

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
  const match = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i);
  if (!match || match[1]?.toLowerCase() !== projectRef.toLowerCase()) {
    throw new Error('supabase_env_project_ref_mismatch');
  }

  cached = { url: url.replace(/\/$/, ''), anonKey, projectRef };
  return cached;
}

/** Non-throwing variant for health checks. */
export function supabaseEnvOrNull(): SupabaseEnv | null {
  try { return supabaseEnv(); } catch { return null; }
}
