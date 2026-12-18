/**
 * ListingCard — compact preview of one shop listing.
 *
 * One shared component so what the seller sees in the workspace grid,
 * what they see in the editor's live preview, and what visitors see
 * on the public shop all draw from the same card. Deliberately simple:
 * square image, name, price, optional status pill. No stats, no
 * buttons — actions live in the parent (e.g. the 3-dot menu).
 */
import type { Product } from '@/lib/types';
import { formatPrice } from '@/lib/plans';
import { calculatePromoPrice, isDiscountPct, isPromoActive } from '@/lib/promo/pricing';

interface Props {
  product: Pick<Product, 'id' | 'name' | 'priceMinor' | 'currency' | 'images'> & {
    status?: Product['status'];
    published?: boolean;
    discountPct?: number | null;
    discountEndsAt?: string | null;
  };
  /** Show a lifecycle pill in the corner. Omitted on the public shop. */
  showStatus?: boolean;
}

export default function ListingCard({ product, showStatus = false }: Props) {
  const image = product.images?.[0];
  const lifecycle = effectiveStatus(product);

  // Promo badge is shown only when the discount is a whitelisted non-zero
  // value AND the offer has not expired. Price breakdown is computed here
  // (not trusted from any upstream string) so the card stays consistent
  // with /api/promotions.
  const pct = product.discountPct ?? 0;
  const promoLive = isDiscountPct(pct) && pct > 0 && isPromoActive(product);
  const promo = promoLive
    ? calculatePromoPrice(product.priceMinor || 0, pct)
    : null;

  return (
    <div className="rounded-xl border border-ink-100 overflow-hidden bg-white">
      <div className="relative aspect-square bg-ink-50">
        {image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={image} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full grid place-items-center text-xs text-ink-300">no image</div>
        )}
        {showStatus && lifecycle !== 'published' && (
          <span className={pillClass(lifecycle)}>
            {lifecycle === 'draft' ? 'Draft' : 'Paused'}
          </span>
        )}
        {promo && (
          <span
            className="absolute bottom-2 left-2 text-[10px] font-bold text-ink-900 bg-[#d4a84a] rounded-full px-1.5 py-0.5 shadow-sm leading-none"
            aria-label={`${promo.discountPct} percent off`}
          >
            -{promo.discountPct}%
          </span>
        )}
      </div>
      <div className="p-2">
        <div className="text-sm font-medium text-ink-700 line-clamp-1">{product.name || 'Untitled listing'}</div>
        {promo ? (
          <div className="text-xs flex items-baseline gap-1.5">
            <span className="text-ink-700 font-semibold">
              {formatPrice(promo.promoMinor, product.currency || 'GBP')}
            </span>
            <span className="text-ink-400 line-through">
              {formatPrice(promo.originalMinor, product.currency || 'GBP')}
            </span>
          </div>
        ) : (
          <div className="text-xs text-ink-400">{formatPrice(product.priceMinor || 0, product.currency || 'GBP')}</div>
        )}
      </div>
    </div>
  );
}

function effectiveStatus(p: { published?: boolean; status?: Product['status'] }): 'draft' | 'published' | 'paused' {
  if (p.status) return p.status;
  return p.published ? 'published' : 'draft';
}

function pillClass(s: 'draft' | 'published' | 'paused'): string {
  const base = 'absolute top-2 left-2 text-[10px] font-semibold uppercase tracking-wide rounded-full px-1.5 py-0.5 border';
  if (s === 'draft') return `${base} bg-white text-ink-700 border-ink-200`;
  return `${base} bg-white text-ink-700 border-ink-200`;
}
