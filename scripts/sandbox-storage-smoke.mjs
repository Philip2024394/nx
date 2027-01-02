#!/usr/bin/env node
/**
 * NX sandbox — Supabase Storage CRUD smoke.
 * Local Docker stack only (127.0.0.1). Mirrors the four buckets used
 * by the app: vault-media, work-order-evidence, images, link-page-library.
 */
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const env = {};
for (const l of (await readFile(path.resolve(process.cwd(), '.env.sandbox.local'), 'utf8')).split(/\r?\n/)) {
  const t = l.trim();
  if (!t || t.startsWith('#')) continue;
  const e = t.indexOf('=');
  if (e > 0) env[t.slice(0, e).trim()] = t.slice(e + 1).trim();
}
if (env.NEX_SANDBOX_SUPABASE_PROJECT_REF !== 'nx-local-sandbox') throw new Error('refuses non-local sandbox');
if (!/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(env.NEX_SANDBOX_SUPABASE_URL)) throw new Error('refuses non-loopback URL');

const client = createClient(env.NEX_SANDBOX_SUPABASE_URL, env.NEX_SANDBOX_SUPABASE_SERVICE_ROLE, {
  auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
});

const buckets = ['vault-media', 'work-order-evidence', 'images', 'link-page-library'];
const results = [];
for (const b of buckets) {
  const objectName = `smoke/${randomUUID()}.txt`;
  const bytes = new TextEncoder().encode(`smoke-${new Date().toISOString()}`);
  const up = await client.storage.from(b).upload(objectName, bytes, { contentType: 'text/plain' });
  if (up.error) { results.push({ bucket: b, ok: false, step: 'upload', err: up.error.message }); continue; }
  const dl = await client.storage.from(b).download(objectName);
  if (dl.error) { results.push({ bucket: b, ok: false, step: 'download', err: dl.error.message }); continue; }
  const text = await dl.data.text();
  const rm = await client.storage.from(b).remove([objectName]);
  if (rm.error) { results.push({ bucket: b, ok: false, step: 'remove', err: rm.error.message }); continue; }
  results.push({ bucket: b, ok: true, roundtripBytes: text.length });
}

const artefact = {
  startedAt: new Date().toISOString(),
  sandbox: { url: env.NEX_SANDBOX_SUPABASE_URL, projectRef: env.NEX_SANDBOX_SUPABASE_PROJECT_REF },
  results,
  pass: results.every((r) => r.ok),
};

const dir = path.resolve(process.cwd(), 'docs', 'artefacts');
if (!existsSync(dir)) await mkdir(dir, { recursive: true });
const ts = artefact.startedAt.replace(/[:.]/g, '-');
const file = path.join(dir, `sandbox-storage-smoke-${ts}.json`);
await writeFile(file, JSON.stringify(artefact, null, 2), 'utf8');
console.log(JSON.stringify(artefact, null, 2));
console.log(`artefact: ${file}`);
process.exit(artefact.pass ? 0 : 1);
