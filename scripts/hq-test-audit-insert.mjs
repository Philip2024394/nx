// Read-ish: try a single audit insert via service role to diagnose PGRST205.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEX_SUPABASE_URL;
const key = process.env.NEX_SUPABASE_SERVICE_ROLE;
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const row = {
  id: crypto.randomUUID(),
  at: new Date().toISOString(),
  actor_nex_id: 'diagnostic-probe',
  actor_role: 'visitor',
  action: 'nex_id.created',
  target_table: 'users',
  target_id: 'diagnostic-probe',
  target_scope: null,
  details: { source: 'diagnostic', probe: true },
};

const ins = await db.from('hq_audit_events').insert(row);
console.log('insert:', JSON.stringify({ status: ins.status, error: ins.error }, null, 2));

const sel = await db
  .from('hq_audit_events')
  .select('id,at,action,actor_nex_id,details')
  .eq('id', row.id);
console.log('readback:', JSON.stringify(sel, null, 2));

// Clean up to keep the table empty.
if (!ins.error) {
  const del = await db.from('hq_audit_events').delete().eq('id', row.id);
  console.log('cleanup:', JSON.stringify({ status: del.status, error: del.error }, null, 2));
}
