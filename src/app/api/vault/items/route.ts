/**
 * Vault items — list + upload.
 *
 *   GET  /api/vault/items  → list owner's active items with short-TTL
 *                            signed URLs
 *   POST /api/vault/items  → persist a new photo/video into the
 *                            private `vault-media` bucket
 *
 * All operations require:
 *   1. A NEX HMAC session (ownership).
 *   2. A valid Vault unlock cookie (`nex_vault_unlock`).
 *   3. Entitlement: canRead for GET, canSave for POST. The grace state
 *      (tier=business state=grace) grants canRead only — adds are
 *      blocked until the subscription is reactivated.
 *
 * NR-1 (two boundaries): Boundary A is Postgres RLS (which this route
 * bypasses via service_role but enforces equivalently via the explicit
 * `owner_id = me.id` filter below). Boundary B is the entitlement +
 * unlock check in this handler — service_role calls only execute AFTER
 * both have passed.
 */
import { NextResponse } from 'next/server';
import { getVisitorOrNull } from '@/lib/session/session';
import { admin } from '@/lib/server/supabase-admin';
import { readUnlock } from '@/lib/server/vault-unlock';
import { resolveVaultEntitlement } from '@/lib/server/vault-entitlement';
import {
  VAULT_ALLOWED_MIME,
  VAULT_MAX_BYTES_PER_ITEM,
  VAULT_SIGNED_URL_TTL_SECONDS,
  type VaultItem,
  type VaultItemKind,
} from '@/lib/vault/types';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { randomBytes } from 'node:crypto';
import { captureRouteError } from '@/lib/server/error-logger';

export const dynamic = 'force-dynamic';

const BUCKET = 'vault-media';

function kindFromMime(mime: string): VaultItemKind | null {
  if (mime.startsWith('image/')) return 'photo';
  if (mime.startsWith('video/')) return 'video';
  return null;
}

