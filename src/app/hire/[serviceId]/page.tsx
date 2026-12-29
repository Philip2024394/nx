/**
 * /hire/[serviceId] — Stage F P3 (2026-12-26).
 *
 * Production customer entry for the Hire pipeline, distinct from the
 * `/demo/hire` surface which remains the labelled-demo playground.
 *
 * Contract (owner-sealed):
 *   - Reads the catalogue from Supabase. When the service-role env is
 *     not bound (`adminOrNull()` returns null), we render an
 *     awaiting-binding shell — NEX does NOT fabricate a product.
 *   - On bound + readable product of kind `creator_service`, we
 *     construct a scope-minimal view model and render the same
 *     `HireHandoffClient` the demo page already uses, but in real
 *     mode. Submit POSTs to `/api/hire/enquiries`; success navigates
 *     to `/my-hires/{enquiryId}`; failure NEVER falls back to
 *     sessionStorage (owner-sealed guarantee from Stage E).
 *   - A product that is unpublished / soft-deleted / of the wrong
 *     kind renders the same safe "not available" shell as an unknown
 *     id. We do not disclose publication state to anonymous viewers.
 *
 * Why the same client as /demo/hire:
 *   DRY on the form. The `mode="real"` branch already has the submit,
 *   error surfacing, and no-fallback guarantees proven in the Stage E
 *   Playwright suite. Introducing a parallel real-only client would
 *   divergence-risk the no-false-success invariant.
 *
 * Why we read via the service-role client (adminOrNull):
 *   The catalogue read for an anonymous customer visiting a hire page
 *   is a public surface — pricing, package list, creator display name.
 *   RLS policies on `products` already gate publication state; we use
 *   the service-role here only to centralise the no-fabrication guard
 *   (binding check) rather than for privilege escalation. Any
 *   `productKind !== 'creator_service'` row short-circuits before any
 *   UI render.
 */
import 'server-only';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import PhoneFrame from '@/components/PhoneFrame';
import { adminOrNull } from '@/lib/server/supabase-admin';
import { HireHandoffClient } from '@/app/demo/hire/HireHandoffClient';
import type { DemoCreatorService } from '@/lib/demo/creator-services';
import type { Currency } from '@/lib/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

interface ProductRow {
  id: string;
  shop_user_id: string;
  name: string;
  description: string | null;
  price_minor: number;
  currency: string;
  images: string[] | null;
  published: boolean;
  soft_deleted_at: string | null;
  product_kind: 'good' | 'creator_service' | null;
}

interface VariantRow {
  id: string;
  product_id: string;
  axis: string;
  label: string;
  value: string;
  price_minor_override: number | null;
  sort_order: number;
}

interface UserRow {
  id: string;
  display_name: string;
  slug: string | null;
  profile_image: string | null;
  about: string | null;
  tier: 'free' | 'pro' | 'business' | null;
}

function AwaitingBindingShell({ reason }: { reason: string }) {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Hire creator — mobile preview">
        <div className="px-4 py-8">
          <h1 className="text-xl font-semibold">Hire creator</h1>
          <p className="mt-4 text-sm text-gray-600">{reason}</p>
          <p className="mt-6 text-sm">
            <Link href="/creator" className="underline">
              Browse creators
            </Link>
          </p>
        </div>
      </PhoneFrame>
    </main>
  );
}

