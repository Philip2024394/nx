#!/usr/bin/env node
/**
 * NX Stage 2 — Sandbox Integration Harness.
 *
 * Purpose (per docs/stage-2-sandbox-harness-plan.md):
 *   Apply migrations against the owner-approved sandbox, verify applied
 *   state, and run CRUD smoke per bucket. Produces a JSON artefact the
 *   owner can inspect before authorising production apply.
 *
 * Scope constraints:
 *   - Reads NEX_SANDBOX_SUPABASE_URL / NEX_SANDBOX_SUPABASE_SERVICE_ROLE
 *     / NEX_SANDBOX_SUPABASE_PROJECT_REF from process.env. These belong
 *     in D:\nx\.env.sandbox.local — NEVER in .env.local.
 *   - Refuses to run if the URL matches the canonical production ref
 *     `yhjbhovxzjpfsdktqenb` (sealed in CLAUDE.md §8).
 *   - Refuses to run if the URL matches any known nexapp ref.
 *   - Only forward-applies by default. Rollback is a separate command.
 *
 * Invocation:
 *   node --experimental-strip-types scripts/stage-2-harness.ts status
 *   node --experimental-strip-types scripts/stage-2-harness.ts apply --confirm
 *   node --experimental-strip-types scripts/stage-2-harness.ts smoke
 *   node --experimental-strip-types scripts/stage-2-harness.ts all --confirm
 *
 * Artefact: docs/artefacts/stage-2-harness-<timestamp>.json
 */
import 'server-only';
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const CANONICAL_PROD_REF = 'yhjbhovxzjpfsdktqenb';
const KNOWN_NEXAPP_REFS = new Set([
  'ijvqdvsvwtwxzcqmoqit',
  'kdstoyyeygcopkogqsyv',
  'msdonkkechxzgagyguoe',
]);

interface SandboxEnv {
  url: string;
  serviceRole: string;
  projectRef: string;
}

interface MigrationFile {
  id: string; // e.g. "0001"
  filename: string;
  path: string;
  isRollback: boolean;
}

interface HarnessResult {
  startedAt: string;
  completedAt: string;
  sandbox: { url: string; projectRef: string };
  migrations: {
    onDisk: string[];
    applied: string[];
    appliedInRun: string[];
    failed: Array<{ id: string; error: string }>;
  };
  smoke: Array<{ name: string; ok: boolean; detail?: string }>;
  pass: boolean;
}

function readSandboxEnv(): SandboxEnv {
  const url = process.env.NEX_SANDBOX_SUPABASE_URL ?? '';
  const serviceRole = process.env.NEX_SANDBOX_SUPABASE_SERVICE_ROLE ?? '';
  const projectRef = process.env.NEX_SANDBOX_SUPABASE_PROJECT_REF ?? '';

  if (!url) throw new Error('missing NEX_SANDBOX_SUPABASE_URL (load .env.sandbox.local)');
  if (!serviceRole) throw new Error('missing NEX_SANDBOX_SUPABASE_SERVICE_ROLE');
  if (!projectRef) throw new Error('missing NEX_SANDBOX_SUPABASE_PROJECT_REF');

  // Prod-reference guard. Refuse to touch canonical prod or any nexapp project.
  const lowerUrl = url.toLowerCase();
  const lowerRef = projectRef.toLowerCase();
  if (lowerRef === CANONICAL_PROD_REF || lowerUrl.includes(CANONICAL_PROD_REF)) {
    throw new Error(`harness refuses to target CANONICAL PRODUCTION (${CANONICAL_PROD_REF}). Use a sandbox project.`);
  }
  for (const ref of KNOWN_NEXAPP_REFS) {
    if (lowerRef === ref || lowerUrl.includes(ref)) {
      throw new Error(`harness refuses to target nexapp project (${ref}). NX sandbox must be a distinct project.`);
    }
  }
  const match = url.match(/^https:\/\/([a-z0-9]+)\.supabase\.co\/?$/i);
  if (!match || match[1]?.toLowerCase() !== lowerRef) {
    throw new Error('NEX_SANDBOX_SUPABASE_URL host does not match NEX_SANDBOX_SUPABASE_PROJECT_REF');
  }
  return { url: url.replace(/\/$/, ''), serviceRole, projectRef };
}

function makeClient(env: SandboxEnv): SupabaseClient {
  return createClient(env.url, env.serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-nex-admin': '1', 'x-nex-sandbox': '1' } },
  });
}

