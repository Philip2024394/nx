/**
 * POST /api/link-page/backgrounds/upload
 *
 * Accepts a `multipart/form-data` body with a single `file` field. Validates
 * the image (magic bytes, size cap, sharp-probed dimensions) and writes
 * it via the upload storage adapter. Returns the upload ref + a signed
 * URL for immediate preview.
 *
 * Feature-gated: 403 `background_feature_disabled` when
 * `NX_LINK_PAGE_BACKGROUNDS !== '1'` so this surface stays dormant until
 * the owner flips the flag.
 *
 * Owner safeguards:
 *   - `runtime = 'nodejs'` because we require sharp.
 *   - Identity is server-resolved (session cookie); never from the body.
 *   - The adapter is injected via module-level default (memory adapter
 *     today). Replacing it with a Supabase-backed one is a single-file
 *     change in `adapter.ts` once bucket provisioning is authorised.
 */
import { NextResponse } from 'next/server';
import sharp from 'sharp';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { isBackgroundLibraryEnabled } from '@/lib/link-page/backgrounds/flag';
import {
  getDefaultUploadAdapter,
} from '@/lib/link-page/backgrounds/uploads/adapter';
import { getDefaultUploadLedger } from '@/lib/link-page/backgrounds/uploads/ledger';
import { storeUpload } from '@/lib/link-page/backgrounds/uploads/service';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  if (!isBackgroundLibraryEnabled()) {
    return NextResponse.json({ error: 'background_feature_disabled' }, { status: 403 });
  }
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  // Rate-limit uploads harder than text patches: 6 / 5 min.
  if (!allow(`link_page_bg_upload:${me.id}`, 6, 5 * 60_000)) {
    return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
  }

  let form: FormData;
  try { form = await req.formData(); } catch { return NextResponse.json({ error: 'invalid_form' }, { status: 400 }); }
  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'file_missing' }, { status: 400 });
  }

  const buf = new Uint8Array(await file.arrayBuffer());

  const adapter = getDefaultUploadAdapter();
  const ledger = getDefaultUploadLedger();

  const result = await storeUpload(
    { ownerUserId: me.id, claimedMime: file.type, bytes: buf },
    {
      adapter,
      ledger,
      probeImage: async (bytes) => {
        try {
          const meta = await sharp(Buffer.from(bytes)).metadata();
          if (!meta.width || !meta.height) return null;
          return { width: meta.width, height: meta.height };
        } catch {
          return null;
        }
      },
    },
  );

  if (!result.ok) {
    return NextResponse.json({ error: result.reason }, { status: 400 });
  }

  const signedUrl = await adapter.signed(result.row.storageKey);
  return NextResponse.json({
    ok: true,
    uploadRef: result.row.id,
    signedUrl,
    width: result.row.width,
    height: result.row.height,
  });
}
