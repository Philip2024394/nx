/**
 * NEX Link Page — upload the 97 approved library backgrounds into the
 * Supabase public bucket `link-page-library` on the canonical NX project.
 *
 * Sealed by CLAUDE.md § 8:
 *   - Canonical NX Supabase project ref : `yhjbhovxzjpfsdktqenb`
 *   - This script MUST preflight the URL subdomain against that ref and
 *     STOP if anything else is bound. Per § 8.d, project-identity
 *     preflight is mandatory before every Storage operation.
 *
 * Idempotent:
 *   - If the bucket already exists, reuses it.
 *   - If an object already exists with matching byte length, skips it.
 *   - If an object exists with a different byte length, re-uploads with
 *     the Storage `upsert` header so the latest bytes win.
 *
 * Scope: four on-disk source directories (owner directive 2026-12-26):
 *   - public/link-page/backgrounds/library/*      (70)
 *   - public/link-page/backgrounds/ireland/*      (10)
 *   - public/link-page/backgrounds/wallpapers/*   (17)
 *   - public/link-page/backgrounds/shop/*         (~281, NX commercial verticals)
 *
 * Does NOT upload the retired library-preview directory (those are
 * identical-filename previews of library/) and does NOT touch any
 * other bucket.
 *
 * Usage:
 *   node --env-file=.env.local --experimental-strip-types \
 *     scripts/link-page-library-supabase-upload.ts
 */
import { createHash } from 'node:crypto';
import { readFile, readdir, stat } from 'node:fs/promises';
import * as path from 'node:path';

const CANONICAL_REF = 'yhjbhovxzjpfsdktqenb';
const BUCKET = 'link-page-library';
const SOURCES: Array<{ dir: string; prefix: string }> = [
  { dir: 'public/link-page/backgrounds/library', prefix: 'library' },
  { dir: 'public/link-page/backgrounds/ireland', prefix: 'ireland' },
  { dir: 'public/link-page/backgrounds/wallpapers', prefix: 'wallpapers' },
  { dir: 'public/link-page/backgrounds/shop', prefix: 'shop' },
];

interface Env {
  url: string;
  serviceRole: string;
  anonKey: string;
}

function readEnv(): Env {
  const url = process.env.NEX_SUPABASE_URL ?? '';
  const serviceRole = process.env.NEX_SUPABASE_SERVICE_ROLE ?? '';
  const anonKey = process.env.NEX_SUPABASE_ANON_KEY ?? '';
  if (!url) throw new Error('env_missing:NEX_SUPABASE_URL');
  if (!serviceRole) throw new Error('env_missing:NEX_SUPABASE_SERVICE_ROLE');
  if (!anonKey) throw new Error('env_missing:NEX_SUPABASE_ANON_KEY');
  return { url, serviceRole, anonKey };
}

function preflightProjectRef(env: Env): void {
  const parsed = new URL(env.url);
  const subdomain = parsed.hostname.split('.')[0];
  const envRef = process.env.NEX_SUPABASE_PROJECT_REF ?? '';
  if (subdomain !== CANONICAL_REF) {
    throw new Error(
      `preflight_failed: URL subdomain ${subdomain} !== canonical ${CANONICAL_REF}. ` +
        `STOP per CLAUDE.md § 8.d. Nothing uploaded.`,
    );
  }
  if (envRef !== CANONICAL_REF) {
    throw new Error(
      `preflight_failed: NEX_SUPABASE_PROJECT_REF=${envRef} !== canonical ${CANONICAL_REF}. ` +
        `STOP per CLAUDE.md § 8.d. Nothing uploaded.`,
    );
  }
  process.stdout.write(`[preflight] OK — bound to ${CANONICAL_REF}\n`);
}

