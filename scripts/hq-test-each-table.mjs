// Probe each HQ table with real SELECT and real INSERT shape to find
// which are in the schema cache and which are not.
import { createClient } from '@supabase/supabase-js';

const db = createClient(process.env.NEX_SUPABASE_URL, process.env.NEX_SUPABASE_SERVICE_ROLE, {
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
for (const t of tables) {
  const head = await db.from(t).select('*', { count: 'exact', head: true });
  const sel  = await db.from(t).select('*').limit(1);
  console.log(t.padEnd(25), 'head=', head.status, head.error?.code ?? 'ok',
              ' select=', sel.status, sel.error?.code ?? 'ok');
}
