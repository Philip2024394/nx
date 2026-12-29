#!/usr/bin/env node
/**
 * One-off HQ state inspector — read-only.
 *
 * Reports:
 *   • bootstrap sealed state
 *   • count + role summary of hq_role_grants
 *   • any super_admin grants (nex_id + grant time)
 *
 * No writes. No mutations. Owner may run to see what's blocking /hq.
 */
import { createClient } from '@supabase/supabase-js';

const url = process.env.NEX_SUPABASE_URL;
const serviceRole = process.env.NEX_SUPABASE_SERVICE_ROLE;
if (!url || !serviceRole) {
  console.error('missing NEX_SUPABASE_URL or NEX_SUPABASE_SERVICE_ROLE');
  process.exit(2);
}

const db = createClient(url, serviceRole, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const state = await db.from('hq_bootstrap_state').select('*').maybeSingle();
console.log('bootstrap_state:', JSON.stringify(state.data, null, 2), 'err:', state.error?.message ?? null);

const grants = await db.from('hq_role_grants').select('id, grantee_nex_id, role, granted_at, revoked_at');
console.log('grants_count:', grants.data?.length ?? 0, 'err:', grants.error?.message ?? null);
if (grants.data?.length) {
  console.log('grants:', JSON.stringify(grants.data, null, 2));
}

const tokens = await db.from('hq_bootstrap_tokens').select('id, bound_nex_id, bound_email, issued_at, expires_at, consumed_at');
console.log('bootstrap_tokens_count:', tokens.data?.length ?? 0);
if (tokens.data?.length) {
  console.log('tokens:', JSON.stringify(tokens.data, null, 2));
}
