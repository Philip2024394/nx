/**
 * NEX City — Experience A ⇄ Experience B cross-nav dock.
 *
 * Sealed 2027-01-02. The immersive surfaces (districts, streets,
 * malls, neighbourhoods) all carry this compact pill so visitors can
 * switch to the product-grid experience without losing the geographic
 * context they were exploring. Same merchants, different lens.
 *
 * The complementary pill on the product-grid side lives in
 * `/nex-city/search/page.tsx` and the three channel homepages — it
 * routes the other direction (grid → shop fronts).
 *
 * Keeping the widget small is intentional: "small toggle" is the
 * owner's word, not a feature that competes with the primary
 * storefront grid.
 */
import Link from 'next/link';

export interface CityExperienceCrossNavProps {
  /** Where tapping the pill lands the visitor. Usually a search URL
   *  scoped to the district / street name. */
  productGridHref: string;
  /** Secondary label — the "from" context, shown as the second line. */
  contextLabel?: string;
}

export default function CityExperienceCrossNav({
  productGridHref,
  contextLabel,
}: CityExperienceCrossNavProps) {
  return (
    <Link
      href={productGridHref}
      className="group mx-auto flex max-w-sm items-center justify-between gap-3 rounded-2xl bg-black/55 px-3 py-2 text-[12px] text-white ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
    >
      <span className="flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="grid h-7 w-7 shrink-0 place-items-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
        >
          <GridGlyph />
        </span>
        <span className="min-w-0 truncate">
          <span className="font-semibold text-white">
            View as product grid
          </span>
          {contextLabel ? (
            <>
              {' '}
              <span className="text-white/60">· {contextLabel}</span>
            </>
          ) : null}
        </span>
      </span>
      <span
        aria-hidden="true"
        className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5"
      >
        <ChevronRight />
      </span>
    </Link>
  );
}

function GridGlyph() {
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
      <rect x="3" y="3" width="7" height="7" rx="1.5" />
      <rect x="14" y="3" width="7" height="7" rx="1.5" />
      <rect x="3" y="14" width="7" height="7" rx="1.5" />
      <rect x="14" y="14" width="7" height="7" rx="1.5" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
