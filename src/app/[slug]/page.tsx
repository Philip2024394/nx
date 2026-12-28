import { notFound } from 'next/navigation';
import { areAcceptedContacts, getUserBySlug, listProductsByShop } from '@/lib/data/store';
import { getOrCreateVisitor } from '@/lib/session/session';
import PersonalDestination from '@/components/PersonalDestination';
import PhoneFrame from '@/components/PhoneFrame';
import SampleProfileRibbon from '@/components/landing/SampleProfileRibbon';
import { CreatorGigContainer } from '@/components/creator/CreatorGigContainer';
import { canViewProfile, isShopEnabled } from '@/lib/account/preferences';
import { canonicalShopUrl } from '@/lib/share/urls';

type Params = Promise<{ slug: string }>;
type SearchParams = Promise<Record<string, string | string[] | undefined>>;

/*
 * Owner directive 2026-12-19 (Option B): the standalone NEX destination
 * at `/[slug]` must present inside the established iPhone-frame chassis
 * on desktop, matching the landing-page PhoneMock aesthetic. Mobile
 * drops the bezel and fills the screen naturally (a phone visitor
 * already IS inside a phone). The existing <PhoneFrame> component was
 * built for exactly this; we reuse it rather than inventing another
 * shell. `chassisWrapped` on PersonalDestination makes its inner root
 * fill the usable rim instead of painting its own `max-w-md` card.
 *
 * Owner directive 2026-12-21 (§4): when the destination is reached
 * via the guest-welcome surface (query flag `?sample=1`), overlay a
 * "Sample NEX profile" ribbon so the visitor is never confused into
 * thinking they've entered their own account or that this persona
 * represents NEX itself. Direct share links from outside the app do
 * NOT carry the flag — the owner's real NEX remains their public
 * destination.
 */
export default async function SlugPage({
  params,
  searchParams,
}: {
  params: Params;
  searchParams: SearchParams;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const owner = await getUserBySlug(slug);
  if (!owner) notFound();
  const visitor = await getOrCreateVisitor();

  // Profile-visibility gate (owner-sealed 2026-12-22):
  //   hidden    → always 404 to non-owners
  //   contacts  → 404 unless visitor is the owner or an accepted contact
  //   public    → anyone can view
  // We return notFound() rather than a 403 page because the visibility
  // mode is itself a privacy choice — leaking "exists but hidden" would
  // defeat its purpose.
  const viewerIsOwner = visitor.id === owner.id;
  const isAcceptedContact = viewerIsOwner
    ? false
    : await areAcceptedContacts(owner.id, visitor.id);
  if (!canViewProfile({ owner, viewerIsOwner, isAcceptedContact })) {
    notFound();
  }

  // Shop OFF: identity + chat surfaces still render; the shop tab shows
  // "This shop is currently unavailable" and listings are not passed in,
  // so no product is discoverable through this page.
  const shopDisabled = !isShopEnabled(owner);
  const products = shopDisabled
    ? []
    : await listProductsByShop(owner.id, { onlyPublished: true });
  const isSample = sp.sample === '1';
  return (
    <main>
      {/* sr-only h1 — PersonalDestination's visible header is a <div>, so
          we add an invisible h1 here to satisfy page-has-heading-one
          without changing the visual design. */}
      <h1 className="sr-only">{owner.displayName}&apos;s NEX destination</h1>
      <PhoneFrame ariaLabel={`${owner.displayName}'s NEX destination`}>
        {isSample && <SampleProfileRibbon />}
        <PersonalDestination
          owner={owner}
          visitor={visitor}
          products={products}
          chassisWrapped
          isSample={isSample}
          shopDisabled={shopDisabled}
        />
      </PhoneFrame>
      {/* Creator gig container — footer area for /[slug].
          Renders ONLY when the owner has at least one published
          creator_service product. Pure-shop owners see nothing. The
          sealed /creator demo is NOT touched by this change. */}
      {products.some((p) => p.productKind === 'creator_service') ? (
        <div className="mx-auto mt-4 w-full max-w-md px-3 pb-6">
          <CreatorGigContainer owner={owner} products={products} rating={null} />
        </div>
      ) : null}
    </main>
  );
}

export async function generateMetadata({ params }: { params: Params }) {
  const { slug } = await params;
  const owner = await getUserBySlug(slug);
  if (!owner) return { title: 'NEX' };
  // Per-contact manifest override: when the user opens their browser's
  // Add-to-Home-Screen action from this page, the resulting shortcut
  // carries THIS contact's name and avatar — not the generic NEX one —
  // because the browser reads whichever manifest is linked on the page.
  //
  // OG / Twitter card metadata (owner directive 2026-12-22, §6):
  // enrich the social-preview surface so a shared NEX destination
  // renders a proper card on WhatsApp, Slack, iMessage, Twitter/X,
  // Facebook, LinkedIn etc. The crawler reads these from the
  // server-rendered HTML — client-only updates would be invisible.
  const url = canonicalShopUrl(slug);
  const title = `${owner.displayName} · NEX`;
  const description = owner.about ?? `Chat with ${owner.displayName} on NEX.`;
  const image = owner.profileImage ?? undefined;
  return {
    title,
    description,
    manifest: `/api/manifest/${encodeURIComponent(slug)}`,
    alternates: { canonical: url },
    openGraph: {
      type: 'website',
      url,
      title,
      description,
      siteName: 'NEX',
      images: image ? [{ url: image, alt: owner.displayName }] : [],
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      images: image ? [image] : [],
    },
  };
}