export default async function HireProductionEntry({
  params,
}: {
  params: Promise<{ serviceId: string }>;
}) {
  const { serviceId } = await params;

  if (!serviceId) {
    redirect('/creator');
  }

  const client = adminOrNull();
  if (!client) {
    // Supabase binding not available in this environment. Honour the
    // owner-sealed rule: NEX does not fabricate activity. The route
    // exists, the entry point is real, but no product is shown until
    // the data source is reachable.
    return (
      <AwaitingBindingShell
        reason="This hire entry becomes live once the NEX Supabase project is bound. No creator catalogue is shown until the real data source is reachable — NEX does not fabricate products."
      />
    );
  }

  // Product read. A failed query, a soft-deleted row, an unpublished
  // row, or a wrong product_kind all collapse to the SAME "not
  // available" shell so the anonymous visitor cannot distinguish a
  // misspelled id from a paused listing.
  const productResp = await client
    .from('products')
    .select(
      'id, shop_user_id, name, description, price_minor, currency, images, published, soft_deleted_at, product_kind',
    )
    .eq('id', serviceId)
    .maybeSingle();

  const product = productResp.data as unknown as ProductRow | null;

  if (
    !product
    || product.soft_deleted_at
    || !product.published
    || product.product_kind !== 'creator_service'
  ) {
    return (
      <AwaitingBindingShell reason="This service is not currently available to hire." />
    );
  }

  const [variantsResp, creatorResp] = await Promise.all([
    client
      .from('product_variants')
      .select('id, product_id, axis, label, value, price_minor_override, sort_order')
      .eq('product_id', product.id)
      .order('sort_order', { ascending: true }),
    client
      .from('users')
      .select('id, display_name, slug, profile_image, about, tier')
      .eq('id', product.shop_user_id)
      .maybeSingle(),
  ]);

  const variants = ((variantsResp.data as unknown as VariantRow[] | null) ?? []).filter(
    (v) => v.axis === 'package',
  );
  const creator = creatorResp.data as unknown as UserRow | null;

  // A creator-service product with no package variants is a misconfig
  // on the seller's side — surface as not-available. The intake form
  // requires at least one package to seed the advertised route.
  if (!creator || variants.length === 0) {
    return (
      <AwaitingBindingShell reason="This service is not currently available to hire." />
    );
  }

  // Shape the real rows into the DemoCreatorService view model the
  // client already consumes. The client treats this as read-only
  // display data — the authoritative ids used for the POST body are
  // the `realProductId`, `realVariantId`, `realCreatorUserId` props
  // below, not fields on the view model.
  const currency = (product.currency.toUpperCase() as Currency) ?? ('GBP' as Currency);
  const packages = variants.map((v) => ({
    id: v.id,
    axis: 'package' as const,
    label: v.label,
    value: v.value,
    priceMinorOverride: v.price_minor_override,
    sortOrder: v.sort_order,
    description: v.label,
    turnaround: '—',
    includes: [],
    priceMinor: v.price_minor_override ?? product.price_minor,
  }));

  const service = {
    product: {
      id: product.id,
      shopUserId: product.shop_user_id,
      name: product.name,
      description: product.description ?? '',
      priceMinor: product.price_minor,
      currency,
      images: product.images ?? [],
      published: product.published,
      productKind: 'creator_service' as const,
    },
    packages,
    creator: {
      id: creator.id,
      displayName: creator.display_name,
      handle: creator.slug ?? creator.id,
      tagline: '',
      profileImage: creator.profile_image ?? '',
      intro: creator.about ?? '',
      rating: 0,
      moreFromCreator: [],
      tier: (creator.tier ?? 'free') as 'free' | 'pro' | 'business',
    },
    // feedPost is used only for the demo's hero video. In the real
    // entry the catalogue page's hero is shown upstream; the intake
    // form itself does not render it.
    feedPost: null,
  } as unknown as DemoCreatorService;

  const initialPackageId = packages[0]?.id ?? '';

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Hire creator — mobile preview">
        <header className="sticky top-0 z-20 border-b border-ink-100 bg-white">
          <div className="flex items-center gap-3 px-4 py-3">
            <Link
              href="/creator"
              className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100"
              aria-label="Back to creators"
            >
              <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
                <path d="M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
              </svg>
            </Link>
            <div className="min-w-0 flex-1">
              <h1 className="text-base font-bold text-ink-900">Hire creator</h1>
              <p className="text-xs text-ink-500">{product.name}</p>
            </div>
            <span
              data-testid="intake-mode-badge"
              className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600"
            >
              Real
            </span>
          </div>
        </header>

        <div className="px-4 py-6">
          <HireHandoffClient
            service={service}
            initialPackageId={initialPackageId}
            mode="real"
            realCreatorUserId={product.shop_user_id}
            realProductId={product.id}
            realVariantId={initialPackageId || null}
          />
        </div>
      </PhoneFrame>
    </main>
  );
}
