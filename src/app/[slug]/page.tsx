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
  return {
    title: `${owner.displayName} · NEX`,
    description: owner.about ?? `Chat with ${owner.displayName} on NEX.`,
  };
}
