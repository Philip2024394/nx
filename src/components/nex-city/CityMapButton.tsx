/**
 * CityMapButton — "VIEW CITY MAP" pill.
 *
 * Owner-sealed placement (2027-01-01):
 *   • Appears at the top of the storefront grid / district view and on
 *     the districts index.
 *   • Routes to the AERIAL map — NOT the real-geo Leaflet map.
 *     The aerial is a stylised bird's-eye of the virtual city; the
 *     real-geo map remains at /nex-city/map for users who want actual
 *     business addresses. The two surfaces are deliberately distinct.
 */
import Link from 'next/link';

export interface CityMapButtonProps {
  className?: string;
}

export default function CityMapButton({ className = '' }: CityMapButtonProps) {
  return (
    <Link
      href="/nex-city/aerial"
      className={[
        'inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white ring-1 ring-orange-400/30 backdrop-blur-sm transition hover:bg-black/70 hover:ring-orange-300/60',
        className,
      ].join(' ')}
      aria-label="View the NEX City aerial map"
    >
      <AerialMapIcon />
      <span>View City Map</span>
    </Link>
  );
}

function AerialMapIcon() {
  // Stylised "folded map" glyph — signals overview/aerial, not a
  // geographic pin (which would confuse the real-vs-virtual boundary).
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 text-orange-300"
      aria-hidden="true"
    >
      <path d="M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2V6z" />
      <path d="M9 4v16M15 6v16" />
    </svg>
  );
}
