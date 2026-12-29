import { headers } from 'next/headers';
import PhoneFrame from '@/components/PhoneFrame';
import InviteShare from '@/components/invite/InviteShare';
import { getOrCreateVisitor } from '@/lib/session/session';
import { baseUrl, shopPath } from '@/lib/share/urls';

/**
 * /invite — guest invitation surface.
 *
 * Reached from the "Invite your friends" row on /how-nex-works. Reads
 * the visitor to show their NEX ID and compose a share URL that
 * actually resolves for recipients:
 *
 *   • Claimed visitor → their canonical shop URL (`/{slug}`).
 *   • Guest visitor   → the public NEX welcome URL (`{base}/welcome`).
 *
 * Never shares a session-scoped or cookie-bound URL — the recipient's
 * browser does not have the sender's cookie, so a guest-session URL
 * would land them on an empty page.
 *
 * baseUrl() is resolved from `NEX_PUBLIC_BASE_URL` first, then the
 * request's `host` header, then falls back to localhost — the same
 * resolution order every other NEX share-URL producer uses.
 */
export default async function InvitePage() {
  const visitor = await getOrCreateVisitor();
  const h = await headers();
  const proto = h.get('x-forwarded-proto') ?? 'https';
  const host = h.get('host');
  const requestOrigin = host ? `${proto}://${host}` : null;
  const base = baseUrl(requestOrigin);

  const claimed = visitor.state === 'claimed' && !!visitor.slug;
  const shareUrl = claimed
    ? `${base}${shopPath(visitor.slug!)}`
    : `${base}/welcome`;

  return (
    <PhoneFrame ariaLabel="Invite your friends to NEX">
      <InviteShare
        nexId={visitor.nexId}
        displayName={visitor.displayName}
        claimed={claimed}
        shareUrl={shareUrl}
      />
    </PhoneFrame>
  );
}
