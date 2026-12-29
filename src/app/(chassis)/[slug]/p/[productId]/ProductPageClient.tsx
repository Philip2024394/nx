'use client';

/**
 * Individual product landing — the destination a shared product link
 * opens to. Deliberately simple so the person who tapped the share link
 * sees exactly ONE product, with a clear path to:
 *
 *   • share it onward (same <NexShare> panel used everywhere);
 *   • message the seller (route into the shop's Chat tab);
 *   • browse the rest of the shop (link to /{slug}).
 *
 * This page is NOT a reimplementation of the ShopView product-detail
 * modal inside PersonalDestination — that modal is still the full
 * purchasing surface (add-to-basket + quote flow) and remains the
 * entry point for in-shop shoppers. This page is purpose-built for
 * share-link recipients: product identity first, discoverability
 * second, no basket semantics.
 */

import Link from 'next/link';
import { useMemo } from 'react';
import type { NexUser, Product } from '@/lib/types';
import ShareButton from '@/components/share/ShareButton';
import { canonicalProductUrl, shopPath } from '@/lib/share/urls';

export default function ProductPageClient({
  owner,
  visitor: _visitor,
  product,
}: {
  owner: NexUser;
  visitor: NexUser;
  product: Product;
}) {
  const url = useMemo(
    () => canonicalProductUrl(owner.slug ?? '', product.id),
    [owner.slug, product.id],
  );
  const priceDisplay = formatPrice(product.priceMinor, product.currency);
  const image = product.images[0] ?? null;

  return (
    <main className="min-h-screen bg-ink-50 dark:bg-ink-950 py-6 sm:py-12 px-4">
      <div className="max-w-xl mx-auto">
        <div className="flex items-center justify-between mb-4">
          <Link
            href={shopPath(owner.slug ?? '')}
            className="text-[12px] font-semibold text-ink-600 dark:text-ink-300 inline-flex items-center gap-1 hover:text-ink-900 dark:hover:text-white"
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
            {owner.displayName}
          </Link>
          <ShareButton
            target={{
              kind: 'product',
              url,
              shopName: owner.displayName,
              productName: product.name,
              imageUrl: image,
              priceDisplay,
            }}
            variant="pill"
            ariaLabel="Share this product"
          />
        </div>

        <article className="bg-white dark:bg-ink-900 rounded-2xl shadow-xl ring-1 ring-ink-100 dark:ring-ink-800 overflow-hidden">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={image}
              alt={product.name}
              className="block w-full h-auto"
              loading="eager"
              decoding="async"
            />
          ) : (
            <div className="aspect-square bg-ink-100 dark:bg-ink-800 grid place-items-center text-ink-400 text-xs">
              No image
            </div>
          )}
          <div className="p-5 sm:p-6">
            <p className="text-[11px] uppercase tracking-[0.14em] font-semibold text-brand-600">
              {owner.displayName}
            </p>
            <h1 className="mt-1 text-xl sm:text-2xl font-bold text-ink-900 dark:text-white leading-tight">
              {product.name}
            </h1>
            {priceDisplay && (
              <p className="mt-2 text-lg font-semibold text-ink-900 dark:text-white">
                {priceDisplay}
              </p>
            )}
            {product.description && (
              <p className="mt-4 text-sm text-ink-700 dark:text-ink-300 leading-relaxed whitespace-pre-line">
                {product.description}
              </p>
            )}
            {product.specifications && product.specifications.length > 0 && (
              <dl className="mt-5 grid grid-cols-1 gap-2 text-sm">
                {product.specifications.map((spec) => (
                  <div key={spec.label} className="flex justify-between gap-4 border-b border-ink-100 dark:border-ink-800 pb-1.5">
                    <dt className="text-ink-500">{spec.label}</dt>
                    <dd className="text-ink-900 dark:text-white text-right">{spec.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            <div className="mt-6 flex flex-col sm:flex-row gap-3">
              <Link
                href={`${shopPath(owner.slug ?? '')}?tab=chat`}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600 transition"
              >
                Message {owner.displayName}
              </Link>
              <Link
                href={shopPath(owner.slug ?? '')}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-white dark:bg-ink-800 text-ink-900 dark:text-white text-sm font-semibold ring-1 ring-ink-200 dark:ring-ink-700 hover:bg-ink-50 dark:hover:bg-ink-700 transition"
              >
                View shop
              </Link>
            </div>
          </div>
        </article>

        <p className="mt-6 text-center text-[11px] text-ink-500">
          NEX · <Link href="/" className="font-semibold hover:text-ink-900 dark:hover:text-white">What is NEX?</Link>
        </p>
      </div>
    </main>
  );
}

function formatPrice(priceMinor: number, currency: string): string | null {
  if (typeof priceMinor !== 'number' || priceMinor <= 0) return null;
  const amount = priceMinor / 100;
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toFixed(2)}`;
  }
}
