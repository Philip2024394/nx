// One-off, read-only inspection of all HQ-related tables on the
// canonical Supabase project. Reports which tables exist and which
// are missing. No writes.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEX_SUPABASE_URL;
const key = process.env.NEX_SUPABASE_SERVICE_ROLE;
if (!url || !key) {
  console.error('missing NEX_SUPABASE_URL or NEX_SUPABASE_SERVICE_ROLE');
  process.exit(2);
}
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const tables = [
  'hq_bootstrap_state',
  'hq_bootstrap_tokens',
  'hq_role_grants',
  'hq_elevations',
  'hq_audit_events',
  'hq_operations',
];
const results = {};
for (const t of tables) {
  const { count, error } = await db.from(t).select('*', { count: 'exact', head: true });
  results[t] = error ? `MISSING (${error.message})` : `exists (rows ≈ ${count ?? 0})`;
}
console.log(JSON.stringify({ project_url: url, tables: results }, null, 2));
