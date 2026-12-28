/**
 * POST /api/link-page/backgrounds/uploads/video
 *
 * Pro-tier video background ingestion.
 *
 * Owner directive 2026-12-28 authorised video backgrounds as a Pro-tier
 * capability. This route is the server-side ingest entrypoint. It layers
 * two gates on top of the shared video-service validation pipeline:
 *
 *   1. Feature flag — the entire background subsystem is dormant unless
 *      `NX_LINK_PAGE_BACKGROUNDS === '1'`. Same flag that gates image
 *      uploads so the owner can roll the whole surface forward or back
 *      together.
 *
 *   2. Tier gate — only the owner's `link_page_pro` tier (or higher) may
 *      POST. Lower tiers receive 403 `tier_required_pro`. The tier check
 *      consults the Link Page entitlement adapter so swapping the billing
 *      layer later is still a single-file change.
 *
 * Validation delegated to `storeVideoUpload` (magic bytes, size cap,
 * duration cap, dimension cap, ffprobe-injected metadata). The probe is
 * supplied by the route — in-tree we use a light ffprobe wrapper; tests
 * never exercise this route directly and instead hit the service with a
 * stub probe.
 *
 * NOTE: metadata probing is pure-TS (see `./probe-video.ts`). No ffprobe,
 * no WASM. Parses the minimum MP4 (`mvhd`/`tkhd`) and WebM (EBML Info +
 * Tracks/Video) atoms to extract durationMs/width/height. Routes return
 * `metadata_unreadable` if parsing fails.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { allow } from '@/lib/ratelimit';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { isBackgroundLibraryEnabled } from '@/lib/link-page/backgrounds/flag';
import { getDefaultUploadAdapter } from '@/lib/link-page/backgrounds/uploads/adapter';
import { getDefaultUploadLedger } from '@/lib/link-page/backgrounds/uploads/ledger';
import { storeVideoUpload } from '@/lib/link-page/backgrounds/uploads/video-service';
import { probeVideoBytes } from '@/lib/link-page/backgrounds/uploads/probe-video';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import { loadLinkPageTierForOwner } from '@/lib/link-page/entitlement.server';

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

  // Hydrate the per-owner entitlement tier from the DB-backed grant reader
  // before the synchronous tier check below. Deny-defaults to 'free' on any
  // backend error so a missed hydration NEVER leaks Pro.
  await loadLinkPageTierForOwner(me.id);

  // Pro-tier gate. Entitlement is now backed by `entitlement_grants` rows
  // written by the Stripe-confirmed webhook; this will approve only owners
  // with an active `link_page_pro` grant.
  const tier = linkPageTierForOwner(me.id);
  if (tier !== 'pro') {
    return NextResponse.json({ error: 'tier_required_pro', tier }, { status: 403 });
  }

  // Tighter rate limit than images: 3 / 5 min.
  if (!allow(`link_page_bg_video_upload:${me.id}`, 3, 5 * 60_000)) {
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

  const result = await storeVideoUpload(
    { ownerUserId: me.id, claimedMime: file.type, bytes: buf },
    { adapter, ledger, probeVideo: probeVideoBytes },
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
    durationMs: result.row.durationMs,
    mime: result.row.mime,
  });
}
