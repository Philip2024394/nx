/**
 * POST /api/hq/accounts/[id]/avatar
 *
 * Upload a profile image for an HQ-managed account. Mirrors the vault
 * data-URL upload pattern (src/app/api/vault/items/route.ts) — the
 * payload is a `data:<mime>;base64,<payload>` string, the service-role
 * Supabase client stores the bytes in the `images` bucket, and the
 * resulting public URL is written to `NexUser.profileImage`.
 */
import 'server-only';
import { NextResponse, type NextRequest } from 'next/server';
import { randomBytes } from 'node:crypto';
import { admin } from '@/lib/server/supabase-admin';
import { requireHqPermission } from '@/lib/hq/server/require-hq-permission';
import { updateHqManagedUser } from '@/lib/hq/accounts/store';
import { appendHqAuditEvent } from '@/lib/hq/audit/write';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

const BUCKET = 'images';
const MAX_BYTES = 6 * 1024 * 1024;
const ALLOWED_MIME: ReadonlySet<string> = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
]);

function parseDataUrl(dataUrl: string): { mime: string; bytes: Buffer } | null {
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

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await params;
  const gate = await requireHqPermission(req, {
    permission: 'hq:users:avatar:upload',
    targetUserId: id,
  });
  if (!gate.ok) return gate.response;

  let body: { dataUrl?: unknown } = {};
  try {
    body = (await req.json()) as { dataUrl?: unknown };
  } catch {
    return NextResponse.json({ error: 'bad_json' }, { status: 400 });
  }
  const dataUrl = typeof body.dataUrl === 'string' ? body.dataUrl : null;
  if (!dataUrl) {
    return NextResponse.json({ error: 'missing_data_url' }, { status: 400 });
  }
  const parsed = parseDataUrl(dataUrl);
  if (!parsed) {
    return NextResponse.json({ error: 'bad_data_url' }, { status: 400 });
  }
  if (!ALLOWED_MIME.has(parsed.mime)) {
    return NextResponse.json({ error: 'unsupported_mime' }, { status: 415 });
  }
  if (parsed.bytes.length === 0 || parsed.bytes.length > MAX_BYTES) {
    return NextResponse.json({ error: 'bad_size' }, { status: 413 });
  }

  let publicUrl: string | null = null;
  try {
    const client = admin();
    const ext = parsed.mime === 'image/png' ? 'png' : parsed.mime === 'image/webp' ? 'webp' : 'jpg';
    const objectPath = `hq-managed/${id}/${Date.now()}-${randomBytes(6).toString('hex')}.${ext}`;
    const { error } = await client.storage
      .from(BUCKET)
      .upload(objectPath, parsed.bytes, { contentType: parsed.mime, upsert: false });
    if (error) {
      return NextResponse.json({ error: 'upload_failed', detail: error.message }, { status: 502 });
    }
    const { data: pub } = client.storage.from(BUCKET).getPublicUrl(objectPath);
    publicUrl = pub.publicUrl;
  } catch (err) {
    return NextResponse.json(
      { error: 'storage_unavailable', detail: (err as Error).message },
      { status: 503 },
    );
  }

  const updated = await updateHqManagedUser(
    id,
    { profileImage: publicUrl },
    gate.ctx.user.id,
  );
  if (!updated) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  await appendHqAuditEvent({
    req,
    actorNexId: gate.ctx.user.id,
    actorRole: gate.ctx.role,
    action: 'account.avatar.uploaded_by_hq',
    target: { table: 'users', id },
    details: { bytes: parsed.bytes.length, mime: parsed.mime },
  });

  return NextResponse.json({ ok: true, profileImage: publicUrl });
}
