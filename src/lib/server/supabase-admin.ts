/**
 * Supabase service-role admin client — SERVER ONLY.
 *
 * NR-4 resolution: runtime enforcement that this module cannot reach
 * browser code goes beyond TypeScript branding:
 *   (1) `import 'server-only'` — Next.js build fails if a client bundle
 *       pulls this file in.
 *   (2) Hard runtime `typeof window` guard below.
 *   (3) The service-role key is captured in a closure and never exported
 *       as a string; attempting to serialise the client loses the key.
 *
 * NR-1 (Boundary A / RLS) is Postgres-side. This module is Boundary B's
 * engine: every call via `admin()` must have already resolved an HMAC
 * NEX session identity and performed an application-layer ownership /
 * entitlement check in the calling route handler.
 */
import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { supabaseEnv } from '../supabase/env';

if (typeof window !== 'undefined') {
  throw new Error('server_only_module_imported_in_browser');
}

let cached: SupabaseClient | null = null;

/**
 * Return the service-role Supabase client. Throws if the service-role
 * env var is missing. Never call from React components, client hooks,
 * or any code path that may be bundled for the browser.
 */
export function admin(): SupabaseClient {
  if (cached) return cached;

  const { url } = supabaseEnv();
  const serviceRole = process.env.NEX_SUPABASE_SERVICE_ROLE ?? '';
  if (!serviceRole) throw new Error('supabase_service_role_missing');

  cached = createClient(url, serviceRole, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
      detectSessionInUrl: false,
    },
    global: {
      headers: { 'x-nex-admin': '1' },
    },
  });
  return cached;
}

/** Non-throwing variant for health checks / dev. */
export function adminOrNull(): SupabaseClient | null {
  try { return admin(); } catch { return null; }
}
