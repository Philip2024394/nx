/**
 * /live — NEX Live main feed.
 *
 * Server component. Resolves the viewer identity for the client component
 * so the first render knows whether to show "Claim your account" nudges.
 * Discovery is open to guests (Principle #1).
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
  return <FeedViewer initialTab="for_you" isClaimed={isClaimed} viewerUserId={viewer?.id ?? null} />;
}
