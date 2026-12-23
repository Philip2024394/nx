'use client';

/**
 * NEX Live footer — single landscape product card (shared paid + organic).
 *
 * Owner-sealed landscape consistency rule: paid and organic cards use
 * the SAME dimensions and SAME presentation. Variant differs only by:
 *   - label (`Sponsored` for paid, `New on NEX` for organic)
 *   - the `source=...` query param carried in the link
 *
 * Tap → the product's NEX Shop product page (D1 owner default).
 */
import Link from 'next/link';
import type { FooterCardView } from '@/lib/live/footer/types';

interface Props {
  readonly card: FooterCardView;
  readonly variant: 'paid' | 'organic';
  readonly testId?: string;
}

function formatPrice(minor: number, currency: string): string {
  if (!Number.isFinite(minor) || minor <= 0) return '';
  const whole = (minor / 100).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${currency === 'GBP' ? '£' : currency + ' '}${whole}`;
}

export function FooterCard({ card, variant, testId }: Props) {
  const label = variant === 'paid' ? 'Sponsored' : 'New on NEX';
  const priceText = formatPrice(card.priceMinor, card.currency);
  return (
    <Link
      href={card.productUrl}
      data-testid={testId ?? 'footer-card'}
      data-variant={variant}
      data-product-id={card.productId}
      data-shop-id={card.shopUserId}
      className="flex min-w-[42%] flex-shrink-0 snap-start rounded-lg bg-white/10 p-2 shadow-sm backdrop-blur-sm transition-transform hover:scale-[1.01] focus:outline-none focus:ring-2 focus:ring-white/40 sm:min-w-[32%]"
      aria-label={`${card.name} — ${card.shopDisplayName}`}
    >
      <div
        className="h-16 w-24 flex-shrink-0 rounded-md"
        style={{ backgroundColor: card.landscapeImage }}
        aria-hidden="true"
      />
      <div className="ml-2 flex min-w-0 flex-1 flex-col justify-between text-left text-white">
        <div className="min-w-0">
          <div className="truncate text-[11px] font-medium uppercase tracking-wide text-white/70">
            {label}
          </div>
          <div className="truncate text-sm font-semibold leading-tight">
            {card.name}
          </div>
          <div className="truncate text-xs text-white/70">
            {card.shopDisplayName}
          </div>
        </div>
        {priceText && (
          <div className="text-xs font-semibold text-white">{priceText}</div>
        )}
      </div>
    </Link>
  );
}
