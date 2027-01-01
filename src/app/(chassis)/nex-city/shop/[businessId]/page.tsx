/**
 * /nex-city/shop/[businessId] — ENTER SHOP destination.
 *
 * Doctrine contract (sealed 2027-01-01):
 *   • The business identity shown here is REAL — pulled from the
 *     canonical NEX store via `getUser` + `listProductsByShop`.
 *   • The chrome around it is the NEX City environment (background,
 *     category header) — NEVER the business's own Sample 2 background.
 *   • If the business has no approved city placement, we 404 rather
 *     than invent a placement just to render a page.
 *
 * This is the adapter — NOT a duplicate shop. The user's actual public
 * profile continues to live at `/[slug]`; this route just renders the
 * same real data inside the city chrome so discovery from the city
 * feels continuous.
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getUser, listProductsByShop } from '@/lib/data/store';
import {
  getAsset,
  getEnvironment,
  listPlacements,
} from '@/lib/nex-city/store';
import CityEnvironmentFrame from '@/components/nex-city/CityEnvironmentFrame';
import CityMerchantCard, {
  type CityMerchantView,
} from '@/components/nex-city/CityMerchantCard';
import ReturnToStreetBanner from '@/components/nex-city/ReturnToStreetBanner';
import AddToCompareButton from '@/components/nex-city/AddToCompareButton';

export const dynamic = 'force-dynamic';

export default async function NexCityShopPage({
  params,
}: {
  params: Promise<{ businessId: string }>;
}) {
  const { businessId } = await params;

  // 1. The business must have a real, approved city placement.
  const placements = await listPlacements({ approvedOnly: true });
  const placement = placements.find((p) => p.businessId === businessId);
  if (!placement) notFound();

  // 2. Fetch the real business record + products.
  const user = await getUser(businessId);
  if (!user) notFound();
  const products = await listProductsByShop(businessId);

  // 3. Resolve the environment chrome.
  const env = await getEnvironment(placement.environmentId);
  if (!env || !env.isPublished) notFound();
  const [bg, hero] = await Promise.all([
    getAsset(env.backgroundAssetId),
    getAsset(env.heroAssetId),
  ]);

  // Narrow business fields — NEVER includes a background field.
  const merchant: CityMerchantView = {
    businessId,
    name: user.displayName,
    tagline: user.tagline ?? undefined,
    logoUrl: user.profileImage ?? undefined,
    primaryProductThumbUrl: products[0]?.images?.[0] ?? undefined,
    // No rating/review/hours data in the NexUser surface today —
    // leave null rather than fabricate.
    rating: null,
    reviewCount: null,
    openingHoursLabel: null,
  };

  return (
    <CityEnvironmentFrame
      environment={env}
      backgroundAsset={bg}
      heroAsset={hero}
      subtitle={`${env.name} · ${user.displayName}`}
    >
      {/* "Back to street" affordance — renders only if the visitor
          arrived here from a StorefrontGrid tile on this business. */}
      <ReturnToStreetBanner businessId={businessId} />

      {/* Header card — the merchant inside the city chrome. */}
      <div className="mb-3">
        <CityMerchantCard merchant={merchant} placement={placement} />
      </div>

      {/* Product grid — real products only. Empty state is honest. */}
      <h2 className="mt-3 mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-white/70">
        Products
      </h2>
      {products.length === 0 ? (
        <p className="rounded-xl bg-black/35 p-3 text-sm text-white/80 ring-1 ring-white/10">
          {user.displayName} has not listed any products yet.
        </p>
      ) : (
        <ul className="grid grid-cols-2 gap-2">
          {products.slice(0, 12).map((p) => {
            const thumb = p.images?.[0];
            return (
              <li key={p.id}>
                <div className="overflow-hidden rounded-xl bg-black/35 ring-1 ring-white/10">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt=""
                      className="h-24 w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="h-24 w-full bg-white/5" />
                  )}
                  <div className="p-2">
                    <p className="truncate text-xs font-semibold text-white">
                      {p.name}
                    </p>
                    {typeof p.priceMinor === 'number' ? (
                      <p className="mt-0.5 text-[11px] text-white/75">
                        {formatPrice(p.priceMinor, p.currency)}
                      </p>
                    ) : null}
                    <div className="mt-1.5 flex justify-end">
                      <AddToCompareButton
                        entry={{
                          productId: p.id,
                          businessId,
                          productName: p.name,
                          businessName: user.displayName,
                          priceMinor:
                            typeof p.priceMinor === 'number' ? p.priceMinor : null,
                          currency: p.currency ?? null,
                          imageUrl: thumb ?? null,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Continue to the canonical public destination for the full
          shop experience (chat, enquiries, share link, etc). That
          destination is owned by the business and rendered outside the
          city — doctrine §2 preserved. */}
      {user.slug ? (
        <div className="mt-4 flex justify-center">
          <Link
            href={`/${user.slug}`}
            className="inline-flex items-center gap-2 rounded-full bg-orange-400/25 px-4 py-2 text-xs font-semibold text-orange-100 ring-1 ring-orange-300/40 hover:bg-orange-400/35"
          >
            Visit full shop
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={2}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="h-3.5 w-3.5"
            >
              <path d="M5 12h14M13 5l7 7-7 7" />
            </svg>
          </Link>
        </div>
      ) : null}
    </CityEnvironmentFrame>
  );
}

function formatPrice(cents: number, currency: string | null | undefined): string {
  const amount = (cents / 100).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  const code = currency ?? 'GBP';
  return `${code} ${amount}`;
}
