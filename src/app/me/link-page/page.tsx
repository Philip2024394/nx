/**
 * /me/link-page — owner-facing Link Page editor.
 *
 * v5.2 "Create First, Claim at Publish" doctrine. Previously this page
 * redirected guests to /claim. That was the bug: the editor is a
 * creative surface and must be open to guests. Only the PUBLISH button
 * routes a guest through claim — and only when they explicitly ask to
 * make the page public.
 *
 * Server shell: resolves the session (guest or claimed — both are OK),
 * ensures the owner has a draft (creates on first visit), and hands
 * the raw record to the client editor. Everything mutating happens
 * through the API routes.
 *
 * Mobile-first: wrapped in PhoneFrame on desktop per the NX rule
 * (every NX screen renders inside the iPhone chassis on desktop).
 */
import { getOrCreateVisitor } from '@/lib/session/session';
import { ensureLoaded, getOrCreateLinkPage } from '@/lib/link-page/store';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import PhoneFrame from '@/components/PhoneFrame';
import LinkPageEditor from '@/components/link-page/LinkPageEditor';

export const dynamic = 'force-dynamic';

export default async function LinkPageEditorPage() {
  const me = await getOrCreateVisitor();
  await ensureLoaded();
  const page = getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  const tier = linkPageTierForOwner(me.id);
  const isGuest = me.state !== 'claimed';
  return (
    <main>
      <h1 className="sr-only">Edit your NEX Link Page</h1>
      <PhoneFrame ariaLabel="Edit your NEX Link Page">
        <LinkPageEditor
          initialPage={page}
          ownerSlug={me.slug ?? null}
          ownerTier={tier}
          isGuest={isGuest}
        />
      </PhoneFrame>
    </main>
  );
}
