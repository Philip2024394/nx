#!/usr/bin/env node
/**
 * NX sandbox smoke — local Docker Supabase variant.
 *
 * Authored 2027-01-02 as part of the autonomous sandbox build. The
 * sealed stage-2-harness.ts refuses non-https cloud URLs by design
 * (prod-guard), so the local Docker stack gets its own smoke runner
 * that only touches 127.0.0.1 and the synthetic project_ref marker
 * "nx-local-sandbox". This script MUST NEVER be pointed at a cloud
 * Supabase project — see the guard at the top of main().
 *
 * Reads env from .env.sandbox.local:
 *   NEX_SANDBOX_SUPABASE_URL           (http://127.0.0.1:54321)
 *   NEX_SANDBOX_SUPABASE_SERVICE_ROLE  (sb_secret_... from `supabase status`)
 *   NEX_SANDBOX_SUPABASE_PROJECT_REF   (must equal "nx-local-sandbox")
 *
 * Writes docs/artefacts/sandbox-smoke-<ts>.json.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const SANDBOX_MARKER = 'nx-local-sandbox';

async function loadEnv() {
  const envFile = path.resolve(process.cwd(), '.env.sandbox.local');
  const raw = await readFile(envFile, 'utf8');
  const out = {};
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const eq = trimmed.indexOf('=');
    if (eq === -1) continue;
    out[trimmed.slice(0, eq).trim()] = trimmed.slice(eq + 1).trim();
  }
  return out;
}

function assertLocalOnly(env) {
  const url = env.NEX_SANDBOX_SUPABASE_URL ?? '';
  const ref = env.NEX_SANDBOX_SUPABASE_PROJECT_REF ?? '';
  if (ref !== SANDBOX_MARKER) {
    throw new Error(`local smoke refuses project_ref="${ref}" (must be "${SANDBOX_MARKER}")`);
  }
  if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(url)) {
    throw new Error(`local smoke refuses non-loopback URL: ${url}`);
  }
}

async function smokeUsersCRUD(client) {
  const id = randomUUID();
  const nexId = `NX-SMK-${Math.floor(Math.random() * 1e6)}`;
  const insert = await client.from('users').insert({
    id,
    nex_id: nexId,
    state: 'guest',
    display_name: 'smoke-user',
    currency_pref: 'GBP',
    extended: { smoke: true, ts: new Date().toISOString() },
  });
  if (insert.error) return { ok: false, detail: `insert: ${insert.error.message}` };

  const sel = await client.from('users').select('*').eq('id', id).maybeSingle();
  if (sel.error) return { ok: false, detail: `select: ${sel.error.message}` };
  if (!sel.data) return { ok: false, detail: 'row missing after insert' };
  if (sel.data.extended?.smoke !== true) return { ok: false, detail: 'extended.smoke mismatch' };

  const upd = await client.from('users').update({ display_name: 'smoke-renamed' }).eq('id', id);
  if (upd.error) return { ok: false, detail: `update: ${upd.error.message}` };

  const del = await client.from('users').delete().eq('id', id);
  if (del.error) return { ok: false, detail: `delete: ${del.error.message}` };
  return { ok: true };
}

async function smokeSessionsCRUD(client) {
  const uid = randomUUID();
  const userIns = await client.from('users').insert({
    id: uid,
    nex_id: `NX-SMK-S-${Math.floor(Math.random() * 1e6)}`,
    state: 'guest',
    display_name: 'smoke-session-owner',
    currency_pref: 'GBP',
  });
  if (userIns.error) return { ok: false, detail: `seed-user: ${userIns.error.message}` };

  const sid = `sid_smk_${Math.floor(Math.random() * 1e9)}`;
  try {
    const ins = await client.from('sessions').insert({ sid, user_id: uid });
    if (ins.error) return { ok: false, detail: `insert: ${ins.error.message}` };
    const sel = await client.from('sessions').select('sid').eq('sid', sid).maybeSingle();
    if (sel.error) return { ok: false, detail: `select: ${sel.error.message}` };
    if (!sel.data) return { ok: false, detail: 'session row missing' };
    return { ok: true };
  } finally {
    await client.from('sessions').delete().eq('sid', sid);
    await client.from('users').delete().eq('id', uid);
  }
}

async function smokeProductsRead(client) {
  const r = await client.from('products').select('id').limit(1);
  if (r.error) return { ok: false, detail: `select: ${r.error.message}` };
  return { ok: true, detail: `products readable (${r.data?.length ?? 0} sampled)` };
}

async function smokeConversationRPC(client) {
  const ownerId = randomUUID();
  const visitorId = randomUUID();
  const seed = await client.from('users').insert([
    { id: ownerId, nex_id: `NX-SMK-O-${Math.floor(Math.random() * 1e6)}`, state: 'guest', display_name: 'owner', currency_pref: 'GBP' },
    { id: visitorId, nex_id: `NX-SMK-V-${Math.floor(Math.random() * 1e6)}`, state: 'guest', display_name: 'visitor', currency_pref: 'GBP' },
  ]);
  if (seed.error) return { ok: false, detail: `seed: ${seed.error.message}` };
  try {
    const r = await client.rpc('find_or_create_conversation', {
      p_owner_user_id: ownerId,
      p_visitor_user_id: visitorId,
      p_first_message_preview: 'smoke hello',
    });
    if (r.error) return { ok: false, detail: `rpc: ${r.error.message}` };
    const row = Array.isArray(r.data) ? r.data[0] : r.data;
    if (!row) return { ok: false, detail: 'rpc: empty result' };
    await client.from('conversations').delete().eq('id', row.id);
    return { ok: true, detail: `conversation id ${row.id}` };
  } finally {
    await client.from('users').delete().in('id', [ownerId, visitorId]);
  }
}

async function smokeHQAdminLookup(client) {
  // is_hq_admin(uuid) exists; check it returns false for a random uuid
  // (no real HQ grant). This verifies the function body + table deps.
  const r = await client.rpc('is_hq_admin', { p_user_id: randomUUID() });
  if (r.error) return { ok: false, detail: `rpc: ${r.error.message}` };
  if (r.data !== false) return { ok: false, detail: `expected false, got ${JSON.stringify(r.data)}` };
  return { ok: true, detail: 'is_hq_admin returned false for random uuid as expected' };
}

async function smokeMigrationLog(client) {
  const r = await client.from('nex_migration_log').select('id').order('id');
  if (r.error) return { ok: false, detail: `select: ${r.error.message}` };
  const ids = (r.data ?? []).map((x) => x.id);
  return { ok: ids.length >= 1, detail: `${ids.length} migrations logged` };
}

async function main() {
  const env = await loadEnv();
  assertLocalOnly(env);

  const client = createClient(env.NEX_SANDBOX_SUPABASE_URL, env.NEX_SANDBOX_SUPABASE_SERVICE_ROLE, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { 'x-nex-admin': '1', 'x-nex-sandbox': '1' } },
  });

  const startedAt = new Date().toISOString();
  const results = [];
  results.push({ name: 'users CRUD', ...(await smokeUsersCRUD(client)) });
  results.push({ name: 'sessions CRUD', ...(await smokeSessionsCRUD(client)) });
  results.push({ name: 'products read', ...(await smokeProductsRead(client)) });
  results.push({ name: 'find_or_create_conversation RPC', ...(await smokeConversationRPC(client)) });
  results.push({ name: 'is_hq_admin RPC', ...(await smokeHQAdminLookup(client)) });
  results.push({ name: 'nex_migration_log presence', ...(await smokeMigrationLog(client)) });

  const pass = results.every((r) => r.ok);
  const artefact = {
    startedAt,
    completedAt: new Date().toISOString(),
    sandbox: {
      url: env.NEX_SANDBOX_SUPABASE_URL,
      projectRef: env.NEX_SANDBOX_SUPABASE_PROJECT_REF,
    },
    results,
    pass,
  };

  const dir = path.resolve(process.cwd(), 'docs', 'artefacts');
  if (!existsSync(dir)) await mkdir(dir, { recursive: true });
  const ts = startedAt.replace(/[:.]/g, '-');
  const file = path.join(dir, `sandbox-smoke-${ts}.json`);
  await writeFile(file, JSON.stringify(artefact, null, 2), 'utf8');

  console.log(JSON.stringify(artefact, null, 2));
  console.log(`\nartefact: ${file}`);
  process.exit(pass ? 0 : 1);
}

main().catch((e) => {
  console.error(e instanceof Error ? (e.stack ?? e.message) : String(e));
  process.exit(2);
});
