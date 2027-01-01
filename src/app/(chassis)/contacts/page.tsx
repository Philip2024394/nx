/**
 * /contacts — approved + active contacts only (sealed 2027-01-02).
 *
 * The third surface in the NEX "acquire → browse → resume" split:
 *   • /find-friends = acquire (invite + pending requests)
 *   • /contacts     = browse (THIS page — approved contacts only)
 *   • /inbox        = resume (chronological thread list)
 *
 * Design rules (sealed project memory
 *  `project_nx_new_chat_vs_contacts_split_2027-01-02`):
 *   • No invite UI here — that belongs on /find-friends.
 *   • No pending connection requests here — /find-friends owns those.
 *   • Search by display name or NEX ID, tap → open the DM thread
 *     via POST /api/chat/open.
 *   • Guests see a tailored "Claim to see contacts" empty state —
 *     they cannot have contacts until they claim a NEX ID.
 *
 * Server component: mints the guest cookie on first touch and reads
 * the contacts list directly from the store so the first paint has
 * real data with no client-side loading spinner. Presentation is in
 * the client component so search + tap-to-open can run interactively.
 */
import { listContacts } from '@/lib/data/store';
import { getOrCreateVisitor } from '@/lib/session/session';
import ContactsClient, { type ContactRow } from '@/components/ContactsClient';

export const dynamic = 'force-dynamic';

export default async function ContactsPage() {
  const me = await getOrCreateVisitor();
  const isGuest = me.state === 'guest';

  // A guest has no claimed identity and therefore cannot have accepted
  // contact invitations — skip the store read entirely so the empty
  // state renders instantly without touching the durable file.
  const rows: ContactRow[] = isGuest
    ? []
    : (await listContacts(me.id)).map(({ invitation, user }) => ({
        userId: user.id,
        nexId: user.nexId,
        slug: user.slug,
        displayName: user.displayName,
        state: user.state,
        profileImage: user.profileImage,
        acceptedAt: invitation.acceptedAt ?? invitation.createdAt,
      }));

  return <ContactsClient isGuest={isGuest} contacts={rows} />;
}
