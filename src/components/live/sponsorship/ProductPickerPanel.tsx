'use client';

/**
 * NEX Live — Product picker panel (owner-sealed 2026-12-24).
 *
 * Renders the DEMO advertiser catalogue as landscape product cards so a
 * sponsor can pick which existing product to promote. Horizontal browse
 * with snap on narrow viewports; grid on wide.
 *
 * Honest-catalogue contract:
 *   - Each card is built from fields that actually exist on
 *     `DemoAdvertiser` (id, displayName, featuredProductId,
 *     featuredProductTitle, accentColor).
 *   - The demo catalogue has NO product photos, NO descriptions and NO
 *     product prices. Cards therefore show the accent colour as a
 *     NON-PHOTOGRAPHIC swatch placeholder with an explicit
 *     "colour placeholder" label. We do NOT fabricate images, prices or
 *     product copy to make the UI feel richer.
 *   - "Products available to a creator" is not a modelled relationship
 *     in this repo yet. Every advertiser in the catalogue is shown; the
 *     owner's rule explicitly permits "products ... permitted by the
 *     existing catalogue".
 *
 * Controlled component. Parent owns `selectedAdvertiserId`; the panel
 * calls `onSelect` for a chosen card and `onBack` for the Back action.
 */

import type { DemoAdvertiser } from '@/lib/live/sponsorship/demo/catalog';

interface Props {
  readonly advertisers: readonly DemoAdvertiser[];
  readonly selectedAdvertiserId: string | null;
  readonly onSelect: (advertiserId: string) => void;
  readonly onBack: () => void;
}

export function ProductPickerPanel({
  advertisers,
  selectedAdvertiserId,
  onSelect,
  onBack,
}: Props) {
  return (
    <div
      data-testid="product-picker"
      className="mt-3 flex flex-col"
    >
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          data-testid="product-picker-back"
          className="rounded-full px-2 py-1 text-[11px] font-semibold text-gray-700 hover:bg-gray-100"
          aria-label="Back to sponsor composer"
        >
          ← Back
        </button>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-500">
          Choose a product to promote
        </p>
      </div>

      <div
        data-testid="product-picker-track"
        role="group"
        aria-label="Available products"
        className="mt-2 flex max-h-[60vh] flex-col gap-2 overflow-y-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {advertisers.map((a) => {
          const selected = a.id === selectedAdvertiserId;
          return (
            <ProductCard
              key={a.id}
              advertiser={a}
              selected={selected}
              onSelect={() => onSelect(a.id)}
            />
          );
        })}
      </div>

      <p className="mt-2 text-[10px] leading-tight text-gray-500">
        Colour swatch is a placeholder — the demo product catalogue does
        not yet carry product images, descriptions or prices. Nothing
        fabricated.
      </p>
    </div>
  );
}

function ProductCard({
  advertiser,
  selected,
  onSelect,
}: {
  readonly advertiser: DemoAdvertiser;
  readonly selected: boolean;
  readonly onSelect: () => void;
}) {
  const baseCls =
    'relative flex w-full items-stretch gap-0 overflow-hidden rounded-xl border bg-white text-left shadow-sm transition';
  const stateCls = selected
    ? 'border-green-600 ring-2 ring-green-500'
    : 'border-gray-200 hover:border-gray-400';
  return (
    <button
      type="button"
      onClick={onSelect}
      data-testid={`product-card-${advertiser.id}`}
      data-selected={selected ? 'true' : 'false'}
      aria-pressed={selected}
      className={`${baseCls} ${stateCls}`}
    >
      {/* Landscape swatch (left) — fixed aspect, non-photographic */}
      <div
        aria-hidden
        className="h-20 w-28 shrink-0"
        style={{ backgroundColor: advertiser.accentColor }}
      />
      {/* Text column (middle) */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 px-3 py-2">
        <p className="truncate text-[11px] font-semibold text-gray-900">
          {advertiser.featuredProductTitle}
        </p>
        <p className="truncate text-[10px] text-gray-500">
          {advertiser.displayName}
        </p>
        <p className="text-[9px] uppercase tracking-wide text-gray-400">
          Colour placeholder · no image in catalogue
        </p>
      </div>
      {/* Selection circle (right) — gray outline when unselected, solid
          green with a checkmark when selected. */}
      <div className="flex items-center pr-3">
        <span
          data-testid={
            selected
              ? `product-card-${advertiser.id}-selected`
              : `product-card-${advertiser.id}-unselected`
          }
          aria-hidden
          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 transition ${
            selected
              ? 'border-green-600 bg-green-500 text-white'
              : 'border-gray-300 bg-white text-transparent'
          }`}
        >
          <svg
            viewBox="0 0 24 24"
            className="h-4 w-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M5 12l5 5L20 7" />
          </svg>
        </span>
      </div>
    </button>
  );
}
