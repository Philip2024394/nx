/**
 * GET /api/link-page/backgrounds/uploads
 *
 * Lists the session owner's active personal uploads, with a resolved
 * (possibly signed) URL per row. Powers the "My Uploads" collection
 * inside the owner's Link Page editor.
 *
 * Feature-gated: 403 `background_feature_disabled` when
 * `NX_LINK_PAGE_BACKGROUNDS !== '1'`.
 *
 * Owner safeguards:
 *   - Session-scoped — only the caller's own ledger rows are returned.
 *   - Same-origin enforced.
 *   - 'replaced' and 'deleted' rows are filtered out.
 */
import { NextResponse } from 'next/server';
import { getOrCreateVisitorWithSid } from '@/lib/session/session';
import { checkSameOrigin } from '@/lib/security/same-origin';
import { isBackgroundLibraryEnabled } from '@/lib/link-page/backgrounds/flag';
import { getDefaultUploadAdapter } from '@/lib/link-page/backgrounds/uploads/adapter';
import { getDefaultUploadLedger } from '@/lib/link-page/backgrounds/uploads/ledger';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  if (!isBackgroundLibraryEnabled()) {
    return NextResponse.json({ error: 'background_feature_disabled' }, { status: 403 });
  }
  const origin = checkSameOrigin(req);
  if (!origin.allow) {
    return NextResponse.json({ error: 'forbidden_origin', reason: origin.reason }, { status: 403 });
  }
  const { visitor: me, sid } = await getOrCreateVisitorWithSid();
  if (!sid) return NextResponse.json({ error: 'no_session' }, { status: 401 });

  const ledger = getDefaultUploadLedger();
  const adapter = getDefaultUploadAdapter();

  const rows = ledger.listByOwner(me.id).filter((r) => r.state === 'active');
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const items = await Promise.all(
    rows.map(async (r) => ({
      ref: r.id,
      url: await adapter.signed(r.storageKey),
      width: r.width,
      height: r.height,
      mime: r.mime,
      createdAt: r.createdAt,
    })),
  );

  return NextResponse.json({
    ok: true,
    items: items.filter((i) => i.url !== null),
  });
}
