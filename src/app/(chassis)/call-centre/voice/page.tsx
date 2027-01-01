import { getOrCreateVisitor } from '@/lib/session/session';
import { listContacts } from '@/lib/data/store';
import CallStageClient from '@/components/call-centre/CallStageClient';
import type { AddToCallContact } from '@/components/call-centre/AddToCallModal';

/**
 * /call-centre/voice — full-screen voice call stage.
 *
 * Same stage component as the video route, just with `mediaType=audio`
 * so the camera tiles collapse to monogram cards and the camera control
 * is swapped for the (coming later) speaker toggle.
 */
export const dynamic = 'force-dynamic';

export default async function VoiceCallPage() {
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
      mediaType="audio"
      selfName={visitor.displayName ?? 'You'}
      selfImageUrl={visitor.profileImage ?? null}
      contacts={contacts}
    />
  );
}
