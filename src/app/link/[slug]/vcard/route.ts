/**
 * GET /link/[slug]/vcard — RFC 6350 vCard download for a published
 * Link Page. The public page's "Save contact" button links here;
 * mobile browsers detect `text/vcard` and open the system "Add to
 * Contacts" picker.
 *
 * Only published pages serve a vCard. Draft pages 404 — the entire
 * surface at /link/[slug] is already draft-invisible, so this matches
 * the public visibility contract.
 *
 * Avatar URL: when the Link Page has a background upload we DO NOT
 * emit it as the vCard photo (background ≠ profile photo). A future
 * pass can plumb the user's avatar through once a shared avatar
 * resolver exists; for now PHOTO is omitted when absent and that is
 * the correct state.
 */
import { NextResponse } from 'next/server';
import { ensureLoaded, getPublishedLinkPageBySlug } from '@/lib/link-page/store';
import { buildLinkPageVCard, vcardFilename } from '@/lib/link-page/vcard';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;

export async function GET(req: Request, { params }: { params: Params }) {
  const { slug } = await params;
  await ensureLoaded();
  const page = getPublishedLinkPageBySlug(slug);
  if (!page) {
    return new NextResponse('Not found', { status: 404 });
  }

  const origin = resolveOrigin(req);
  const body = buildLinkPageVCard(page, { origin, avatarUrl: null });
  const filename = vcardFilename(page);

  return new NextResponse(body, {
    status: 200,
    headers: {
      'content-type': 'text/vcard; charset=utf-8',
      'content-disposition': `attachment; filename="${filename}"`,
      // Short cache — vCard changes when the owner edits their page.
      'cache-control': 'public, max-age=60, s-maxage=60',
    },
  });
}

function resolveOrigin(req: Request): string {
  try {
    const u = new URL(req.url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return 'https://nexapp.id';
  }
}
