'use client';
/**
 * PrototypeCompareDrawer — compare UX inside the 3D prototype.
 *
 * Deliberately separate from the canonical `CompareDrawer` used in the
 * Phase 7 flow. The prototype's products are fictional demonstration
 * data; letting them leak into the real `nex-city:compare:v1`
 * localStorage key would pollute real comparisons. So this drawer is:
 *   • In-memory only — state lives in PrototypeApp, never persisted.
 *   • Stamped "Prototype" on every surface.
 *   • Cap at 4 (same UX contract as the real drawer).
 *
 * Expects a parent-managed entry list and a remove callback. The
 * prototype product entries use demo GBP prices clearly labelled.
 */

export interface PrototypeCompareEntry {
  productId: string;
  productName: string;
  shopId: string;
  shopName: string;
  shopAccent: string;
  shopSign: string;
  sampleGbp: number;
  swatch: string;
}

export interface PrototypeCompareDrawerProps {
  entries: PrototypeCompareEntry[];
  onRemove: (productId: string) => void;
  onClear: () => void;
  onClose: () => void;
  onVisitShop: (shopId: string) => void;
  cap: number;
}

export default function PrototypeCompareDrawer({
  entries,
  onRemove,
  onClear,
  onClose,
  onVisitShop,
  cap,
}: PrototypeCompareDrawerProps) {
  if (entries.length === 0) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Prototype product comparison"
      // Above ShopInterior (z-[10000]) so it remains usable inside a shop.
      className="pointer-events-auto fixed inset-x-0 bottom-0 z-[10001] mx-auto max-w-2xl rounded-t-2xl border-t border-white/15 bg-black/92 p-3 text-white shadow-2xl backdrop-blur"
    >
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <BalanceIcon />
          Compare{' '}
          <span className="text-white/60">
            ({entries.length}/{cap})
          </span>
          <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-amber-200">
            Prototype
          </span>
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-medium text-white/85 ring-1 ring-white/10 hover:bg-white/20"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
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
              <th className="py-1.5 pr-2 font-medium">Price (demo)</th>
              <th className="py-1.5 font-medium text-right" aria-label="Actions" />
            </tr>
          </thead>
          <tbody>
            {entries.map((e) => (
              <tr key={e.productId} className="border-t border-white/10">
                <td className="py-2 pr-2">
                  <div className="flex items-center gap-2">
                    <span
                      aria-hidden
                      className="h-8 w-8 flex-shrink-0 rounded-md ring-1 ring-white/15"
                      style={{
                        background: `linear-gradient(135deg, ${e.swatch} 0%, ${e.shopAccent} 100%)`,
                      }}
                    />
                    <span className="truncate font-medium text-white">
                      {e.productName}
                    </span>
                  </div>
                </td>
                <td className="py-2 pr-2 text-white/75">
                  <span className="truncate">{e.shopName}</span>
                </td>
                <td className="py-2 pr-2">
                  <span className="font-mono text-white">£{e.sampleGbp}</span>
                </td>
                <td className="py-2 text-right">
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => onVisitShop(e.shopId)}
                      className="rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1"
                      style={{
                        background: `${e.shopAccent}33`,
                        color: '#fff',
                        borderColor: e.shopAccent,
                      }}
                    >
                      Visit
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(e.productId)}
                      className="rounded-full bg-white/10 p-1 text-white/75 hover:bg-white/20"
                      aria-label={`Remove ${e.productName} from comparison`}
                    >
                      <CloseIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <p className="mt-2 text-[10px] leading-snug text-white/55">
        Prices shown are demonstration values for visual evaluation. No real
        merchants are involved in this prototype.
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
