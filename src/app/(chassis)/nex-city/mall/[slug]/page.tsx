import CityEnvironmentView from '@/components/nex-city/CityEnvironmentView';

export const dynamic = 'force-dynamic';

export default async function CityMallPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <CityEnvironmentView slug={slug} expectedCategory="shopping_mall" />;
}
