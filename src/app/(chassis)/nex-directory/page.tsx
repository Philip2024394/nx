/**
 * /nex-directory — redesigned NEX Directory dashboard.
 *
 * Owner directive 2026-12-31: the two-level nav (tile grid → category
 * subrows) is replaced by a single flat dashboard matching the "NEX
 * Directory: Sunset Construction Dashboard" reference. The new
 * DirectoryClient paints its own stormy-sunset wallpaper + dark scrim
 * + brand chrome, so this page no longer wraps it in PageShell.
 */
import { getOrCreateVisitor } from '@/lib/session/session';
import DirectoryClient from '@/components/DirectoryClient';

export const dynamic = 'force-dynamic';

export default async function NexDirectoryPage() {
  const me = await getOrCreateVisitor();
  return (
    <DirectoryClient
      displayName={me.displayName}
      profileImage={me.profileImage}
    />
  );
}
