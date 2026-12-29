/**
 * /live — NEX Live main feed.
 *
 * Server component. Resolves the viewer identity for the client component
 * so the first render knows whether to show "Claim your account" nudges.
 * Discovery is open to guests (Principle #1).
 *
 * Layout policy: `<FeedViewer>` wraps itself in `<PhoneFrame>` internally
 * so the chassis is applied exactly once (matching the sealed mobile-first
 * rule, feedback_nx_mobile_frame_desktop). We do NOT re-wrap here — a
 * second PhoneFrame around it produces a chassis-in-chassis that looks
 * like the viewer "jumped" into another screen on desktop.
 */
import type { Metadata } from 'next';
import { getVisitorOrNull } from '@/lib/session/session';
import { FeedViewer } from '@/components/live/FeedViewer';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'NEX Live',
  description: 'Discover creators and businesses on NEX.',
};

export default async function LivePage() {
  const viewer = await getVisitorOrNull();
  const isClaimed = viewer?.state === 'claimed';
  return (
    <FeedViewer initialTab="for_you" isClaimed={isClaimed} viewerUserId={viewer?.id ?? null} />
  );
}
