/**
 * Door Knocker — package card.
 *
 * Presentational RSC. Renders a single tier's image, name, tagline,
 * indicative price (clearly non-binding), inclusions and envelope.
 * Caller decides layout (grid cell on /packages, horizontal row on
 * /checkout/door-knocker, etc.) by wrapping the card in a container.
 *
 * Accessibility: the image carries real alt text (not decorative) and
 * the price is wrapped in a `<data>` element so assistive tech can
 * announce the numeric value alongside the "indicative" qualifier.
 *
 * Owner invariant: the CTA this card exposes is ALWAYS disabled while
 * `DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE` is false. We honour that at
 * the semantic level — the element is a disabled <button>, not a
 * styled-to-look-disabled <a href>. A keyboard, screen reader or
 * automation sees the disabled state, not just the visuals.
 */
import Link from 'next/link';
import {
  DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE,
  formatDoorKnockerPrice,
  type DoorKnockerPackage,
} from '@/lib/door-knocker/pricing';

export default function PackageCard({
  pkg,
  highlight = false,
  configureHref,
}: {
  pkg: DoorKnockerPackage;
  /** Visually elevate one tier (used for Professional on /packages). */
  highlight?: boolean;
  /**
   * If provided, renders a "Configure" link pointing at this href. The
   * link navigates — it does NOT submit a purchase. Purchase remains
   * disabled regardless of the link being present.
   */
  configureHref?: string;
}) {
  const price = formatDoorKnockerPrice(pkg);
  const purchasable = DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE;

  return (
    <article
      className={
        'group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-soft transition ' +
        (highlight
          ? 'border-brand-500/60 shadow-[0_18px_50px_-18px_rgba(255,114,0,0.35)]'
          : 'border-ink-100 hover:shadow-[0_18px_50px_-18px_rgba(10,11,16,0.25)]')
      }
    >
      {highlight && (
        <div className="absolute top-3 right-3 z-10 px-2.5 py-1 rounded-full bg-brand-500 text-white text-[10px] font-bold uppercase tracking-wider shadow">
          Most popular
        </div>
      )}

      <div className="relative aspect-[4/3] w-full overflow-hidden bg-ink-100">
        <img
          src={pkg.imageSrc}
          alt={pkg.imageAlt}
          className="absolute inset-0 w-full h-full object-cover select-none"
          loading="lazy"
          decoding="async"
        />
      </div>

      <div className="flex flex-1 flex-col p-5">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="text-xl font-black tracking-tight text-ink-900">{pkg.name}</h3>
          <div className="text-right">
            <data
              value={pkg.priceMinor / 100}
              className="text-2xl font-black text-ink-900"
            >
              {price}
            </data>
            <div className="text-[10px] uppercase tracking-wider text-ink-400 font-semibold">
              Indicative · non-binding
            </div>
          </div>
        </div>

        <p className="mt-2 text-[13px] text-ink-700 leading-relaxed">{pkg.tagline}</p>

        <ul className="mt-4 space-y-2 text-[13px] text-ink-700">
          {pkg.inclusions.map((item) => (
            <li key={item} className="flex items-start gap-2">
              <span
                aria-hidden="true"
                className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0"
              />
              <span className="leading-relaxed">{item}</span>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-[11px] text-ink-400 leading-relaxed italic">{pkg.envelope}</p>

        <div className="mt-5 flex flex-col gap-2">
          {configureHref && (
            <Link
              href={configureHref}
              className="inline-flex items-center justify-center rounded-md border border-ink-900 bg-white text-ink-900 py-2 text-sm font-semibold hover:bg-ink-900 hover:text-white transition"
            >
              Configure this package
            </Link>
          )}
          <button
            type="button"
            disabled
            aria-disabled="true"
            title="Purchase is not available in this build"
            className="inline-flex items-center justify-center rounded-md bg-ink-100 text-ink-400 py-2 text-sm font-medium cursor-not-allowed"
          >
            {purchasable ? 'Buy' : 'Purchase not available yet'}
          </button>
        </div>
      </div>
    </article>
  );
}
