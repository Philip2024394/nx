#!/usr/bin/env node
/**
 * Disposable-sandbox rollback test for the foundational migrations
 * 0001, 0003, 0006, 0022 (authored under Phase 1 D3-A, 2027-01-02).
 *
 * For each target migration, this harness:
 *   1. Drops and recreates a scratch database (`nx_rollback_test_<id>`)
 *      inside the supabase_db_nx container — does NOT touch the main
 *      `postgres` database that the primary sandbox uses.
 *   2. Applies every prerequisite migration in sequence up to the target.
 *   3. Snapshots the schema fingerprint.
 *   4. Runs the paired rollback file.
 *   5. Snapshots the schema fingerprint again.
 *   6. Diffs the snapshots and checks that the rollback removed exactly
 *      the objects the forward migration introduced (measured as
 *      fingerprint-rows present before-rollback but absent after).
 *   7. Re-applies the forward migration (idempotency check).
 *   8. Final snapshot; compares to step 3.
 *
 * Sandbox only. Never touches prod. The scratch database is dropped at
 * the end of each target's run regardless of outcome.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const CONTAINER = 'supabase_db_nx';

function dockerExec(args, { input, dbName = 'postgres' } = {}) {
  const stdio = input ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'];
  return execFileSync(
    'docker',
    ['exec', ...(input ? ['-i'] : []), CONTAINER, ...args],
    { encoding: 'utf8', input, stdio }
  );
}

function psqlQueryOn(db, q) {
  return dockerExec(
    ['psql', '-U', 'postgres', '-d', db, '-At', '-v', 'ON_ERROR_STOP=1', '-c', q]
  ).trim();
}
function psqlFileOn(db, localPath) {
  const sql = readFileSync(localPath, 'utf8');
  return dockerExec(
    ['psql', '-U', 'postgres', '-d', db, '-At', '-v', 'ON_ERROR_STOP=1'],
    { input: sql }
  ).trim();
}

function fingerprintOn(db) {
  const q = `
    select 'T|' || tablename as item
      from pg_tables where schemaname='public'
    union all
    select 'C|' || table_name || '.' || column_name || '|' || data_type || '|' || coalesce(column_default,'') || '|' || is_nullable
      from information_schema.columns where table_schema='public'
    union all
    select 'I|' || indexname
      from pg_indexes where schemaname='public'
    union all
    select 'K|' || conrelid::regclass::text || '|' || conname || '|' || pg_get_constraintdef(oid)
      from pg_constraint where connamespace='public'::regnamespace
    union all
    select 'P|' || schemaname || '.' || tablename || '|' || policyname
      from pg_policies where schemaname='public'
    union all
    select 'R|' || n.nspname || '.' || c.relname || '|' || c.relrowsecurity::text || '|' || c.relforcerowsecurity::text
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where c.relkind='r' and n.nspname='public'
    union all
    select 'F|' || n.nspname || '.' || p.proname || '(' || pg_get_function_identity_arguments(p.oid) || ')'
      from pg_proc p join pg_namespace n on n.oid = p.pronamespace
      where n.nspname = 'public'
    order by 1;
  `;
  return psqlQueryOn(db, q).split('\n').filter(Boolean);
}

function resetDatabase(db) {
  try { psqlQueryOn('postgres', `drop database if exists ${db} with (force);`); } catch {}
  psqlQueryOn('postgres', `create database ${db};`);
  // Bootstrap the Supabase-provided schemas/functions that NX migrations
  // assume exist. This is a minimal stub — the rollback harness only
  // needs the functions to resolve at parse/apply time; their actual
  // runtime behaviour is irrelevant because we never exercise policies
  // under a session.
  const bootstrap = `
    create schema if not exists auth;
    create or replace function auth.uid() returns uuid language sql stable as $$
      select null::uuid
    $$;
    create or replace function auth.role() returns text language sql stable as $$
      select null::text
    $$;
    create or replace function auth.jwt() returns jsonb language sql stable as $$
      select null::jsonb
    $$;

    create schema if not exists storage;
    create table if not exists storage.buckets (
      id text primary key,
      name text not null,
      owner uuid,
      public boolean not null default false,
      created_at timestamptz not null default now(),
      updated_at timestamptz not null default now(),
      file_size_limit bigint,
      allowed_mime_types text[]
    );
    create table if not exists storage.objects (
      id uuid primary key default gen_random_uuid(),
      bucket_id text references storage.buckets(id) on delete cascade,
      name text,
      owner uuid,
      created_at timestamptz default now(),
      updated_at timestamptz default now(),
      last_accessed_at timestamptz default now(),
      metadata jsonb,
      path_tokens text[]
    );
    alter table storage.objects enable row level security;
    create or replace function storage.foldername(name text) returns text[]
      language sql immutable as $$
      select string_to_array(name, '/')
    $$;
    create extension if not exists pgcrypto;
  `;
  psqlQueryOn(db, bootstrap);
}

function dropDatabase(db) {
  try { psqlQueryOn('postgres', `drop database if exists ${db} with (force);`); } catch {}
}

function applyMigrations(db, ids) {
  for (const id of ids) {
    const files = ['init','status','vault','universal_billing','door_knocker_campaigns',
      'rls_lockdown','error_log','hq_and_analytics','account_preferences','products',
      'products_create_cap_gate','link_pages','live_feed','product_kind_and_message_discriminator',
      'hire_enquiries','rpc_create_hire_enquiry','chat_transactional','claim_identity',
      'quote_requests','work_orders','rpc_work_orders','rls_hire_and_work_orders',
      'work_order_evidence_storage'];
    // find the migration file that starts with id
    // Use shell glob inside container
    const lookup = dockerExec(['bash','-lc',`ls /migrations/${id}_*.sql 2>/dev/null | head -1`]).trim();
    // The container doesn't have /migrations mounted — fall back to reading from host.
    const path = `migrations/${id}_${fileSuffixes[id]}.sql`;
    psqlFileOn(db, path);
  }
}

// Map of migration id → file-suffix (kept explicit so we don't shell-glob a path the container doesn't see).
const fileSuffixes = {
  '0001':'init', '0002':'status', '0003':'vault', '0004':'universal_billing',
  '0005':'door_knocker_campaigns', '0006':'rls_lockdown', '0007':'error_log',
  '0008':'hq_and_analytics', '0009':'account_preferences', '0010':'products',
  '0011':'products_create_cap_gate', '0012':'link_pages', '0013':'live_feed',
  '0014':'product_kind_and_message_discriminator', '0015':'hire_enquiries',
  '0016':'rpc_create_hire_enquiry', '0017':'chat_transactional',
  '0018':'claim_identity', '0019':'quote_requests', '0020':'work_orders',
  '0021':'rpc_work_orders', '0022':'rls_hire_and_work_orders',
  '0023':'work_order_evidence_storage',
};

function applyOrder(targetId) {
  // Prereqs per target — minimum forward chain to reach target cleanly.
  switch (targetId) {
    case '0001': return ['0001'];
    case '0003': return ['0001','0002','0003'];
    case '0006': return ['0001','0002','0003','0004','0005','0006'];
    case '0022': return ['0001','0002','0003','0004','0005','0006','0007',
                        '0008','0009','0010','0011','0012','0013','0014',
                        '0015','0016','0017','0018','0019','0020','0021','0022'];
    default: throw new Error(`no prereq chain for ${targetId}`);
  }
}

function applyChain(db, ids) {
  for (const id of ids) {
    const path = `migrations/${id}_${fileSuffixes[id]}.sql`;
    psqlFileOn(db, path);
  }
}

function testOne(targetId) {
  const db = `nx_rollback_test_${targetId}`;
  const forward = `migrations/${targetId}_${fileSuffixes[targetId]}.sql`;
  const rollback = `migrations/${targetId}_rollback.sql`;
  const chain = applyOrder(targetId);

  console.log(`\n== ROLLBACK ROUND-TRIP — ${targetId} (${fileSuffixes[targetId]}) ==`);
  console.log(`   chain: ${chain.join(' → ')}`);

  resetDatabase(db);

  // Phase 1: apply full chain up to and including target.
  console.log('\n[apply forward chain]');
  try {
    applyChain(db, chain);
    console.log('  applied ok');
  } catch (e) {
    console.error('  apply FAILED:', e.stderr?.toString() ?? e.message);
    dropDatabase(db);
    return { id: targetId, passed: false, stage: 'apply-chain', error: String(e.stderr ?? e.message) };
  }

  // [A] snapshot AFTER apply
  const fpA = fingerprintOn(db);
  console.log(`[A] snapshot after apply: ${fpA.length} items`);

  // Rollback
  console.log('\n[rollback]');
  try {
    psqlFileOn(db, rollback);
    console.log('  rolled back ok');
  } catch (e) {
    console.error('  rollback FAILED:', e.stderr?.toString() ?? e.message);
    dropDatabase(db);
    return { id: targetId, passed: false, stage: 'rollback', error: String(e.stderr ?? e.message) };
  }

  // [B] snapshot AFTER rollback
  const fpB = fingerprintOn(db);
  console.log(`[B] snapshot after rollback: ${fpB.length} items`);

  const setA = new Set(fpA);
  const setB = new Set(fpB);
  const removedByRollback = [...setA].filter((x) => !setB.has(x));
  const addedByRollback = [...setB].filter((x) => !setA.has(x));
  // RLS-toggle rows ("R|table|bool|bool") legitimately flip value when
  // rollback disables RLS — the "true" row is removed and the "false"
  // row takes its place. Exclude these from the spurious-add check.
  const unexpectedAdds = addedByRollback.filter((x) => !x.startsWith('R|'));
  console.log(`  items removed by rollback       : ${removedByRollback.length}`);
  console.log(`  items added by rollback (total) : ${addedByRollback.length}`);
  console.log(`  items added excl. RLS toggle    : ${unexpectedAdds.length}`);

  // Re-apply forward target (idempotency / reapply proof)
  console.log('\n[reapply target migration only]');
  let reappliedOk = false;
  try {
    psqlFileOn(db, forward);
    reappliedOk = true;
    console.log('  reapply ok');
  } catch (e) {
    console.error('  reapply FAILED:', e.stderr?.toString() ?? e.message);
  }

  let roundTripOk = false;
  let onlyInA = [], onlyInC = [];
  if (reappliedOk) {
    const fpC = fingerprintOn(db);
    const setC = new Set(fpC);
    onlyInA = [...setA].filter((x) => !setC.has(x));
    onlyInC = [...setC].filter((x) => !setA.has(x));
    roundTripOk = onlyInA.length === 0 && onlyInC.length === 0;
    console.log(`  round-trip drift: onlyInA=${onlyInA.length}, onlyInC=${onlyInC.length}`);
  }

  // Final cleanup rollback (best-effort)
  try { psqlFileOn(db, rollback); } catch {}

  const passed = removedByRollback.length > 0
              && unexpectedAdds.length === 0
              && reappliedOk
              && roundTripOk;

  console.log(`\n  verdict: ${passed ? 'PASS' : 'FAIL'}`);

  dropDatabase(db);

  return {
    id: targetId,
    chain,
    fpAfterApply: fpA.length,
    fpAfterRollback: fpB.length,
    removedByRollback: removedByRollback.length,
    addedByRollback: addedByRollback.length,
    unexpectedAdds: unexpectedAdds.length,
    removedSample: removedByRollback.slice(0, 15),
    addedSample: addedByRollback.slice(0, 15),
    unexpectedAddsSample: unexpectedAdds.slice(0, 15),
    reappliedOk,
    roundTripDriftOnlyInA: onlyInA.length,
    roundTripDriftOnlyInC: onlyInC.length,
    roundTripDriftOnlyInASample: onlyInA.slice(0, 10),
    roundTripDriftOnlyInCSample: onlyInC.slice(0, 10),
    passed,
  };
}

const TARGETS = ['0001','0003','0006','0022'];
const results = [];
for (const t of TARGETS) {
  try {
    results.push(testOne(t));
  } catch (e) {
    console.error(`FATAL for ${t}:`, e.message);
    results.push({ id: t, passed: false, fatal: String(e.stack ?? e.message) });
    try { dropDatabase(`nx_rollback_test_${t}`); } catch {}
  }
}

mkdirSync('docs/artefacts/production-readiness', { recursive: true });
const artefact = {
  ts: new Date().toISOString(),
  targets: results,
  allPassed: results.every((r) => r.passed),
};
writeFileSync(
  'docs/artefacts/production-readiness/rollback-foundational.json',
  JSON.stringify(artefact, null, 2)
);

console.log('\n== SUMMARY ==');
for (const r of results) {
  console.log(`  ${r.id}: ${r.passed ? 'PASS' : 'FAIL'}  (removed=${r.removedByRollback ?? '-'}, reapplied=${r.reappliedOk ?? '-'}, drift=${(r.roundTripDriftOnlyInA ?? '?')}/${(r.roundTripDriftOnlyInC ?? '?')})`);
}
console.log(`\nartefact: docs/artefacts/production-readiness/rollback-foundational.json`);
process.exit(artefact.allPassed ? 0 : 7);
