#!/usr/bin/env node
/**
 * Sandbox RLS verification harness — two layers:
 *
 * Layer 1 (privilege gate): confirms that `anon` + `authenticated` roles
 *   have NO GRANTs on NX tables, i.e. any direct client connection is
 *   rejected at the privilege layer before RLS fires. This is the
 *   primary lockdown per migration 0044.
 *
 * Layer 2 (RLS policy fire): for each key table, temporarily GRANT to
 *   `authenticated` inside a transaction, SET ROLE authenticated, set
 *   request.jwt.claims + nex.user_id to simulate an authenticated user,
 *   run probes, ROLLBACK to revert the grant.
 *
 * Never uses service_role. Never touches prod. Sandbox only.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const CONTAINER = 'supabase_db_nx';
const UID_A = '11111111-1111-1111-1111-111111111111';
const UID_B = '22222222-2222-2222-2222-222222222222';
const UID_HQ = '33333333-3333-3333-3333-333333333333';

// Drop psql command-tag lines like BEGIN, SET, ROLLBACK, COMMIT, GRANT, etc.,
// so r.out contains only actual query result rows.
const TAG_RE = /^(BEGIN|COMMIT|ROLLBACK|SET|GRANT|REVOKE|INSERT\b.*|UPDATE\b.*|DELETE\b.*|DROP\b.*|CREATE\b.*|ALTER\b.*|NOTICE\b.*|WITH\b.*)$/;
function stripTags(s) {
  return s
    .split('\n')
    .filter((l) => !TAG_RE.test(l.trim()))
    .join('\n')
    .trim();
}

function sqlRaw(query) {
  try {
    const out = execFileSync(
      'docker',
      ['exec', '-i', CONTAINER, 'psql', '-U', 'postgres', '-d', 'postgres', '-At', '-q', '-v', 'ON_ERROR_STOP=1', '-c', query],
      { encoding: 'utf8', stdio: ['pipe', 'pipe', 'pipe'] },
    );
    return { ok: true, out: stripTags(out), err: '' };
  } catch (e) {
    return { ok: false, out: stripTags((e.stdout ?? '').toString()), err: (e.stderr ?? '').toString().trim() };
  }
}

// Run a probe AS authenticated, with grants temporarily present (rolled back)
function asAuth(uid, tables, body) {
  const claims = JSON.stringify({ sub: uid, role: 'authenticated' }).replace(/'/g, "''");
  const grants = tables.map((t) => `grant select, insert, update, delete on ${t} to authenticated;`).join('\n');
  const q = `
    begin;
    ${grants}
    set local role authenticated;
    set local "request.jwt.claims" = '${claims}';
    set local "nex.user_id" = '${uid}';
    ${body}
    rollback;
  `;
  return sqlRaw(q);
}

function probe(name, { run, expect }) {
  const r = run();
  const pass = expect(r);
  return { name, pass, status: pass ? 'PASS' : 'FAIL', actual: { out: r.out?.slice(0, 500), err: r.err?.slice(0, 500) } };
}

const results = [];

console.log('== RLS HARNESS — sandbox only ==');

// ===== SEED (as postgres with RLS off) =====
console.log('\n== SEED ==');
const seed = sqlRaw(`
  set local row_security = off;
  insert into users (id, nex_id, state, display_name) values
    ('${UID_A}', 'nex_a_test', 'claimed', 'A'),
    ('${UID_B}', 'nex_b_test', 'claimed', 'B'),
    ('${UID_HQ}', 'nex_hq_test', 'claimed', 'HQ')
    on conflict (id) do nothing;

  insert into conversations (id, owner_user_id, visitor_user_id, status, first_message_preview) values
    ('convo_ab_test', '${UID_A}', '${UID_B}', 'accepted', 'hi'),
    ('convo_a_only_test', '${UID_A}', '${UID_A}', 'accepted', 'a-only')
    on conflict (id) do nothing;

  insert into messages (id, conversation_id, sender_user_id, body) values
    ('msg_ab_a', 'convo_ab_test', '${UID_A}', 'hello from A'),
    ('msg_a_only', 'convo_a_only_test', '${UID_A}', 'private to A')
    on conflict (id) do nothing;

  insert into products (id, shop_user_id, name, price_minor, currency, published) values
    ('prod_a_priv', '${UID_A}', 'A private', 100, 'GBP', false),
    ('prod_a_pub', '${UID_A}', 'A public', 200, 'GBP', true)
    on conflict (id) do nothing;

  insert into vault_items (id, owner_id, kind, storage_path, size_bytes, mime_type) values
    (gen_random_uuid(), '${UID_A}', 'photo', 'vault-media/${UID_A}/a1.jpg', 1024, 'image/jpeg');

  insert into hq_role_grants (grantee_nex_id, role, grant_mechanism, granted_by_nex_id) values
    ('nex_hq_test', 'admin', 'bootstrap', 'nex_hq_test');
`);
console.log(seed.ok ? 'seed: ok' : `seed FAIL: ${seed.err}`);
if (!seed.ok) { console.error(seed.err); process.exit(1); }

// =====================================================================
// LAYER 1 — privilege gate: every NX table denies anon + authenticated
// =====================================================================
console.log('\n== LAYER 1: privilege gate ==');
const lockdownTables = [
  'users', 'sessions', 'conversations', 'messages', 'products',
  'vault_items', 'vault_quotas', 'vault_auth',
  'subscriptions', 'purchases', 'entitlements', 'entitlement_grants',
  'hire_enquiries', 'work_orders', 'work_order_updates', 'work_order_evidence',
  'quote_requests', 'link_pages', 'link_page_entries',
  'hq_role_grants', 'hq_operations', 'hq_audit_events', 'hq_bootstrap_state', 'hq_elevations',
  'nex_registrations',
];

for (const tbl of lockdownTables) {
  results.push(probe(`L1_anon_denied_${tbl}`, {
    run: () => {
      const q = `begin; set local role anon; select 1 from ${tbl} limit 1; rollback;`;
      return sqlRaw(q);
    },
    expect: (r) => !r.ok && r.err.includes('permission denied'),
  }));
  results.push(probe(`L1_authenticated_denied_${tbl}`, {
    run: () => {
      const q = `begin; set local role authenticated; select 1 from ${tbl} limit 1; rollback;`;
      return sqlRaw(q);
    },
    expect: (r) => !r.ok && r.err.includes('permission denied'),
  }));
}

// =====================================================================
// LAYER 2 — RLS policy correctness (temp grant inside rolled-back tx)
// =====================================================================
console.log('\n== LAYER 2: RLS policy correctness ==');

// P1: B cannot see A's users row (auth.uid() scoped)
results.push(probe('L2_users_read_other_filtered', {
  run: () => asAuth(UID_B, ['users'], `select id from users where id = '${UID_A}';`),
  expect: (r) => r.ok && r.out === '',
}));

// P2: B can see own users row
results.push(probe('L2_users_read_own_ok', {
  run: () => asAuth(UID_B, ['users'], `select id from users where id = '${UID_B}';`),
  expect: (r) => r.ok && r.out === UID_B,
}));

// P3: B (visitor) can see shared conv
results.push(probe('L2_convo_visitor_visible', {
  run: () => asAuth(UID_B, ['conversations'], `select id from conversations where id = 'convo_ab_test';`),
  expect: (r) => r.ok && r.out === 'convo_ab_test',
}));

// P4: B cannot see A-only conv
results.push(probe('L2_convo_other_hidden', {
  run: () => asAuth(UID_B, ['conversations'], `select id from conversations where id = 'convo_a_only_test';`),
  expect: (r) => r.ok && r.out === '',
}));

// P5: B cannot see A-only messages
results.push(probe('L2_messages_other_hidden', {
  run: () => asAuth(UID_B, ['messages','conversations'], `select id from messages where conversation_id = 'convo_a_only_test';`),
  expect: (r) => r.ok && r.out === '',
}));

// P6: B cannot spoof a message as A
results.push(probe('L2_messages_spoof_rejected', {
  run: () => asAuth(UID_B, ['messages','conversations'], `insert into messages (id, conversation_id, sender_user_id, body) values ('msg_spoof', 'convo_ab_test', '${UID_A}', 'faked');`),
  expect: (r) => !r.ok && (r.err.includes('row-level security') || r.err.includes('violates')),
}));

// P7: B can see A's published product
results.push(probe('L2_products_published_visible', {
  run: () => asAuth(UID_B, ['products'], `select id from products where id = 'prod_a_pub';`),
  expect: (r) => r.ok && r.out === 'prod_a_pub',
}));

// P8: B cannot see A's unpublished product
results.push(probe('L2_products_unpublished_hidden', {
  run: () => asAuth(UID_B, ['products'], `select id from products where id = 'prod_a_priv';`),
  expect: (r) => r.ok && r.out === '',
}));

// P9: B cannot insert product spoofing A
results.push(probe('L2_products_spoof_rejected', {
  run: () => asAuth(UID_B, ['products'], `insert into products (id, shop_user_id, name, price_minor, currency, published) values ('prod_spoof', '${UID_A}', 'spoof', 999, 'GBP', true);`),
  expect: (r) => !r.ok && (r.err.includes('row-level security') || r.err.includes('violates')),
}));

// P10: B cannot update A's product (UPDATE affects 0 rows under RLS filter)
results.push(probe('L2_products_update_other_zero', {
  run: () => asAuth(UID_B, ['products'], `with u as (update products set name = 'defaced' where id = 'prod_a_pub' returning id) select count(*) from u;`),
  expect: (r) => r.ok && r.out === '0',
}));

// P11: B cannot delete A's product
results.push(probe('L2_products_delete_other_zero', {
  run: () => asAuth(UID_B, ['products'], `with u as (delete from products where id = 'prod_a_pub' returning id) select count(*) from u;`),
  expect: (r) => r.ok && r.out === '0',
}));

// P12: B cannot read A's vault item
results.push(probe('L2_vault_other_hidden', {
  run: () => asAuth(UID_B, ['vault_items'], `select count(*) from vault_items where owner_id = '${UID_A}';`),
  expect: (r) => r.ok && r.out === '0',
}));

// P13: B cannot spoof vault item as A
results.push(probe('L2_vault_spoof_rejected', {
  run: () => asAuth(UID_B, ['vault_items'], `insert into vault_items (id, owner_id, kind, storage_path, size_bytes, mime_type) values (gen_random_uuid(), '${UID_A}', 'photo', 'vault-media/${UID_A}/spoof.jpg', 1, 'image/jpeg');`),
  expect: (r) => !r.ok && (r.err.includes('row-level security') || r.err.includes('violates')),
}));

// P14: A can see own vault item
results.push(probe('L2_vault_own_visible', {
  run: () => asAuth(UID_A, ['vault_items'], `select count(*) from vault_items where owner_id = '${UID_A}';`),
  expect: (r) => r.ok && Number(r.out) >= 1,
}));

// P15: unauthenticated (no claim, no nex.user_id) sees nothing
results.push(probe('L2_unauth_vault_empty', {
  run: () => {
    const q = `
      begin;
      grant select on vault_items to authenticated;
      set local role authenticated;
      select count(*) from vault_items;
      rollback;
    `;
    return sqlRaw(q);
  },
  expect: (r) => r.ok && r.out === '0',
}));

// =====================================================================
// LAYER 3 — is_hq_admin helper
// =====================================================================
console.log('\n== LAYER 3: HQ admin helper ==');
results.push(probe('L3_is_hq_admin_true_for_hq', {
  run: () => sqlRaw(`select is_hq_admin('${UID_HQ}');`),
  expect: (r) => r.ok && r.out === 't',
}));
results.push(probe('L3_is_hq_admin_false_for_A', {
  run: () => sqlRaw(`select is_hq_admin('${UID_A}');`),
  expect: (r) => r.ok && r.out === 'f',
}));
results.push(probe('L3_is_hq_admin_null_safe', {
  run: () => sqlRaw(`select is_hq_admin(null::uuid);`),
  expect: (r) => r.ok && r.out === 'f',
}));

// =====================================================================
// LAYER 4 — nex.user_id plumbing
// =====================================================================
console.log('\n== LAYER 4: current_nex_user_id() resolves from session GUC ==');
results.push(probe('L4_current_nex_user_id_resolves', {
  run: () => sqlRaw(`begin; set local "nex.user_id" = '${UID_A}'; select current_nex_user_id()::text; rollback;`),
  expect: (r) => r.ok && r.out === UID_A,
}));
results.push(probe('L4_current_nex_user_id_null_when_unset', {
  run: () => sqlRaw(`begin; select current_nex_user_id(); rollback;`),
  expect: (r) => r.ok && r.out === '',
}));
results.push(probe('L4_current_nex_user_id_null_when_invalid_uuid', {
  run: () => sqlRaw(`begin; set local "nex.user_id" = 'not-a-uuid'; select current_nex_user_id(); rollback;`),
  expect: (r) => r.ok && r.out === '',
}));

// ===== CLEANUP =====
console.log('\n== CLEANUP ==');
const cleanup = sqlRaw(`
  set local row_security = off;
  delete from hq_role_grants where grantee_nex_id in ('nex_a_test','nex_b_test','nex_hq_test');
  delete from vault_items where owner_id in ('${UID_A}','${UID_B}','${UID_HQ}');
  delete from messages where id in ('msg_ab_a','msg_a_only','msg_spoof','msg_b1');
  delete from products where id in ('prod_a_priv','prod_a_pub','prod_spoof');
  delete from conversations where id in ('convo_ab_test','convo_a_only_test');
  delete from users where id in ('${UID_A}','${UID_B}','${UID_HQ}');
`);
console.log(cleanup.ok ? 'cleanup: ok' : `cleanup fail: ${cleanup.err}`);

// ===== REPORT =====
const byLayer = {};
for (const r of results) {
  const layer = r.name.split('_')[0];
  byLayer[layer] ??= { pass: 0, fail: 0, total: 0 };
  byLayer[layer].total++;
  if (r.pass) byLayer[layer].pass++; else byLayer[layer].fail++;
}

console.log('\n== RESULTS ==');
for (const r of results) {
  console.log(`  [${r.status}] ${r.name}`);
  if (!r.pass) {
    if (r.actual.out) console.log(`         out: ${r.actual.out}`);
    if (r.actual.err) console.log(`         err: ${r.actual.err}`);
  }
}
console.log(`\n  by layer:`, byLayer);
const passed = results.filter((r) => r.pass).length;
const failed = results.length - passed;
console.log(`  total=${results.length}  pass=${passed}  fail=${failed}`);

mkdirSync('docs/artefacts/production-readiness', { recursive: true });
writeFileSync(
  'docs/artefacts/production-readiness/rls-harness.json',
  JSON.stringify({ ts: new Date().toISOString(), total: results.length, passed, failed, byLayer, results }, null, 2),
);
console.log('\nartefact: docs/artefacts/production-readiness/rls-harness.json');

if (failed > 0) process.exit(2);
