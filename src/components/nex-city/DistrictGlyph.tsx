/**
 * DistrictGlyph — shared icon for the seven sealed NEX City districts.
 *
 * Used by the districts index, the aerial map tile, and anywhere else
 * a district needs a recognisable mark. Purely presentational — no
 * business logic, no data fetches.
 */
import type { DistrictIconHint } from '@/lib/nex-city/districts';

export interface DistrictGlyphProps {
  hint: DistrictIconHint;
  /** Extra Tailwind classes for the <svg>. Sizing is controlled here —
   *  default is h-6 w-6; pass `h-8 w-8` for the aerial map, etc. */
  className?: string;
}

export default function DistrictGlyph({
  hint,
  className = 'h-6 w-6',
}: DistrictGlyphProps) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 2,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
  };
  switch (hint) {
    case 'hammer':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M15 12l-8 8-3-3 8-8" />
          <path d="M10 5l6-3 5 5-3 6-8-8z" />
        </svg>
      );
    case 'shirt':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M16 3l5 4-3 3-2-1v12H8V9L6 10 3 7l5-4 3 2h2l3-2z" />
        </svg>
      );
    case 'coffee':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M3 10h13v5a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4v-5z" />
          <path d="M16 10h3a2 2 0 0 1 0 4h-3" />
          <path d="M7 3c.5 1.5 0 2.5-.5 3.5M11 3c.5 1.5 0 2.5-.5 3.5" />
        </svg>
      );
    case 'scissors':
      return (
        <svg {...common} aria-hidden="true">
          <circle cx="6" cy="6" r="3" />
          <circle cx="6" cy="18" r="3" />
          <path d="M8.5 8.5L20 20M20 4L8.5 15.5" />
        </svg>
      );
    case 'sofa':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M3 12v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4" />
          <path d="M3 12a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2" />
          <path d="M6 10V7a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v3" />
        </svg>
      );
    case 'car':
      return (
        <svg {...common} aria-hidden="true">
          <path d="M3 14l2-5a2 2 0 0 1 2-1.5h10a2 2 0 0 1 2 1.5l2 5" />
          <path d="M3 14v4h18v-4" />
          <circle cx="7" cy="17" r="1.5" />
          <circle cx="17" cy="17" r="1.5" />
        </svg>
      );
    case 'cpu':
      return (
        <svg {...common} aria-hidden="true">
          <rect x="6" y="6" width="12" height="12" rx="1" />
          <rect x="9" y="9" width="6" height="6" />
          <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
        </svg>
      );
  }
}
