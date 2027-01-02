#!/usr/bin/env node
/**
 * READ-ONLY introspection of canonical Supabase project.
 * Reports: schema tables, storage buckets, applied-migration log, row counts.
 * Does NOT write. Does NOT apply anything. Safe against sealed stop.
 */
import { createClient } from '@supabase/supabase-js';
import { readFileSync, existsSync } from 'node:fs';

// Load .env.local manually (no dotenv dependency).
if (existsSync('.env.local')) {
  const raw = readFileSync('.env.local', 'utf8');
  for (const line of raw.split('\n')) {
    const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

const URL = process.env.NEX_SUPABASE_URL;
const KEY = process.env.NEX_SUPABASE_SERVICE_ROLE;
const REF = process.env.NEX_SUPABASE_PROJECT_REF;

if (!URL || !KEY) {
  console.error('missing NEX_SUPABASE_URL or NEX_SUPABASE_SERVICE_ROLE');
  process.exit(2);
}

console.log(`\n== canonical project ${REF} ==\n${URL}\n`);

const c = createClient(URL, KEY, { auth: { persistSession: false } });

// 1. Storage buckets
const buckets = await c.storage.listBuckets();
console.log('-- storage buckets --');
if (buckets.error) console.log('err:', buckets.error.message);
else for (const b of buckets.data ?? []) console.log(`  ${b.name}  public=${b.public}`);

// 2. Migration log (if exists)
console.log('\n-- nex_migration_log --');
const log = await c.from('nex_migration_log').select('id, applied_at, source').order('applied_at', { ascending: true });
if (log.error) console.log('  (not present or error):', log.error.message);
else for (const row of log.data ?? []) console.log(`  ${row.id}  ${row.applied_at}  ${row.source}`);

// 3. Known tables — check existence + row count via HEAD count
const probes = [
  'users', 'sessions', 'products', 'product_variants',
  'subscriptions', 'entitlements', 'conversations', 'messages',
  'quote_requests', 'statuses', 'status_views', 'status_mentions',
  'hire_enquiries', 'work_orders', 'project_reviews',
  'link_pages', 'link_page_backgrounds', 'link_page_locations',
  'support_requests', 'nex_registrations', 'error_log',
  'hq_operations_ledger', 'hq_managed_accounts', 'payment_cards',
  'city_environments', 'city_streets', 'city_placements',
  'door_knocker_campaigns',
];

console.log('\n-- table probes (HEAD count) --');
for (const t of probes) {
  const r = await c.from(t).select('*', { count: 'exact', head: true });
  if (r.error) console.log(`  ${t.padEnd(28)}  MISSING/ERR  ${r.error.code ?? ''} ${r.error.message}`);
  else console.log(`  ${t.padEnd(28)}  rows=${r.count ?? '?'}`);
}

// 4. users.extended column probe (L-3)
console.log('\n-- users.extended column (0058) --');
const ext = await c.from('users').select('extended').limit(1);
if (ext.error) console.log('  MISSING:', ext.error.code, ext.error.message);
else console.log('  present, sample keys:', ext.data && ext.data[0] ? Object.keys(ext.data[0]) : '(no rows)');

console.log('\n== done ==\n');
