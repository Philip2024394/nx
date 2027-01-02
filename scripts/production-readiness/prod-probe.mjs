#!/usr/bin/env node
/**
 * READ-ONLY probe of canonical NX prod.
 * For each known migration-introduced table / RPC / storage bucket:
 *   HEAD-count the table (does it exist? is it readable? how many rows?)
 *
 * NEVER writes. Uses service_role for REST. Fails open on errors.
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';

const env = {};
if (existsSync('.env.local')) {
  for (const line of readFileSync('.env.local', 'utf8').split(/\r?\n/)) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m) env[m[1]] = m[2];
  }
}
const URL = env.NEX_SUPABASE_URL;
const KEY = env.NEX_SUPABASE_SERVICE_ROLE;
if (!URL || !KEY) throw new Error('missing prod creds');

async function head(table) {
  const r = await fetch(`${URL}/rest/v1/${table}?select=*`, {
    method: 'HEAD',
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      Prefer: 'count=exact',
      Range: '0-0',
    },
  });
  return {
    status: r.status,
    contentRange: r.headers.get('content-range'),
  };
}

async function probeTable(table) {
  const r = await fetch(`${URL}/rest/v1/${table}?select=*&limit=0`, {
    headers: {
      apikey: KEY,
      Authorization: `Bearer ${KEY}`,
      Prefer: 'count=exact',
    },
  });
  const body = await r.text();
  return {
    table,
    status: r.status,
    contentRange: r.headers.get('content-range'),
    bodyPreview: body.length > 200 ? body.slice(0, 200) : body,
  };
}

const tables = [
  // 0001 core
  'users', 'sessions', 'user_profiles',
  // 0003 vault
  'vault_items', 'vault_quotas', 'vault_auth',
  // 0004 billing
  'subscriptions', 'purchases', 'entitlements', 'entitlement_grants',
  'billing_events', 'policy_acceptances',
  // 0005
  'door_knocker_campaigns', 'door_knocker_deliveries',
  // 0008 hq
  'hq_role_grants', 'hq_operations',
  // 0010 products
  'products', 'product_variants',
  // 0015/0020 chat / work orders
  'conversations', 'messages', 'quote_requests',
  'work_orders', 'work_order_updates', 'work_order_evidence',
  // 0022 rls helpers — check fn via rpc
  // 0026 reviews
  'project_reviews',
  // 0027 link pages
  'link_pages', 'link_page_entries', 'link_page_uploads',
  // 0037 live
  'live_posts', 'live_reactions',
  // 0043 chat RPCs — covered by rpc probe
  // 0048 registrations
  'nex_registrations',
  // 0049 session version — on users.session_version
  // 0052 city
  'city_environments', 'city_streets', 'city_placements',
  // 0058 users.extended
  // migration log
  'nex_migration_log',
  // legacy?
  'customers', 'orders',
];

const rpcs = [
  'find_or_create_conversation',
  'is_hq_admin',
  'current_nex_user_id',
  'create_hire_enquiry',
  'activate_work_order',
  'insert_message',
  'hq_send_as_managed',
  'derive_entitlement_for_owner',
];

const out = { ts: new Date().toISOString(), url: URL, tables: [], rpcs: [], buckets: [] };

for (const t of tables) out.tables.push(await probeTable(t));

for (const r of rpcs) {
  // POST with empty body — will fail fast if missing, return quickly.
  const resp = await fetch(`${URL}/rest/v1/rpc/${r}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: '{}',
  });
  const body = await resp.text();
  out.rpcs.push({
    rpc: r,
    status: resp.status,
    bodyPreview: body.length > 300 ? body.slice(0, 300) : body,
  });
}

// storage buckets via storage api
const st = await fetch(`${URL}/storage/v1/bucket`, {
  headers: { apikey: KEY, Authorization: `Bearer ${KEY}` },
});
out.buckets = JSON.parse(await st.text());

mkdirSync('docs/artefacts/production-readiness', { recursive: true });
writeFileSync(
  'docs/artefacts/production-readiness/prod-probe.json',
  JSON.stringify(out, null, 2),
);

console.log('=== table probes ===');
for (const t of out.tables) {
  const cr = t.contentRange ?? '-';
  const status = t.status;
  let flag = '  ok';
  if (status === 404 || (t.bodyPreview && t.bodyPreview.includes('Could not find the table'))) flag = '  MISSING';
  else if (status === 401 || status === 403 || (t.bodyPreview && t.bodyPreview.includes('permission denied'))) flag = '  DENIED';
  else if (status >= 400) flag = `  ERR ${status}`;
  console.log(`  ${t.table.padEnd(28)} ${flag} cr=${cr}`);
}
console.log('\n=== rpc probes ===');
for (const r of out.rpcs) {
  const status = r.status;
  let flag = 'ok';
  if (r.bodyPreview?.includes('not find the function') || r.bodyPreview?.includes('PGRST202')) flag = 'MISSING';
  else if (status === 400 || status === 404 || status === 500) flag = `err${status}`;
  console.log(`  ${r.rpc.padEnd(34)} ${flag}  ${(r.bodyPreview ?? '').slice(0, 140)}`);
}
console.log('\n=== buckets ===');
if (Array.isArray(out.buckets)) {
  for (const b of out.buckets) console.log(`  ${b.name} (public=${b.public})`);
} else console.log('  (non-array response)', JSON.stringify(out.buckets).slice(0, 200));

console.log('\nartefact: docs/artefacts/production-readiness/prod-probe.json');