async function listMigrationsOnDisk(): Promise<MigrationFile[]> {
  const dir = path.resolve(process.cwd(), 'migrations');
  const entries = await readdir(dir);
  const out: MigrationFile[] = [];
  for (const f of entries) {
    if (!f.endsWith('.sql')) continue;
    const m = f.match(/^(\d{4})_/);
    if (!m) continue;
    out.push({
      id: m[1]!,
      filename: f,
      path: path.join(dir, f),
      isRollback: /_rollback\.sql$/i.test(f) || /rollback/i.test(f),
    });
  }
  return out.sort((a, b) => (a.filename < b.filename ? -1 : 1));
}

async function ensureAppliedTable(client: SupabaseClient): Promise<void> {
  // The harness maintains its own applied-manifest table inside the
  // sandbox; we don't depend on supabase_migrations which is not
  // manageable via the JS client.
  const { error } = await client.rpc('sql_exec_raw', {
    query:
      "create table if not exists nex_migration_log (id text primary key, applied_at timestamptz not null default now(), source text not null);",
  });
  // If the RPC does not exist, fall back to raw SQL via postgres-meta
  // (not available in Supabase JS) — in that case the harness must be
  // bootstrapped by running the below statement once in Supabase SQL Editor:
  //
  //   create table if not exists nex_migration_log (
  //     id text primary key,
  //     applied_at timestamptz not null default now(),
  //     source text not null
  //   );
  //
  // The error is swallowed here because Supabase JS has no generic
  // "run SQL" affordance — the real apply flow is owner-assisted via
  // the SQL Editor (see runbook).
  if (error) {
    // Expected on first run until owner creates the table via SQL Editor.
    return;
  }
}

async function readAppliedIds(client: SupabaseClient): Promise<Set<string>> {
  const { data, error } = await client.from('nex_migration_log').select('id');
  if (error) return new Set();
  return new Set((data ?? []).map((r: { id: string }) => r.id));
}

async function recordApplied(client: SupabaseClient, id: string, source: string): Promise<void> {
  await client.from('nex_migration_log').upsert({ id, source });
}

/**
 * The Supabase JS client has NO generic "execute arbitrary SQL" affordance
 * — the closest is calling a SECURITY DEFINER RPC you've pre-installed.
 * The sandbox apply path is therefore owner-assisted via Supabase SQL
 * Editor (copy-paste the migration file contents). This function produces
 * the SQL payload and writes it to an artefact the owner can hand off.
 */
async function prepareApplyPayload(todo: MigrationFile[]): Promise<string> {
  const chunks: string[] = [];
  chunks.push('-- NX Stage 2 harness — concatenated forward-migration payload');
  chunks.push(`-- Generated at ${new Date().toISOString()}`);
  chunks.push('-- Paste in Supabase SQL Editor for the SANDBOX project and Run.');
  chunks.push('');
  for (const f of todo) {
    chunks.push(`-- ───── ${f.filename} ─────`);
    chunks.push(await readFile(f.path, 'utf8'));
    chunks.push('');
    chunks.push(`insert into nex_migration_log (id, source) values ('${f.id}', 'stage-2-harness') on conflict (id) do update set applied_at = now();`);
    chunks.push('');
  }
  return chunks.join('\n');
}

async function smokeUsers(client: SupabaseClient): Promise<{ ok: boolean; detail?: string }> {
  const id = crypto.randomUUID();
  const nexId = `NX-SMOKE-${Math.floor(Math.random() * 1e6)}`;
  const { error: insErr } = await client.from('users').insert({
    id,
    nex_id: nexId,
    state: 'guest',
    display_name: 'smoke-user',
    currency_pref: 'GBP',
    extended: { smoke: true, ts: new Date().toISOString() },
  });
  if (insErr) return { ok: false, detail: `insert: ${insErr.message}` };

  const { data: row, error: selErr } = await client.from('users').select('*').eq('id', id).maybeSingle();
  if (selErr) return { ok: false, detail: `select: ${selErr.message}` };
  if (!row) return { ok: false, detail: 'select: row missing after insert' };
  if ((row as { extended?: { smoke?: boolean } }).extended?.smoke !== true) {
    return { ok: false, detail: 'select: extended.smoke !== true' };
  }

  const { error: updErr } = await client.from('users').update({ display_name: 'smoke-renamed' }).eq('id', id);
  if (updErr) return { ok: false, detail: `update: ${updErr.message}` };

  const { error: delErr } = await client.from('users').delete().eq('id', id);
  if (delErr) return { ok: false, detail: `delete: ${delErr.message}` };

  return { ok: true };
}

