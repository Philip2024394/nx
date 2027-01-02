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
 *
 * Sealed 2027-01-02 (owner directive: "one business, many channels,
 * zero duplicated data"):
 *   • Products are GROUPED by commercial channel (Retail / Wholesale /
 *     Source). Each section only renders when the merchant has at
 *     least one eligible product in that channel — so a retail-only
 *     shop never gets a silent "Wholesale" header.
 *   • Price + availability copy come from the shared
 *     `channel-display.ts` helpers so the shop entrance speaks the
 *     same language as the search results and channel homepages.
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
import {
  filterByDestination,
  type CommercialDestination,
} from '@/lib/commerce/eligibility';
import {
  channelLabel,
  displayAvailabilityForChannel,
  displayPriceForChannel,
} from '@/lib/nex-city/channel-display';
import type { Product } from '@/lib/types';

export const dynamic = 'force-dynamic';

/** Channel order — retail first (broadest audience), wholesale, source. */
const CHANNEL_ORDER: readonly CommercialDestination[] = [
  'retail',
  'wholesale',
  'source',
];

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

  // 4. Group published products by channel. A product may appear in
  // multiple sections when the seller enabled it in multiple channels
  // — that's honest (the data isn't duplicated, only the rendering).
  const publishedProducts = products.filter((p) => p.published);
  const productsByChannel: Record<CommercialDestination, Product[]> = {
    retail: publishedProducts.filter(filterByDestination('retail')),
    wholesale: publishedProducts.filter(filterByDestination('wholesale')),
    source: publishedProducts.filter(filterByDestination('source')),
    'find-local': [], // not a commercial sell surface here
  };
  const totalEligible =
    productsByChannel.retail.length +
    productsByChannel.wholesale.length +
    productsByChannel.source.length;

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

      {/* Per-channel product sections — only channels the seller has
          opted into render. Honest: no empty "Wholesale" header for
          a retail-only shop. */}
      {totalEligible === 0 ? (
        <p className="rounded-xl bg-black/35 p-3 text-sm text-white/80 ring-1 ring-white/10">
          {user.displayName} has not listed any products yet.
        </p>
      ) : (
        CHANNEL_ORDER.map((channel) => {
          const channelProducts = productsByChannel[channel];
          if (channelProducts.length === 0) return null;
          return (
            <ChannelSection
              key={channel}
              channel={channel}
              products={channelProducts.slice(0, 12)}
              businessName={user.displayName}
              businessId={businessId}
            />
          );
        })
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

/* ────────────────────────────────────────────────────────────────── *
 * Per-channel section                                                *
 * ────────────────────────────────────────────────────────────────── */

function ChannelSection({
  channel,
  products,
  businessName,
  businessId,
}: {
  channel: CommercialDestination;
  products: Product[];
  businessName: string;
  businessId: string;
}) {
  return (
    <section className="mt-4">
      <h2 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-orange-300/90">
        {channelLabel(channel)}
      </h2>
      <ul className="grid grid-cols-2 gap-2">
        {products.map((p) => (
          <li key={`${channel}:${p.id}`}>
            <ChannelProductTile
              product={p}
              channel={channel}
              businessName={businessName}
              businessId={businessId}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

function ChannelProductTile({
  product,
  channel,
  businessName,
  businessId,
}: {
  product: Product;
  channel: CommercialDestination;
  businessName: string;
  businessId: string;
}) {
  const thumb = product.images?.[0];
  const priceCopy = displayPriceForChannel(
    // The helper is typed against CityIndexedProduct but only reads
    // fields that Product also has (commercialModes, currency,
    // priceMinor, stockStatus). Structural compatibility — safe.
    product as unknown as Parameters<typeof displayPriceForChannel>[0],
    channel,
  );
  const availabilityCopy = displayAvailabilityForChannel(
    product as unknown as Parameters<typeof displayAvailabilityForChannel>[0],
    channel,
  );
  return (
    <div className="overflow-hidden rounded-xl bg-black/35 ring-1 ring-white/10">
      <div className="relative">
        {thumb ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={thumb}
            alt=""
            className="h-24 w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="h-24 w-full bg-white/5" />
        )}
        {availabilityCopy && (
          <div className="absolute bottom-1.5 left-1.5 rounded-full bg-black/70 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white/90 ring-1 ring-inset ring-white/20">
            {availabilityCopy}
          </div>
        )}
      </div>
      <div className="p-2">
        <p className="truncate text-xs font-semibold text-white">
          {product.name}
        </p>
        <p className="mt-0.5 text-[11px] font-semibold text-orange-300">
          {priceCopy}
        </p>
        <div className="mt-1.5 flex justify-end">
          <AddToCompareButton
            entry={{
              productId: product.id,
              businessId,
              productName: product.name,
              businessName,
              priceMinor:
                typeof product.priceMinor === 'number'
                  ? product.priceMinor
                  : null,
              currency: product.currency ?? null,
              imageUrl: thumb ?? null,
            }}
          />
        </div>
      </div>
    </div>
  );
}
