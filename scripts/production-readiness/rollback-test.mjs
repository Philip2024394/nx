#!/usr/bin/env node
/**
 * Sandbox rollback test: apply/snapshot/rollback/snapshot/compare
 *
 * Exercises the rollback mechanism end-to-end against 0061 (not yet applied
 * per nex_migration_log). Proves the apply→rollback round trip is clean
 * (schema-identical before vs after) for at least one migration pair.
 *
 * Sandbox only. Never touches prod.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';

const CONTAINER = 'supabase_db_nx';

function dockerExec(args, { input } = {}) {
  return execFileSync('docker', ['exec', ...(input ? ['-i'] : []), CONTAINER, ...args], {
    encoding: 'utf8',
    input,
    stdio: input ? ['pipe', 'pipe', 'pipe'] : ['ignore', 'pipe', 'pipe'],
  });
}

function psqlQuery(q) {
  return dockerExec(['psql', '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1', '-c', q]).trim();
}
function psqlFile(localPath) {
  const sql = readFileSync(localPath, 'utf8');
  return dockerExec(['psql', '-U', 'postgres', '-d', 'postgres', '-At', '-v', 'ON_ERROR_STOP=1'], { input: sql }).trim();
}

function schemaFingerprint() {
  // Fingerprint = list of tables + columns + indexes + constraints on public schema
  const q = `
    select
      'T|' || tablename as item
    from pg_tables where schemaname='public'
    union all
    select
      'C|' || table_name || '.' || column_name || '|' || data_type || '|' || coalesce(column_default,'') || '|' || is_nullable
    from information_schema.columns where table_schema='public'
    union all
    select
      'I|' || indexname
    from pg_indexes where schemaname='public'
    union all
    select
      'K|' || conrelid::regclass::text || '|' || conname || '|' || pg_get_constraintdef(oid)
    from pg_constraint where connamespace='public'::regnamespace
    order by 1;
  `;
  return psqlQuery(q).split('\n').filter(Boolean);
}

function objectsMatching(pattern) {
  const q = `
    select 'T ' || tablename from pg_tables where schemaname='public' and tablename ~ '${pattern}'
    union all
    select 'I ' || indexname from pg_indexes where schemaname='public' and indexname ~ '${pattern}'
    union all
    select 'K ' || conname from pg_constraint where connamespace='public'::regnamespace and conname ~ '${pattern}'
    order by 1;
  `;
  return psqlQuery(q).split('\n').filter(Boolean);
}

const MIG = 'migrations/0061_city_category_mismatch_reviews.sql';
const RB  = 'migrations/0061_city_category_mismatch_reviews_rollback.sql';
const PATTERN = 'city_category_mismatch_reviews';

console.log('== ROLLBACK ROUND-TRIP TEST — 0061 ==');

// Verify 0061 not already applied
const beforeApplied = psqlQuery(`select exists (select 1 from nex_migration_log where id = '0061');`);
console.log(`nex_migration_log has 0061? ${beforeApplied}`);
if (beforeApplied === 't') {
  console.log('0061 already applied — aborting so we do not perturb state');
  process.exit(3);
}

// SNAPSHOT A (before)
console.log('\n[A] snapshot BEFORE apply');
const fpA = schemaFingerprint();
const objsA = objectsMatching(PATTERN);
console.log(`  schema objects: ${fpA.length}`);
console.log(`  objects matching /${PATTERN}/: ${objsA.length}`);

// APPLY 0061
console.log('\n[apply] 0061');
try {
  psqlFile(MIG);
  psqlQuery(`insert into nex_migration_log (id, source) values ('0061_test', 'rollback-test.mjs') on conflict (id) do nothing;`);
  console.log('  applied ok');
} catch (e) {
  console.error('  apply FAILED:', e.stderr?.toString() ?? e.message);
  process.exit(4);
}

// SNAPSHOT B (after apply)
console.log('\n[B] snapshot AFTER apply');
const fpB = schemaFingerprint();
const objsB = objectsMatching(PATTERN);
console.log(`  schema objects: ${fpB.length}`);
console.log(`  objects matching /${PATTERN}/: ${objsB.length}`);
console.log(`  new objects: ${JSON.stringify(objsB, null, 2)}`);

// ROLLBACK 0061
console.log('\n[rollback] 0061');
try {
  psqlFile(RB);
  psqlQuery(`delete from nex_migration_log where id = '0061_test';`);
  console.log('  rolled back ok');
} catch (e) {
  console.error('  rollback FAILED:', e.stderr?.toString() ?? e.message);
  process.exit(5);
}

// SNAPSHOT C (after rollback)
console.log('\n[C] snapshot AFTER rollback');
const fpC = schemaFingerprint();
const objsC = objectsMatching(PATTERN);
console.log(`  schema objects: ${fpC.length}`);
console.log(`  objects matching /${PATTERN}/: ${objsC.length}`);

// COMPARE A vs C
console.log('\n== COMPARISON ==');
const setA = new Set(fpA);
const setC = new Set(fpC);
const onlyInA = [...setA].filter((x) => !setC.has(x));
const onlyInC = [...setC].filter((x) => !setA.has(x));
console.log(`  only in BEFORE (should be 0): ${onlyInA.length}`);
console.log(`  only in AFTER  (should be 0): ${onlyInC.length}`);
if (onlyInA.length) console.log('    onlyInA[0..5]:', onlyInA.slice(0, 5));
if (onlyInC.length) console.log('    onlyInC[0..5]:', onlyInC.slice(0, 5));

const passed = onlyInA.length === 0 && onlyInC.length === 0 && objsC.length === 0;
console.log(`\n  verdict: ${passed ? 'PASS — schema round-trip is clean' : 'FAIL — schema drift after rollback'}`);

// TEST REAPPLY (forward idempotency)
console.log('\n[reapply] 0061 again');
try {
  psqlFile(MIG);
  console.log('  reapply ok');
} catch (e) {
  console.error('  reapply FAILED:', e.stderr?.toString() ?? e.message);
}
// second rollback to leave state clean
psqlFile(RB);
console.log('  final rollback ok');

const fpD = schemaFingerprint();
const onlyInAD = [...new Set(fpA)].filter((x) => !new Set(fpD).has(x));
const onlyInDA = [...new Set(fpD)].filter((x) => !new Set(fpA).has(x));
console.log(`  FINAL drift (should be 0): onlyInA=${onlyInAD.length}, onlyInD=${onlyInDA.length}`);

// ARTEFACT
mkdirSync('docs/artefacts/production-readiness', { recursive: true });
writeFileSync('docs/artefacts/production-readiness/rollback-test-0061.json', JSON.stringify({
  ts: new Date().toISOString(),
  migration: '0061',
  fpCountBefore: fpA.length,
  fpCountAfter: fpB.length,
  fpCountAfterRollback: fpC.length,
  objectsCreatedByApply: objsB.length,
  objectsAfterRollback: objsC.length,
  onlyInA: onlyInA.slice(0, 20),
  onlyInC: onlyInC.slice(0, 20),
  passed,
  finalDriftA: onlyInAD.slice(0, 20),
  finalDriftD: onlyInDA.slice(0, 20),
}, null, 2));
console.log('\nartefact: docs/artefacts/production-readiness/rollback-test-0061.json');

process.exit(passed ? 0 : 6);
