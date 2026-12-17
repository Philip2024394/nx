import { notFound } from 'next/navigation';
import { getUserBySlug, listProductsByShop } from '@/lib/data/store';
import { getOrCreateVisitor } from '@/lib/session/session';
import PersonalDestination from '@/components/PersonalDestination';

type Params = Promise<{ slug: string }>;

export default async function SlugPage({ params }: { params: Params }) {
  const { slug } = await params;
  const owner = await getUserBySlug(slug);
  if (!owner) notFound();
  const visitor = await getOrCreateVisitor();
  const products = await listProductsByShop(owner.id, { onlyPublished: true });
  return <PersonalDestination owner={owner} visitor={visitor} products={products} />;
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
