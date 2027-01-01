import { getOrCreateVisitor } from '@/lib/session/session';
import { listContacts } from '@/lib/data/store';
import CallStageClient from '@/components/call-centre/CallStageClient';
import type { AddToCallContact } from '@/components/call-centre/AddToCallModal';

/**
 * /call-centre/video — full-screen video call stage.
 *
 * Server component resolves the visitor + their accepted contacts
 * (used by the Add-to-call modal), then hands off to CallStageClient
 * which owns the local MediaStream, tile grid, and controls.
 *
 * Honest scope: no signalling — peer tiles are placeholder tiles with
 * "Waiting · signalling not wired" footnotes.
 */
export const dynamic = 'force-dynamic';

export default async function VideoCallPage() {
  const visitor = await getOrCreateVisitor();
  const rawContacts = await listContacts(visitor.id);
  const contacts: AddToCallContact[] = rawContacts.map(({ user }) => ({
    id: user.id,
    displayName: user.displayName,
    nexHandle: user.slug ?? user.nexId ?? null,
    imageUrl: user.profileImage ?? null,
  }));

  return (
    <CallStageClient
      mediaType="video"
      selfName={visitor.displayName ?? 'You'}
      selfImageUrl={visitor.profileImage ?? null}
      contacts={contacts}
    />
  );
}
