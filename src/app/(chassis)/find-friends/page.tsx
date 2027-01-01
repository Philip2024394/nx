import { getOrCreateVisitor } from '@/lib/session/session';
import FindFriendsClient from '@/components/FindFriendsClient';

/**
 * /find-friends — NEX friend discovery hub.
 *
 * Owner directive 2026-12-31: "Find Friends" is a hub, not a search
 * box. Four pathways answer the real-world question "how do I know
 * this person" — Add by NEX ID, Scan QR, Invite with link, Browse
 * Directory. Pending connect requests live on the same screen so the
 * Inbox tab doesn't carry that load alone.
 *
 * Semantic distinctions enforced on this surface:
 *   • Friend ≠ Shop (/shop) ≠ Creator (/creator). A friend is a
 *     mutual, consented connection that unlocks the free personal
 *     chat lane (sealed 2026-12-29).
 *   • Connect request ≠ chat. Requests land in the Inbox as a
 *     dedicated row with Accept / Decline. Only on Accept does a
 *     chat thread open.
 *   • Guest-send is blocked at the button — honesty posture: a
 *     friend can't add you back until you Claim your NEX ID.
 *
 * Server component — mints the guest cookie on first touch via
 * `getOrCreateVisitor()` so outbound links (/claim, /nex-directory,
 * /inbox) resolve immediately. Presentation lives in the client
 * component so the four pathway drawers + QR + handle search can
 * run interactively.
 *
 * Open product decisions (defaulted in v1, flip at the API layer or
 * via props if you change your mind):
 *   1. Handle discoverability — every handle is searchable in the
 *      UI; the privacy gate belongs in the search endpoint.
 *   2. QR pairing — scan is a signal, recipient still taps Accept
 *      on the other side.
 *   3. Device-contacts sync — deferred; v1 shows a "Coming soon"
 *      tile so the hub still feels complete.
 */

export const dynamic = 'force-dynamic';

export default async function FindFriendsPage() {
  const visitor = await getOrCreateVisitor();
  const isGuest = visitor.state === 'guest';
  const handle = visitor.slug ?? null;
  const displayName = visitor.displayName ?? 'NEX guest';
  const profileImage = visitor.profileImage ?? null;

  return (
    <FindFriendsClient
      isGuest={isGuest}
      handle={handle}
      displayName={displayName}
      profileImage={profileImage}
    />
  );
}
