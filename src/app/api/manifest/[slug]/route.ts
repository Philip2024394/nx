/**
 * GET /api/manifest/[slug]
 *
 * Serves a per-contact Web App Manifest. When this manifest is linked
 * from a specific contact's page, the browser's native "Add to Home
 * Screen" action uses the values below — so the resulting icon shows
 * the contact's display name and avatar, and tapping it opens their
 * NEX destination directly.
 *
 * This is the lever that makes the per-contact shortcut possible on
 * the web: we never create the shortcut programmatically — the user
 * does — but when they do, the browser reads this manifest.
 *
 * Notes on honesty:
 *   - If the user has no profile image we fall back to the generic
 *     NEX icon. Browsers will accept that.
 *   - The base64 avatar from the user record (same source the app UI
 *     uses) is served inline. No external hot-linking, no leaked IPs.
 *   - Content-Type must be `application/manifest+json` so browsers
 *     treat this as a real manifest.
 */
import { NextResponse } from 'next/server';
import { getUserBySlug } from '@/lib/data/store';

export async function GET(_req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  const owner = await getUserBySlug(slug);
  if (!owner) {
    return NextResponse.json({ error: 'not_found' }, { status: 404 });
  }

  const avatar = owner.profileImage;
  // If the avatar is a data URL we can inline it; otherwise fall back
  // to the generic NEX icons. preset:* references are not inlinable here.
  const icons = buildIcons(avatar);

  const manifest = {
    name: `${owner.displayName} · NEX`,
    short_name: owner.displayName.slice(0, 32),
    description: owner.about ?? `Open ${owner.displayName} on NEX.`,
    start_url: `/${owner.slug ?? ''}`,
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#FFFFFF',
    theme_color: '#FF7200',
    icons,
  };

  return new NextResponse(JSON.stringify(manifest), {
    status: 200,
    headers: {
      'content-type': 'application/manifest+json; charset=utf-8',
      // Short cache so an avatar change propagates quickly.
      'cache-control': 'public, max-age=60, must-revalidate',
    },
  });
}

/**
 * Build the manifest `icons` array.
 *
 * Browsers' Add-to-Home-Screen flows want at least one 192+ and ideally
 * one 512+ raster icon. The user's avatar is usually stored as a WebP
 * data URL — we hand it over at both slots and let the OS resize. When
 * no custom avatar exists we fall back to the shipped NEX icons so the
 * install never fails for lack of an icon.
 */
function buildIcons(avatar: string | null): Array<{ src: string; sizes: string; type?: string; purpose?: string }> {
  if (avatar && avatar.startsWith('data:image/')) {
    const type = avatar.startsWith('data:image/webp') ? 'image/webp'
      : avatar.startsWith('data:image/jpeg') ? 'image/jpeg'
      : avatar.startsWith('data:image/png') ? 'image/png'
      : 'image/webp';
    return [
      { src: avatar, sizes: '192x192', type, purpose: 'any' },
      { src: avatar, sizes: '512x512', type, purpose: 'any' },
      { src: avatar, sizes: '512x512', type, purpose: 'maskable' },
    ];
  }
  // Fallback to the generic NEX icons shipped under /public/icons.
  return [
    { src: '/icons/icon-192.svg', sizes: '192x192', type: 'image/svg+xml', purpose: 'any' },
    { src: '/icons/icon-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'any' },
    { src: '/icons/maskable-512.svg', sizes: '512x512', type: 'image/svg+xml', purpose: 'maskable' },
  ];
}
