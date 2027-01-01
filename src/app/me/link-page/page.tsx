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
import { listProductsByShop } from '@/lib/data/store';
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

  // Owner directive 2026-12-30 — supply viewer identity so the editor
  // header can render the same avatar + displayName + optional location
  // row used on /me and /claim. Derivation mirrors those surfaces so
  // all three agree when the visitor edits the location setting.
  const viewerLocation = me.location && me.location.enabled
    ? [me.location.city, me.location.region].filter(Boolean).join(', ') || null
    : null;

  // Owner directive 2026-12-30 — supply the owner's own Shop inventory
  // for the Product Showcase picker in AdvancedPanel. Pre-filtered to
  // published + not sold-out so the editor never offers products the
  // public page would hide. Thin projection: only the fields the picker
  // + preview snapshot need. Shop remains the single source of truth.
  const ownerProducts = await listProductsByShop(me.id, { onlyPublished: true });
  const shopProducts = ownerProducts
    .filter((p) => p.stockStatus !== 'sold_out')
    .map((p) => ({
      id: p.id,
      name: p.name,
      priceMinor: p.priceMinor,
      currency: p.currency,
      image: p.images[0] ?? null,
    }));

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
        viewerProfileImage={me.profileImage}
        viewerDisplayName={me.displayName}
        viewerLocation={viewerLocation}
        shopProducts={shopProducts}
      />
    </main>
  );
}