function parseDataUrl(dataUrl: string): { mime: string; bytes: Buffer } | null {
  // data:<mime>;base64,<payload>
  const m = /^data:([a-z0-9!#$&^_+.\-/]+);base64,(.+)$/i.exec(dataUrl);
  if (!m) return null;
  const mime = m[1];
  const payload = m[2];
  if (!mime || !payload) return null;
  try {
    return { mime, bytes: Buffer.from(payload, 'base64') };
  } catch {
    return null;
  }
}

// =====================================================================
// GET — list items + mint signed URLs
// =====================================================================
export async function GET(): Promise<NextResponse> {
  try {
  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  const unlock = await readUnlock(me.id);
  if (!unlock) return NextResponse.json({ error: 'locked' }, { status: 423 });

  const entitlement = await resolveVaultEntitlement(me.id);
  if (!entitlement.canRead) {
    return NextResponse.json({ error: 'entitlement_denied', entitlement }, { status: 402 });
  }

  const client = admin();
  const { data, error } = await client
    .from('vault_items')
    .select('id, kind, mime_type, size_bytes, saved_at, storage_path')
    .eq('owner_id', me.id)
    .eq('status', 'active')
    .order('saved_at', { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ error: 'list_failed', detail: error.message }, { status: 500 });
  }

  const paths = (data ?? []).map((row) => row.storage_path);
  const signed = paths.length > 0
    ? await client.storage.from(BUCKET).createSignedUrls(paths, VAULT_SIGNED_URL_TTL_SECONDS)
    : { data: [] as Array<{ path: string | null; signedUrl: string | null }>, error: null };

  if (signed.error) {
    return NextResponse.json({ error: 'sign_failed', detail: signed.error.message }, { status: 500 });
  }

  const byPath = new Map<string, string>();
  for (const s of signed.data ?? []) {
    if (s.path && s.signedUrl) byPath.set(s.path, s.signedUrl);
  }

  const expiresAt = new Date(Date.now() + VAULT_SIGNED_URL_TTL_SECONDS * 1000).toISOString();
  const items: VaultItem[] = (data ?? []).flatMap((row) => {
    const signedUrl = byPath.get(row.storage_path);
    if (!signedUrl) return [];
    return [{
      id: row.id,
      kind: row.kind as VaultItemKind,
      mimeType: row.mime_type,
      sizeBytes: Number(row.size_bytes),
      savedAt: row.saved_at,
      signedUrl,
      signedUrlExpiresAt: expiresAt,
    }];
  });

  return NextResponse.json({ items, entitlement });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/vault/items',
      httpMethod: 'GET',
      httpStatus: 500,
      errorCode: 'vault_list_internal',
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}

// =====================================================================
// POST — upload one item
//
// Body accepted shapes:
//   { dataUrl, sourceMessageId? }                               // simplest
//   { mimeType, dataBase64, sourceMessageId? }                  // explicit
// =====================================================================
export async function POST(req: Request): Promise<NextResponse> {
  try {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }

  const me = await getVisitorOrNull();
  if (!me) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  const unlock = await readUnlock(me.id);
  if (!unlock) return NextResponse.json({ error: 'locked' }, { status: 423 });

  const entitlement = await resolveVaultEntitlement(me.id);
  if (!entitlement.canSave) {
    return NextResponse.json({ error: 'entitlement_denied', entitlement }, { status: 402 });
  }

  if (!allow(`vault-items-post:${me.id}`, 60, 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let body: unknown = null;
  try { body = await req.json(); } catch { /* fall through */ }
  if (!body || typeof body !== 'object') {
    return NextResponse.json({ error: 'invalid_body' }, { status: 400 });
  }
  const b = body as {
    dataUrl?: unknown;
    mimeType?: unknown;
    dataBase64?: unknown;
    sourceMessageId?: unknown;
  };

  let mime: string | null = null;
  let bytes: Buffer | null = null;
  if (typeof b.dataUrl === 'string') {
    const parsed = parseDataUrl(b.dataUrl);
    if (parsed) { mime = parsed.mime; bytes = parsed.bytes; }
  } else if (typeof b.mimeType === 'string' && typeof b.dataBase64 === 'string') {
    try {
      mime = b.mimeType;
      bytes = Buffer.from(b.dataBase64, 'base64');
    } catch { /* leave null → 400 below */ }
  }

  if (!mime || !bytes) {
    return NextResponse.json({ error: 'invalid_media' }, { status: 400 });
  }
  if (!VAULT_ALLOWED_MIME.has(mime)) {
    return NextResponse.json({ error: 'unsupported_mime', mime }, { status: 415 });
  }
  if (bytes.byteLength === 0) {
    return NextResponse.json({ error: 'empty_media' }, { status: 400 });
  }
  if (bytes.byteLength > VAULT_MAX_BYTES_PER_ITEM) {
    return NextResponse.json({
      error: 'too_large',
      maxBytes: VAULT_MAX_BYTES_PER_ITEM,
    }, { status: 413 });
  }

  const kind = kindFromMime(mime);
  if (!kind) {
    return NextResponse.json({ error: 'unsupported_mime', mime }, { status: 415 });
  }

  const client = admin();

  // Quota check — read, compare, reject if the new object would exceed
  // the budget. A concurrent upload could race past the cap by ~1 item;
  // acceptable vs the latency cost of a serialisable transaction, and
  // the `vault_items.storage_path` unique index still prevents collision.
  const { data: q } = await client
    .from('vault_quotas')
    .select('bytes_used, item_count, bytes_cap, item_cap')
    .eq('owner_id', me.id)
    .maybeSingle();

  const bytesUsed = Number(q?.bytes_used ?? 0);
  const itemCount = q?.item_count ?? 0;
  const bytesCap = Number(q?.bytes_cap ?? 5 * 1024 * 1024 * 1024);
  const itemCap = q?.item_cap ?? 10_000;

  if (itemCount + 1 > itemCap) {
    return NextResponse.json({ error: 'item_cap_exceeded', itemCap }, { status: 413 });
  }
  if (bytesUsed + bytes.byteLength > bytesCap) {
    return NextResponse.json({ error: 'bytes_cap_exceeded', bytesCap }, { status: 413 });
  }

  // Storage path layout: `<ownerId>/<yyyy>/<mm>/<random>.<ext>`. The
  // leading ownerId folder is what the RLS policy on storage.objects
  // uses (storage.foldername(name)[1]) when a client-signed request is
  // mediated by RLS; service_role writes still follow the same layout
  // for consistency.
  const now = new Date();
  const yyyy = String(now.getUTCFullYear());
  const mm = String(now.getUTCMonth() + 1).padStart(2, '0');
  const ext = mime.split('/')[1]?.replace(/\+.*$/, '') || 'bin';
  const rand = randomBytes(12).toString('hex');
  const storagePath = `${me.id}/${yyyy}/${mm}/${rand}.${ext}`;

  const up = await client.storage.from(BUCKET).upload(storagePath, bytes, {
    contentType: mime,
    upsert: false,
  });
  if (up.error) {
    return NextResponse.json({ error: 'upload_failed', detail: up.error.message }, { status: 500 });
  }

  const sourceMessageId = typeof b.sourceMessageId === 'string'
    ? b.sourceMessageId.slice(0, 200)
    : null;

  const ins = await client
    .from('vault_items')
    .insert({
      owner_id: me.id,
      kind,
      storage_path: storagePath,
      size_bytes: bytes.byteLength,
      mime_type: mime,
      source_message_id: sourceMessageId,
      status: 'active',
    })
    .select('id, saved_at')
    .single();

  if (ins.error || !ins.data) {
    // Attempt rollback — remove the orphan object so the bucket
    // doesn't accumulate uninsurable blobs.
    await client.storage.from(BUCKET).remove([storagePath]).catch(() => undefined);
    return NextResponse.json({ error: 'persist_failed', detail: ins.error?.message }, { status: 500 });
  }

  // Bump quota counters. A race here can double-count; the periodic
  // reconciliation job (not in scope) truing against `vault_items` is
  // the source of truth.
  await client
    .from('vault_quotas')
    .upsert({
      owner_id: me.id,
      bytes_used: bytesUsed + bytes.byteLength,
      item_count: itemCount + 1,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'owner_id' });

  // Mint a signed URL so the caller can display the saved item without
  // re-fetching the list.
  const signed = await client.storage.from(BUCKET).createSignedUrl(storagePath, VAULT_SIGNED_URL_TTL_SECONDS);

  const item: VaultItem = {
    id: ins.data.id,
    kind,
    mimeType: mime,
    sizeBytes: bytes.byteLength,
    savedAt: ins.data.saved_at,
    signedUrl: signed.data?.signedUrl ?? '',
    signedUrlExpiresAt: new Date(Date.now() + VAULT_SIGNED_URL_TTL_SECONDS * 1000).toISOString(),
  };
  return NextResponse.json({ ok: true, item });
  } catch (err) {
    const cid = captureRouteError(err, {
      route: '/api/vault/items',
      httpMethod: 'POST',
      httpStatus: 500,
      errorCode: 'vault_upload_internal',
    });
    return NextResponse.json({ error: 'internal', correlation_id: cid }, { status: 500 });
  }
}
