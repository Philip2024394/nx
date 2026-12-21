import { notFound } from 'next/navigation';
import { getUserBySlug, listProductsByShop } from '@/lib/data/store';
import { getOrCreateVisitor } from '@/lib/session/session';
import PersonalDestination from '@/components/PersonalDestination';
import PhoneFrame from '@/components/PhoneFrame';
import SampleProfileRibbon from '@/components/landing/SampleProfileRibbon';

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
  const products = await listProductsByShop(owner.id, { onlyPublished: true });
  const isSample = sp.sample === '1';
  return (
    <PhoneFrame ariaLabel={`${owner.displayName}'s NEX destination`}>
      {isSample && <SampleProfileRibbon />}
      <PersonalDestination
        owner={owner}
        visitor={visitor}
        products={products}
        chassisWrapped
        isSample={isSample}
      />
    </PhoneFrame>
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
  return {
    title: `${owner.displayName} · NEX`,
    description: owner.about ?? `Chat with ${owner.displayName} on NEX.`,
    manifest: `/api/manifest/${encodeURIComponent(slug)}`,
  };
}
