/**
 * Thin fetch-based Supabase REST helper. Server-only.
 *
 * Covers the three surfaces we need to verify today:
 *   - REST  (PostgREST)     — DB reads/writes
 *   - Auth  (GoTrue)        — service health
 *   - Storage               — bucket + object operations
 *
 * We deliberately avoid the official JS SDK until the persistence
 * migration work-plan is scheduled. Keeping this helper small means
 * (a) no extra dependency, (b) every request is readable at the call
 * site, which makes reviewing the connection boundary easier.
 */
import { supabaseEnv } from './env';

export interface SbResponse<T> {
  ok: boolean;
  status: number;
  data: T | null;
  error: { message: string; code?: string } | null;
}

function baseHeaders(): Record<string, string> {
  const { anonKey } = supabaseEnv();
  return {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  };
}

async function parseBody<T>(res: Response): Promise<{ data: T | null; error: SbResponse<T>['error'] }> {
  const text = await res.text();
  if (!text) return { data: null, error: null };
  try {
    const json = JSON.parse(text);
    if (res.ok) return { data: json as T, error: null };
    const message = typeof json?.message === 'string' ? json.message : 'supabase_error';
    const code = typeof json?.code === 'string' ? json.code : undefined;
    return { data: null, error: { message, code } };
  } catch {
    if (res.ok) return { data: text as unknown as T, error: null };
    return { data: null, error: { message: text.slice(0, 200) || 'supabase_error' } };
  }
}

// ---------------------------------------------------------------------------
// Auth health — unauthenticated-level status from GoTrue.
// ---------------------------------------------------------------------------
export async function authHealth(): Promise<SbResponse<{ version?: string; name?: string }>> {
  const { url } = supabaseEnv();
  const res = await fetch(`${url}/auth/v1/health`, { headers: baseHeaders(), cache: 'no-store' });
  const { data, error } = await parseBody<{ version?: string; name?: string }>(res);
  return { ok: res.ok, status: res.status, data, error };
}

// ---------------------------------------------------------------------------
// Storage — buckets + objects.
// ---------------------------------------------------------------------------
export interface Bucket { id: string; name: string; public: boolean }

export async function listBuckets(): Promise<SbResponse<Bucket[]>> {
  const { url } = supabaseEnv();
  const res = await fetch(`${url}/storage/v1/bucket`, { headers: baseHeaders(), cache: 'no-store' });
  const { data, error } = await parseBody<Bucket[]>(res);
  return { ok: res.ok, status: res.status, data, error };
}

// ---------------------------------------------------------------------------
// PostgREST — table CRUD.
//
// Note: table existence checks return 404 when the table isn't in the
// public schema cache, which PostgREST reports as PGRST205. That is a
// useful signal — treat it as "table absent", not as a transport error.
// ---------------------------------------------------------------------------
export async function selectOne<T = unknown>(table: string): Promise<SbResponse<T[]>> {
  const { url } = supabaseEnv();
  const res = await fetch(
    `${url}/rest/v1/${encodeURIComponent(table)}?select=*&limit=1`,
    { headers: baseHeaders(), cache: 'no-store' }
  );
  const { data, error } = await parseBody<T[]>(res);
  return { ok: res.ok, status: res.status, data, error };
}
