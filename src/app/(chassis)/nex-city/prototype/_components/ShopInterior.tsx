'use client';

import type { PrototypeShop } from './shops';

export function ShopInterior({
  shop,
  onReturn,
  onContact,
  onToggleCompare,
  compareProductIds,
  compareCap,
  compareCount,
}: {
  shop: PrototypeShop;
  onReturn: () => void;
  onContact: (productId?: string) => void;
  onToggleCompare?: (productId: string) => void;
  compareProductIds?: Set<string>;
  compareCap?: number;
  compareCount?: number;
}) {
  const canAddMore =
    compareCap === undefined ||
    compareCount === undefined ||
    compareCount < compareCap;
  return (
    <div className="fixed inset-0 z-[10000] flex flex-col bg-[#0b0d12]/95 text-white">
      {/* Top bar */}
      <div
        className="flex items-center justify-between border-b border-white/10 px-6 py-4"
        style={{ background: `linear-gradient(90deg, ${shop.sign} 0%, #0b0d12 100%)` }}
      >
        <div className="flex items-center gap-4">
          <div
            aria-hidden
            className="flex h-12 w-12 items-center justify-center rounded-lg font-black"
            style={{ background: shop.accent, color: shop.sign }}
          >
            {shop.name.charAt(0)}
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">{shop.name}</h1>
            <p className="text-xs uppercase tracking-[0.22em] text-white/60">
              Prototype demonstration · not a real merchant
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onReturn}
          className="rounded-md border border-white/20 bg-white/5 px-4 py-2 text-sm font-semibold transition hover:bg-white/10"
        >
          ← RETURN TO STREET
        </button>
      </div>

      {/* Hero storefront strip */}
      <div
        aria-hidden
        className="h-32 w-full shrink-0"
        style={{
          background: `linear-gradient(180deg, ${shop.facade} 0%, ${shop.sign} 100%)`,
        }}
      >
        <div className="mx-auto flex h-full max-w-5xl items-end justify-between px-6 pb-3">
          <span className="rounded bg-black/40 px-2 py-1 text-[10px] uppercase tracking-widest">
            Storefront preview
          </span>
          <span
            className="text-3xl font-black tracking-tight"
            style={{ color: '#f7f1dd' }}
          >
            {shop.signText}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-5xl px-6 py-8">
          <p className="mb-6 max-w-2xl text-sm text-white/70">{shop.tagline}</p>

          <div className="mb-3 flex items-center gap-2 text-xs uppercase tracking-widest text-white/50">
            <span>Sample catalogue</span>
            <span className="h-px flex-1 bg-white/10" />
            <span>Demo prices only</span>
          </div>

          <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {shop.products.map((p) => (
              <li
                key={p.id}
                className="overflow-hidden rounded-xl border border-white/10 bg-white/[0.04] shadow-lg transition hover:border-white/20 hover:bg-white/[0.06]"
              >
                {/* Product photograph placeholder — uses shop palette so it reads as a photo tile */}
                <div
                  className="relative aspect-[4/3] w-full"
                  style={{
                    background: `linear-gradient(135deg, ${p.swatch} 0%, ${shop.accent} 60%, ${shop.sign} 100%)`,
                  }}
                >
                  <div className="absolute inset-0 flex items-center justify-center">
                    <div
                      className="h-16 w-36 rounded-md border border-white/30 shadow-xl"
                      style={{ background: p.swatch }}
                    />
                  </div>
                  <span className="absolute left-2 top-2 rounded bg-black/40 px-2 py-0.5 text-[10px] uppercase tracking-widest">
                    Sample image
                  </span>
                </div>
                <div className="p-4">
                  <div className="mb-2 flex items-start justify-between gap-2">
                    <h3 className="text-sm font-semibold leading-tight">{p.name}</h3>
                    <span
                      className="shrink-0 rounded-md px-2 py-0.5 text-xs font-bold"
                      style={{ background: shop.accent, color: shop.sign }}
                    >
                      £{p.sampleGbp}
                    </span>
                  </div>
                  <p className="mb-3 text-xs text-white/60">{p.description}</p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onContact(p.id)}
                      className="flex-1 rounded-md border border-white/15 bg-white/5 py-2 text-xs font-semibold uppercase tracking-widest transition hover:bg-white/10"
                    >
                      Contact
                    </button>
                    {onToggleCompare && (() => {
                      const inCompare = compareProductIds?.has(p.id) ?? false;
                      const disabled = !inCompare && !canAddMore;
                      return (
                        <button
                          type="button"
                          onClick={() => onToggleCompare(p.id)}
                          disabled={disabled}
                          aria-pressed={inCompare}
                          className={[
                            'rounded-md px-3 py-2 text-xs font-semibold uppercase tracking-widest transition',
                            inCompare
                              ? 'border border-amber-400 bg-amber-400/20 text-amber-200'
                              : 'border border-white/15 bg-white/5 text-white hover:bg-white/10',
                            disabled ? 'cursor-not-allowed opacity-40' : '',
                          ]
                            .filter(Boolean)
                            .join(' ')}
                          title={
                            disabled
                              ? `Compare is full (${compareCap}). Remove one first.`
                              : inCompare
                                ? 'Remove from comparison'
                                : 'Add to comparison'
                          }
                        >
                          {inCompare ? '✓ Added' : '+ Compare'}
                        </button>
                      );
                    })()}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          <div className="mt-8 rounded-lg border border-amber-500/30 bg-amber-500/5 p-4 text-xs text-amber-200/80">
            <strong className="mr-2 font-bold uppercase tracking-widest text-amber-300">
              Prototype notice:
            </strong>
            All prices, product descriptions and branding shown here are
            demonstration content for visual evaluation of NEX City. No real
            merchants, inventory, orders or payments are involved.
          </div>
        </div>
      </div>

      {/* Bottom bar */}
      <div className="flex items-center justify-between border-t border-white/10 bg-black/40 px-6 py-3">
        <span className="text-[10px] uppercase tracking-widest text-white/40">
          NEX City · Prototype shopfront · local only
        </span>
        <button
          type="button"
          onClick={() => onContact()}
          className="rounded-md px-4 py-2 text-sm font-semibold"
          style={{ background: shop.accent, color: shop.sign }}
        >
          CONTACT SELLER
        </button>
      </div>
    </div>
  );
}
