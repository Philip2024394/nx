/**
 * GET /link/[slug]/qr — QR code for the published Link Page's canonical
 * URL. Mirrors the `/link/[slug]/vcard` route pattern.
 *
 * Only published pages serve a QR. Draft pages 404 — a QR to a page
 * that no one can actually visit would be misleading.
 *
 * Query parameters:
 *   - `format=png`  (default) — 512×512 PNG, inline (so the browser
 *                     renders it directly). Set `download=1` to force
 *                     a `Content-Disposition: attachment` header.
 *   - `format=svg`           — compact SVG. Used by the editor preview
 *                     via `fetch()` so the client bundle never needs
 *                     the full `qrcode` library.
 *
 * QR always encodes the **canonical** URL (`nx.app/link/<slug>`). Custom
 * domains, if ever enabled, must still fall back to this URL — scanning
 * the code should land the user on the same place the Copy-URL button
 * does. See `canonicalLinkPageUrl` in `src/lib/link-page/qr.ts`.
 *
 * QR is free on every Link Page tier (owner directive 2026-12-28). No
 * entitlement gate lives in this route.
 */
import { NextResponse } from 'next/server';
import { ensureLoaded, getPublishedLinkPageBySlug } from '@/lib/link-page/store';
import { getLinkPageCanonicalOrigin } from '@/lib/link-page/canonical-origin';
import {
  buildLinkPageQrPng,
  buildLinkPageQrSvg,
  qrFilename,
  validateSlugForQr,
} from '@/lib/link-page/qr';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Params = Promise<{ slug: string }>;

export async function GET(req: Request, { params }: { params: Params }) {
  const { slug: rawSlug } = await params;

  // Shape check first — a malformed slug can never resolve to a page.
  const slug = validateSlugForQr(rawSlug);
  if (!slug) return new NextResponse('Not found', { status: 404 });

  await ensureLoaded();
  const page = getPublishedLinkPageBySlug(slug);
  if (!page) return new NextResponse('Not found', { status: 404 });

  // Canonical origin is resolved from env/compile-time defaults ONLY.
  // Never from req.url or the Host header — a forged hostname could
  // otherwise poison a physical QR with a non-canonical destination.
  // See src/lib/link-page/canonical-origin.ts.
  const origin = getLinkPageCanonicalOrigin();
  const url = new URL(req.url);
  const format = url.searchParams.get('format') === 'svg' ? 'svg' : 'png';
  const forceDownload = url.searchParams.get('download') === '1';

  try {
    if (format === 'svg') {
      const { svg } = await buildLinkPageQrSvg({ origin, slug });
      return new NextResponse(svg, {
        status: 200,
        headers: {
          'content-type': 'image/svg+xml; charset=utf-8',
          'content-disposition': dispositionHeader(slug, 'svg', forceDownload),
          // The QR changes only when the slug changes, which never
          // happens for a published page — but we keep a short cache
          // to stay consistent with vCard caching semantics.
          'cache-control': 'public, max-age=300, s-maxage=300',
        },
      });
    }
    const { png } = await buildLinkPageQrPng({ origin, slug });
    return new NextResponse(new Uint8Array(png), {
      status: 200,
      headers: {
        'content-type': 'image/png',
        'content-disposition': dispositionHeader(slug, 'png', forceDownload),
        'cache-control': 'public, max-age=300, s-maxage=300',
      },
    });
  } catch {
    // The slug passed shape-check and page lookup above, so the only
    // way we reach here is a qrcode-library failure. Return 500
    // without leaking internals.
    return new NextResponse('QR generation failed', { status: 500 });
  }
}

function dispositionHeader(slug: string, ext: 'png' | 'svg', forceDownload: boolean): string {
  const filename = qrFilename(slug, ext);
  const kind = forceDownload ? 'attachment' : 'inline';
  return `${kind}; filename="${filename}"`;
}