async function ensureBucket(env: Env): Promise<void> {
  const getRes = await fetch(`${env.url}/storage/v1/bucket/${BUCKET}`, {
    method: 'GET',
    headers: { Authorization: `Bearer ${env.serviceRole}`, apikey: env.serviceRole },
  });
  if (getRes.ok) {
    const body = (await getRes.json()) as { public?: boolean };
    if (body.public !== true) {
      throw new Error(`bucket_exists_but_private: ${BUCKET} must be public`);
    }
    process.stdout.write(`[bucket] exists and is public — reusing\n`);
    return;
  }
  if (getRes.status !== 404 && getRes.status !== 400) {
    const text = await getRes.text();
    throw new Error(`bucket_probe_failed: ${getRes.status} ${text}`);
  }
  const createRes = await fetch(`${env.url}/storage/v1/bucket`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.serviceRole}`,
      apikey: env.serviceRole,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ id: BUCKET, name: BUCKET, public: true }),
  });
  if (!createRes.ok) {
    const text = await createRes.text();
    throw new Error(`bucket_create_failed: ${createRes.status} ${text}`);
  }
  process.stdout.write(`[bucket] created public bucket ${BUCKET}\n`);
}

interface RemoteObject {
  name: string;
  metadata?: { size?: number; mimetype?: string } | null;
}

async function listRemote(env: Env, prefix: string): Promise<Map<string, number>> {
  const map = new Map<string, number>();
  let offset = 0;
  while (true) {
    const res = await fetch(`${env.url}/storage/v1/object/list/${BUCKET}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.serviceRole}`,
        apikey: env.serviceRole,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ prefix, limit: 100, offset }),
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`list_failed:${prefix}:${res.status} ${text}`);
    }
    const page = (await res.json()) as RemoteObject[];
    for (const item of page) {
      const size = item.metadata?.size ?? -1;
      map.set(`${prefix}/${item.name}`, size);
    }
    if (page.length < 100) break;
    offset += page.length;
  }
  return map;
}

function contentTypeFor(filename: string): string {
  const ext = path.extname(filename).toLowerCase();
  switch (ext) {
    case '.png':
      return 'image/png';
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.webp':
      return 'image/webp';
    case '.gif':
      return 'image/gif';
    default:
      return 'application/octet-stream';
  }
}

async function uploadOne(
  env: Env,
  localPath: string,
  key: string,
  upsert: boolean,
): Promise<void> {
  const bytes = await readFile(localPath);
  const res = await fetch(`${env.url}/storage/v1/object/${BUCKET}/${key}`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.serviceRole}`,
      apikey: env.serviceRole,
      'Content-Type': contentTypeFor(key),
      'x-upsert': upsert ? 'true' : 'false',
      'Cache-Control': 'public, max-age=31536000, immutable',
    },
    body: bytes,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`upload_failed:${key}:${res.status} ${text}`);
  }
}

async function verifyPublicHead(env: Env, key: string): Promise<boolean> {
  const url = `${env.url}/storage/v1/object/public/${BUCKET}/${key}`;
  const res = await fetch(url, { method: 'HEAD' });
  return res.ok;
}

async function main(): Promise<void> {
  const env = readEnv();
  preflightProjectRef(env);
  await ensureBucket(env);

  let considered = 0;
  let uploaded = 0;
  let skipped = 0;
  let replaced = 0;
  const failed: string[] = [];

  for (const source of SOURCES) {
    const absDir = path.resolve(source.dir);
    const names = (await readdir(absDir)).filter((n) => !n.startsWith('.'));
    const remote = await listRemote(env, source.prefix);
    process.stdout.write(
      `[source] ${source.prefix}: ${names.length} local, ${remote.size} remote\n`,
    );
    for (const name of names) {
      considered += 1;
      const key = `${source.prefix}/${name}`;
      const localAbs = path.join(absDir, name);
      const st = await stat(localAbs);
      const remoteSize = remote.get(key);
      try {
        if (remoteSize === st.size) {
          skipped += 1;
          continue;
        }
        if (remoteSize !== undefined) {
          await uploadOne(env, localAbs, key, true);
          replaced += 1;
        } else {
          await uploadOne(env, localAbs, key, false);
          uploaded += 1;
        }
        const ok = await verifyPublicHead(env, key);
        if (!ok) failed.push(`${key} (HEAD after upload failed)`);
      } catch (err) {
        failed.push(`${key} (${(err as Error).message})`);
      }
    }
  }

  process.stdout.write(
    `\n[summary] considered=${considered} uploaded=${uploaded} replaced=${replaced} skipped=${skipped} failed=${failed.length}\n`,
  );
  if (failed.length > 0) {
    for (const line of failed) process.stdout.write(`  FAIL ${line}\n`);
    process.exitCode = 1;
  }
}

void main().catch((err) => {
  process.stderr.write(`[fatal] ${(err as Error).message}\n`);
  process.exitCode = 1;
});