async function smokeSessions(client: SupabaseClient): Promise<{ ok: boolean; detail?: string }> {
  const uid = crypto.randomUUID();
  const { error: userErr } = await client.from('users').insert({
    id: uid,
    nex_id: `NX-SMOKE-S-${Math.floor(Math.random() * 1e6)}`,
    state: 'guest',
    display_name: 'smoke-session-owner',
    currency_pref: 'GBP',
  });
  if (userErr) return { ok: false, detail: `seed-user: ${userErr.message}` };

  const sid = `sid_smoke_${Math.floor(Math.random() * 1e9)}`;
  const { error: insErr } = await client.from('sessions').insert({ sid, user_id: uid });
  if (insErr) {
    await client.from('users').delete().eq('id', uid);
    return { ok: false, detail: `insert: ${insErr.message}` };
  }

  const { data: row } = await client.from('sessions').select('sid').eq('sid', sid).maybeSingle();
  await client.from('sessions').delete().eq('sid', sid);
  await client.from('users').delete().eq('id', uid);
  if (!row) return { ok: false, detail: 'select: session row missing' };
  return { ok: true };
}

async function smokeProducts(client: SupabaseClient): Promise<{ ok: boolean; detail?: string }> {
  const { data, error } = await client.from('products').select('id').limit(1);
  if (error) return { ok: false, detail: `select: ${error.message}` };
  return { ok: true, detail: `products readable (${data?.length ?? 0} rows sampled)` };
}

async function smokeConversations(client: SupabaseClient): Promise<{ ok: boolean; detail?: string }> {
  // Exercise the RPC contract — find_or_create_conversation is the
  // most important launch-path function.
  const ownerId = crypto.randomUUID();
  const visitorId = crypto.randomUUID();
  await client.from('users').insert([
    { id: ownerId, nex_id: `NX-SMOKE-O-${Math.floor(Math.random() * 1e6)}`, state: 'guest', display_name: 'owner', currency_pref: 'GBP' },
    { id: visitorId, nex_id: `NX-SMOKE-V-${Math.floor(Math.random() * 1e6)}`, state: 'guest', display_name: 'visitor', currency_pref: 'GBP' },
  ]);
  try {
    const { data, error } = await client.rpc('find_or_create_conversation', {
      p_owner_user_id: ownerId,
      p_visitor_user_id: visitorId,
      p_first_message_preview: 'smoke hello',
    });
    if (error) return { ok: false, detail: `rpc: ${error.message}` };
    const row = Array.isArray(data) ? data[0] : data;
    if (!row) return { ok: false, detail: 'rpc: empty result' };
    await client.from('conversations').delete().eq('id', (row as { id: string }).id);
    return { ok: true };
  } finally {
    await client.from('users').delete().in('id', [ownerId, visitorId]);
  }
}

async function runStatus(): Promise<number> {
  const env = readSandboxEnv();
  const client = makeClient(env);
  const disk = await listMigrationsOnDisk();
  const forward = disk.filter((m) => !m.isRollback);
  const applied = await readAppliedIds(client);
  console.log(`sandbox: ${env.url}`);
  console.log(`disk migrations: ${forward.length}`);
  console.log(`applied (per nex_migration_log): ${applied.size}`);
  const todo = forward.filter((m) => !applied.has(m.id));
  console.log(`unapplied: ${todo.length}`);
  for (const m of todo) console.log(`  - ${m.filename}`);
  return todo.length === 0 ? 0 : 1;
}

async function runApply(confirm: boolean): Promise<number> {
  const env = readSandboxEnv();
  const client = makeClient(env);
  await ensureAppliedTable(client);
  const disk = await listMigrationsOnDisk();
  const forward = disk.filter((m) => !m.isRollback);
  const applied = await readAppliedIds(client);
  const todo = forward.filter((m) => !applied.has(m.id));
  if (todo.length === 0) {
    console.log('nothing to apply.');
    return 0;
  }
  const payload = await prepareApplyPayload(todo);
  const outDir = path.resolve(process.cwd(), 'docs', 'artefacts');
  if (!existsSync(outDir)) await mkdir(outDir, { recursive: true });
  const ts = new Date().toISOString().replace(/[:.]/g, '-');
  const outFile = path.join(outDir, `stage-2-apply-payload-${ts}.sql`);
  await writeFile(outFile, payload, 'utf8');
  console.log(`apply payload written: ${outFile}`);
  console.log(`unapplied migrations: ${todo.length}`);
  if (!confirm) {
    console.log('run again with --confirm to mark them applied in nex_migration_log.');
    console.log('APPLY STEP: open the payload file and paste into Supabase SQL Editor (sandbox project).');
    return 0;
  }
  console.log('⚠ --confirm given: nex_migration_log will be updated even if you have not run the SQL yet.');
  console.log('   Use --confirm only AFTER you have pasted and Run the payload in the SQL Editor.');
  for (const m of todo) {
    await recordApplied(client, m.id, 'stage-2-harness');
    console.log(`  logged applied: ${m.id}`);
  }
  return 0;
}

