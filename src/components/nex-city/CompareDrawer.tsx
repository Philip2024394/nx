'use client';
/**
 * CompareDrawer — Phase 7 comparison surface.
 *
 * Owner-sealed shape (2027-01-01):
 *   • Collapsed: a small floating pill bottom-right with the current
 *     count. Hidden entirely when the set is empty.
 *   • Expanded: a bottom sheet with a product table. Each row shows
 *     image, product name, business name, price, and an individual
 *     remove control. Empty price cells render "Price on request" —
 *     we NEVER invent a number.
 *   • "Clear all" empties the set. The "X" at the top collapses the
 *     sheet but preserves the set.
 *
 * This component renders nothing server-side; it reads the client-only
 * CompareContext. The nex-city layout mounts exactly one instance.
 */
import Link from 'next/link';
import { useCompare } from './CompareContext';
import { formatComparePrice } from '@/lib/nex-city/compare-store';

export default function CompareDrawer() {
  const { entries, isOpen, open, close, remove, clear, cap } = useCompare();

  if (entries.length === 0) return null;

  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={open}
        className="fixed bottom-20 right-4 z-40 inline-flex items-center gap-2 rounded-full bg-orange-500 px-3.5 py-2 text-xs font-semibold text-white shadow-xl ring-1 ring-white/20 hover:brightness-110"
        aria-label={`Open comparison drawer — ${entries.length} of ${cap} products`}
      >
        <BalanceIcon />
        <span>Compare</span>
        <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-bold">
          {entries.length}
        </span>
      </button>
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Product comparison"
      className="fixed inset-x-0 bottom-0 z-50 mx-auto max-w-2xl rounded-t-2xl border-t border-white/15 bg-black/92 p-3 text-white shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BalanceIcon />
          Compare <span className="text-white/60">({entries.length}/{cap})</span>
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={clear}
            className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 ring-1 ring-white/10 hover:bg-white/20"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={close}
            className="rounded-full bg-white/10 p-1.5 text-white/85 ring-1 ring-white/10 hover:bg-white/20"
            aria-label="Collapse drawer"
          >
            <CloseIcon />
          </button>
        </div>
      </div>

      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[10px] uppercase tracking-[0.12em] text-white/55">
            <tr>
              <th className="py-1.5 pr-2 font-medium">Product</th>
              <th className="py-1.5 pr-2 font-medium">Shop</th>
              <th className="py-1.5 pr-2 font-medium">Price</th>
              <th className="py-1.5 font-medium text-right" aria-label="Remove" />
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => {
              const price = formatComparePrice(e.priceMinor, e.currency);
              return (
                <tr key={e.productId} className="border-t border-white/10">
                  <td className="py-2 pr-2">
                    <div className="flex items-center gap-2">
                      <div className="h-8 w-8 flex-shrink-0 overflow-hidden rounded-md bg-white/10 ring-1 ring-white/10">
                        {e.imageUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={e.imageUrl}
                            alt=""
                            className="h-full w-full object-cover"
                            loading="lazy"
                          />
                        ) : null}
                      </div>
                      <span className="truncate font-medium text-white">
                        {e.productName}
                      </span>
                    </div>
                  </td>
                  <td className="py-2 pr-2 text-white/75">
                    <span className="truncate">{e.businessName}</span>
                  </td>
                  <td className="py-2 pr-2">
                    {price ? (
                      <span className="font-mono text-white">{price}</span>
                    ) : (
                      <span className="text-white/55 italic">Price on request</span>
                    )}
                  </td>
                  <td className="py-2 text-right">
                    <div className="inline-flex items-center gap-1">
                      <Link
                        href={`/nex-city/shop/${e.businessId}`}
                        onClick={close}
                        className="rounded-full bg-orange-400/25 px-2 py-0.5 text-[10px] font-semibold text-orange-100 ring-1 ring-orange-300/40 hover:bg-orange-400/35"
                      >
                        Shop
                      </Link>
                      <button
                        type="button"
                        onClick={() => remove(e.productId)}
                        className="rounded-full bg-white/10 p-1 text-white/75 hover:bg-white/20"
                        aria-label={`Remove ${e.productName} from comparison`}
                      >
                        <CloseIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[10px] leading-snug text-white/55">
        Prices shown verbatim from each shop. NEX never invents a number.
      </p>
    </div>
  );
}

function BalanceIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5"
      aria-hidden="true"
    >
      <path d="M12 3v18" />
      <path d="M5 21h14" />
      <path d="M5 8l-3 7a4 4 0 0 0 6 0L5 8z" />
      <path d="M19 8l-3 7a4 4 0 0 0 6 0L19 8z" />
      <path d="M5 8h14" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M18 6L6 18M6 6l12 12" />
    </svg>
  );
}
