// Read-only: count nex_id.* audit events and show the most recent.
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEX_SUPABASE_URL;
const key = process.env.NEX_SUPABASE_SERVICE_ROLE;
if (!url || !key) {
  console.error('missing env');
  process.exit(2);
}
const db = createClient(url, key, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const actions = [
  'nex_id.created',
  'nex_id.claimed',
  'nex_id.reset',
  'nex_id.deleted',
  'nex_id.suspended',
  'nex_id.restored',
];
const counts = {};
for (const a of actions) {
  const { count } = await db
    .from('hq_audit_events')
    .select('*', { count: 'exact', head: true })
    .eq('action', a);
  counts[a] = count ?? 0;
}
const { data: latest } = await db
  .from('hq_audit_events')
  .select('at,action,actor_nex_id,details')
  .in('action', actions)
  .order('at', { ascending: false })
  .limit(3);
console.log(JSON.stringify({ counts, latest }, null, 2));