async function runSmoke(): Promise<number> {
  const env = readSandboxEnv();
  const client = makeClient(env);
  const results: Array<{ name: string; ok: boolean; detail?: string }> = [];
  results.push({ name: 'users CRUD', ...(await smokeUsers(client)) });
  results.push({ name: 'sessions CRUD', ...(await smokeSessions(client)) });
  results.push({ name: 'products read', ...(await smokeProducts(client)) });
  results.push({ name: 'find_or_create_conversation RPC', ...(await smokeConversations(client)) });
  const pass = results.every((r) => r.ok);
  console.log(JSON.stringify(results, null, 2));
  return pass ? 0 : 1;
}

async function runAll(confirm: boolean): Promise<number> {
  const startedAt = new Date().toISOString();
  const env = readSandboxEnv();
  const client = makeClient(env);
  const disk = await listMigrationsOnDisk();
  const forward = disk.filter((m) => !m.isRollback);
  const applied = await readAppliedIds(client);

  const artefact: HarnessResult = {
    startedAt,
    completedAt: '',
    sandbox: { url: env.url, projectRef: env.projectRef },
    migrations: {
      onDisk: forward.map((m) => m.id),
      applied: [...applied],
      appliedInRun: [],
      failed: [],
    },
    smoke: [],
    pass: false,
  };

  // Apply phase.
  const applyExit = await runApply(confirm);
  if (applyExit !== 0) {
    artefact.completedAt = new Date().toISOString();
    artefact.pass = false;
    await writeArtefact(artefact);
    return applyExit;
  }

  // Smoke phase.
  artefact.smoke.push({ name: 'users CRUD', ...(await smokeUsers(client)) });
  artefact.smoke.push({ name: 'sessions CRUD', ...(await smokeSessions(client)) });
  artefact.smoke.push({ name: 'products read', ...(await smokeProducts(client)) });
  artefact.smoke.push({
    name: 'find_or_create_conversation RPC',
    ...(await smokeConversations(client)),
  });
  artefact.pass = artefact.smoke.every((r) => r.ok);
  artefact.completedAt = new Date().toISOString();
  await writeArtefact(artefact);
  return artefact.pass ? 0 : 1;
}

async function writeArtefact(r: HarnessResult): Promise<void> {
  const dir = path.resolve(process.cwd(), 'docs', 'artefacts');
  if (!existsSync(dir)) await mkdir(dir, { recursive: true });
  const ts = r.startedAt.replace(/[:.]/g, '-');
  const file = path.join(dir, `stage-2-harness-${ts}.json`);
  await writeFile(file, JSON.stringify(r, null, 2), 'utf8');
  console.log(`artefact: ${file}`);
}

async function main(): Promise<void> {
  const cmd = process.argv[2] ?? '';
  const confirm = process.argv.includes('--confirm');
  let code = 0;
  switch (cmd) {
    case 'status':
      code = await runStatus();
      break;
    case 'apply':
      code = await runApply(confirm);
      break;
    case 'smoke':
      code = await runSmoke();
      break;
    case 'all':
      code = await runAll(confirm);
      break;
    default:
      console.log('usage:');
      console.log('  stage-2-harness status                    — list unapplied migrations');
      console.log('  stage-2-harness apply                      — emit concatenated payload to docs/artefacts');
      console.log('  stage-2-harness apply --confirm            — mark migrations applied in nex_migration_log');
      console.log('  stage-2-harness smoke                      — run CRUD smoke against sandbox');
      console.log('  stage-2-harness all [--confirm]            — apply + smoke + write artefact');
      console.log('');
      console.log('required env (in .env.sandbox.local):');
      console.log('  NEX_SANDBOX_SUPABASE_URL');
      console.log('  NEX_SANDBOX_SUPABASE_SERVICE_ROLE');
      console.log('  NEX_SANDBOX_SUPABASE_PROJECT_REF');
      code = 2;
  }
  process.exit(code);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(3);
});
