/**
 * POST /api/upload/live-media — media upload boundary for NEX Live.
 *
 * Accepts multipart/form-data with a single `file` field (the form may
 * include a `scope` hint; it is ignored today). Images and short videos
 * only; everything else is rejected 415. Successful upload persists to
 *   public/uploads/live-media/<yyyymmdd>/<id>.<ext>
 * and returns a JSON envelope the publish form already expects:
 *   { ok, src, mimeType, kind, width, height, durationMs, sizeBytes }
 * The `src` key (NOT `url`) matches `PublishForm.tsx`.
 *
 * CSRF: same-origin check (as /api/hire/enquiries and /api/live/posts).
 * Auth: must be a CLAIMED visitor (parity with /api/live/posts POST).
 * Rate limit: parity with live_post_create — 10 per 60s per user.
 *
 * Image metadata uses sharp (already a devDependency). Video duration
 * is NOT probed here: ffprobe is not installed and the owner rule bans
 * new third-party services. Clients may send a client-measured
 * durationMs on the subsequent POST /api/live/posts call if they wish.
 */
import { NextResponse } from 'next/server';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { getOrCreateVisitor } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { internalId } from '@/lib/ids';

export const dynamic = 'force-dynamic';
// Next's default route segment body-size parsing applies to JSON; for
// multipart we rely on the per-kind caps we enforce explicitly below.

const IMAGE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};
const VIDEO_MIME: Record<string, string> = {
  'video/mp4': '.mp4',
  'video/webm': '.webm',
};

const IMAGE_MAX = 10 * 1024 * 1024; // 10 MB
const VIDEO_MAX = 100 * 1024 * 1024; // 100 MB

function yyyymmdd(d: Date): string {
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(d.getUTCDate()).padStart(2, '0');
  return `${y}${m}${dd}`;
}

export async function POST(req: Request) {
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json(
      { ok: false, error: 'forbidden_origin', reason: origin.reason },
      { status: 403 },
    );
  }

  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    return NextResponse.json({ ok: false, error: 'not_claimed' }, { status: 401 });
  }
  if (!allow(`live_media_upload:${me.id}`, 10, 60_000)) {
    return NextResponse.json({ ok: false, error: 'rate_limited' }, { status: 429 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ ok: false, error: 'invalid_multipart' }, { status: 400 });
  }

  const raw = form.get('file');
  if (!(raw instanceof File)) {
    return NextResponse.json({ ok: false, error: 'missing_file' }, { status: 400 });
  }
  const file = raw;
  const mime = file.type || '';

  let kind: 'image' | 'video';
  let ext: string;
  let maxBytes: number;
  const imgExt = IMAGE_MIME[mime];
  const vidExt = VIDEO_MIME[mime];
  if (imgExt) {
    kind = 'image';
    ext = imgExt;
    maxBytes = IMAGE_MAX;
  } else if (vidExt) {
    kind = 'video';
    ext = vidExt;
    maxBytes = VIDEO_MAX;
  } else {
    return NextResponse.json(
      { ok: false, error: 'unsupported_media_type', accepted: ['image/jpeg','image/png','image/webp','video/mp4','video/webm'] },
      { status: 415 },
    );
  }

  const sizeBytes = file.size;
  if (sizeBytes > maxBytes) {
    return NextResponse.json(
      { ok: false, error: 'file_too_large', maxBytes, got: sizeBytes },
      { status: 413 },
    );
  }

  // Read into memory. We've already bounded this to <=100MB so this is
  // acceptable for a single-process dev deploy. A streaming pipeline is
  // appropriate once Supabase storage is bound.
  const buf = Buffer.from(await file.arrayBuffer());

  const id = internalId();
  const bucket = yyyymmdd(new Date());
  const relDir = path.posix.join('uploads', 'live-media', bucket);
  const absDir = path.join(process.cwd(), 'public', relDir);
  await fs.mkdir(absDir, { recursive: true });
  const filename = `${id}${ext}`;
  const absPath = path.join(absDir, filename);

  // Atomic write: temp file in the same directory, then rename. Rename
  // within a directory is atomic on every filesystem we care about and
  // avoids a half-written file being served to the next GET.
  const tmpPath = `${absPath}.tmp-${process.pid}`;
  await fs.writeFile(tmpPath, buf);
  await fs.rename(tmpPath, absPath);

  let width: number | null = null;
  let height: number | null = null;
  if (kind === 'image') {
    try {
      // sharp is listed as a devDependency / pnpm onlyBuiltDependencies.
      // Load it lazily so any absence surfaces as "no metadata" rather
      // than crashing the upload.
      const sharpMod = await import('sharp');
      const sharpFn = (sharpMod as unknown as { default?: unknown }).default ?? sharpMod;
      const s = (sharpFn as (b: Buffer) => { metadata: () => Promise<{ width?: number; height?: number }> })(buf);
      const meta = await s.metadata();
      if (typeof meta.width === 'number' && Number.isFinite(meta.width)) width = meta.width;
      if (typeof meta.height === 'number' && Number.isFinite(meta.height)) height = meta.height;
    } catch {
      // Non-fatal — serve the file without metadata.
    }
  }

  const src = `/${relDir}/${filename}`.replace(/\\/g, '/');
  return NextResponse.json(
    {
      ok: true,
      src,
      // Legacy alias — some callers may read `url`. Matches spec.
      url: src,
      kind,
      mimeType: mime,
      width,
      height,
      durationMs: null,
      durationSec: null,
      sizeBytes,
    },
    { status: 201 },
  );
}
