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

interface Props {
  product: Pick<Product, 'id' | 'name' | 'priceMinor' | 'currency' | 'images'> & {
    status?: Product['status'];
    published?: boolean;
  };
  /** Show a lifecycle pill in the corner. Omitted on the public shop. */
  showStatus?: boolean;
}

export default function ListingCard({ product, showStatus = false }: Props) {
  const image = product.images?.[0];
  const lifecycle = effectiveStatus(product);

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
      </div>
      <div className="p-2">
        <div className="text-sm font-medium text-ink-700 line-clamp-1">{product.name || 'Untitled listing'}</div>
        <div className="text-xs text-ink-400">{formatPrice(product.priceMinor || 0, product.currency || 'GBP')}</div>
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
