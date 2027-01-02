/**
 * /nex-city/storefront-preview/[templateSlug]
 *
 * Stage 4.c reference preview route. Renders an HQ-owned storefront
 * template with a sample business name, without creating a real
 * placement or touching §11 approval. This is how HQ (and owner review)
 * sees the template rendering before any real business is attached.
 *
 * Route contract:
 *   • `templateSlug` — the HQ template's `slug`.
 *   • `?name=…`      — optional sample business name to paint on the
 *                      billboard. Defaults to the template's label.
 *
 * Intentionally:
 *   • Does NOT create a `CityMerchantPlacement` — the §11 seed rule is
 *     preserved. This is a platform-controlled preview, not a business
 *     storefront.
 *   • Does NOT join against `data/store.ts` — no dependency on any
 *     individual business account.
 *   • Respects unpublished templates — returns notFound() for them,
 *     same safety posture as the real street.
 *
 * The same `CityStorefrontBillboard` component used here will be reused
 * by InteractiveStreet, StorefrontGrid and individual shop pages in
 * Stage 4.f once HQ approval wiring exists.
 */
import { notFound } from 'next/navigation';

import CityStorefrontBillboard from '@/components/nex-city/CityStorefrontBillboard';
import {
  getAsset,
  getStorefrontTemplateBySlug,
} from '@/lib/nex-city/store';

export const dynamic = 'force-dynamic';

export default async function StorefrontPreviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ templateSlug: string }>;
  searchParams: Promise<{ name?: string | string[] }>;
}) {
  const { templateSlug } = await params;
  const { name: rawName } = await searchParams;

  const template = await getStorefrontTemplateBySlug(templateSlug);
  if (!template) notFound();
  if (!template.isPublished) notFound();

  const asset = await getAsset(template.storefrontAssetId);
  if (!asset) notFound();

  const requestedName = Array.isArray(rawName) ? rawName[0] : rawName;
  const businessName = (requestedName ?? template.label).trim();

  return (
    <main
      style={{
        minHeight: '100vh',
        background: '#111',
        color: '#fff',
        padding: '16px',
      }}
    >
      <header style={{ marginBottom: 12 }}>
        <h1 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
          HQ storefront preview
        </h1>
        <p style={{ fontSize: 13, opacity: 0.7, margin: '4px 0 0' }}>
          {template.label} · sample name: {businessName}
        </p>
      </header>
      <div style={{ maxWidth: 520, margin: '0 auto' }}>
        <CityStorefrontBillboard
          template={template}
          storefrontAsset={asset}
          businessName={businessName}
        />
      </div>
      <footer style={{ marginTop: 16, fontSize: 12, opacity: 0.55 }}>
        Preview only. Original image is never modified — the name is an
        SVG overlay that respects the template&rsquo;s billboard geometry.
        Change the sample name with{' '}
        <code style={{ background: '#222', padding: '2px 4px', borderRadius: 3 }}>
          ?name=Your+Name
        </code>
        .
      </footer>
    </main>
  );
}
