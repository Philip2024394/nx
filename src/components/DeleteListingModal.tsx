'use client';
/**
 * DeleteListingModal — centred confirm sheet shown before a listing is
 * removed. Shows the actual image + title (not a number) so the seller
 * confirms the right thing. The parent is responsible for actually
 * calling DELETE and handling Undo.
 */
import type { Product } from '@/lib/types';

interface Props {
  product: Product | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function DeleteListingModal({ product, busy, onCancel, onConfirm }: Props) {
  if (!product) return null;
  const image = product.images?.[0];
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Delete listing"
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
      onClick={(e) => { if (e.target === e.currentTarget) onCancel(); }}
    >
      <div className="max-w-sm w-full bg-white rounded-2xl shadow-xl p-5">
        <h2 className="text-base font-bold text-ink-700">Delete this listing?</h2>
        <p className="mt-1 text-xs text-ink-400">
          It will stop showing in your shop immediately. You can undo for a few seconds.
        </p>

        <div className="mt-4 flex items-center gap-3 rounded-xl border border-ink-100 p-3">
          <div className="w-14 h-14 rounded-lg bg-ink-50 overflow-hidden grid place-items-center shrink-0">
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={image} alt="" className="w-full h-full object-cover" />
            ) : (
              <span className="text-[10px] text-ink-300">no image</span>
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-medium text-ink-700 line-clamp-1">{product.name}</div>
            <div className="text-xs text-ink-400">
              {(product.priceMinor / 100).toFixed(2)} {product.currency}
            </div>
          </div>
        </div>

        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
          >
            Keep
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="flex-1 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600 disabled:opacity-60"
          >
            {busy ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  );
}
