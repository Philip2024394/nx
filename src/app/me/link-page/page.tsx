/**
 * /me/link-page — owner-facing Link Page editor.
 *
 * Server shell: resolves the session, ensures the owner has a page
 * (creates on first visit), and hands the raw record to the client
 * editor. Everything mutating happens through the API routes — the
 * client never writes the store directly.
 *
 * Mobile-first: wrapped in PhoneFrame on desktop per the NX rule
 * (every NX screen renders inside the iPhone chassis on desktop).
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { ensureLoaded, getOrCreateLinkPage } from '@/lib/link-page/store';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import PhoneFrame from '@/components/PhoneFrame';
import LinkPageEditor from '@/components/link-page/LinkPageEditor';

export const dynamic = 'force-dynamic';

export default async function LinkPageEditorPage() {
  const me = await getOrCreateVisitor();
  if (me.state !== 'claimed') {
    redirect('/claim?next=' + encodeURIComponent('/me/link-page'));
  }
  await ensureLoaded();
  const page = getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  const tier = linkPageTierForOwner(me.id);
  return (
    <main>
      <h1 className="sr-only">Edit your NEX Link Page</h1>
      <PhoneFrame ariaLabel="Edit your NEX Link Page">
        <LinkPageEditor
          initialPage={page}
          ownerSlug={me.slug ?? null}
          ownerTier={tier}
        />
      </PhoneFrame>
    </main>
  );
}
