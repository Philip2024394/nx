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
 * Layout: owner-directed 2026-12-24. On desktop the editor renders its
 * own hero band (iPhone preview on the left, action buttons on the
 * right) and lays the remaining edit sections below. The page shell no
 * longer wraps the whole editor in PhoneFrame — the editor owns the
 * chassis placement so the preview can live beside the controls.
 */
import { getOrCreateVisitor } from '@/lib/session/session';
import { ensureLoaded, getOrCreateLinkPage } from '@/lib/link-page/store';
import { linkPageTierForOwner } from '@/lib/link-page/entitlement';
import { loadLinkPageTierForOwner } from '@/lib/link-page/entitlement.server';
import LinkPageEditor from '@/components/link-page/LinkPageEditor';
import {
  isBackgroundLibraryEnabled,
  isBackgroundOwnerPreviewEnabled,
} from '@/lib/link-page/backgrounds/flag';
import { ownerPreviewCatalogue, publicCatalogue } from '@/lib/link-page/backgrounds/catalogue';

export const dynamic = 'force-dynamic';

export default async function LinkPageEditorPage() {
  const me = await getOrCreateVisitor();
  await ensureLoaded();
  const page = getOrCreateLinkPage({
    ownerUserId: me.id,
    displayName: me.displayName ?? 'Your NEX page',
  });
  // Hydrate the per-owner entitlement tier from the DB-backed grant reader
  // before the synchronous accessor below reads the cache.
  await loadLinkPageTierForOwner(me.id);
  const tier = linkPageTierForOwner(me.id);
  const isGuest = me.state !== 'claimed';

  // Pending-licence rows are only visible to the OWNER'S editor when both
  // the background feature AND the owner-preview env flag are enabled.
  // The public Link Page always uses publicCatalogue() — it is NEVER reached
  // from this server component's props.
  const bgEnabled = isBackgroundLibraryEnabled();
  const previewEnabled = bgEnabled && isBackgroundOwnerPreviewEnabled();
  const editorCatalogue = previewEnabled ? ownerPreviewCatalogue() : publicCatalogue();

  return (
    <main>
      <h1 className="sr-only">Edit your NEX Link Page</h1>
      <LinkPageEditor
        initialPage={page}
        ownerSlug={me.slug ?? null}
        ownerTier={tier}
        isGuest={isGuest}
        backgroundCatalogue={editorCatalogue}
        backgroundPreviewActive={previewEnabled}
      />
    </main>
  );
}
