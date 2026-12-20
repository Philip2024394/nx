/**
 * StatusStickers — NEX-authored SVG sticker set for the Status editor.
 *
 * Owner directive 2026-12-20: "Create a small NEX-authored sticker
 * collection using original SVG assets. Do not copy copyrighted sticker
 * collections." Every glyph here is an original geometric drawing made
 * from Tailwind brand tokens — no imported third-party clipart, no
 * Unicode emoji dependency (which would render inconsistently across
 * platforms and sometimes carry Apple / Google licensing concerns when
 * baked into a server-rendered image).
 *
 * Design notes:
 *   - All stickers use a 64×64 viewBox so the compose pass can scale
 *     uniformly to any target pixel size without blurring.
 *   - Strokes use currentColor only when the sticker is monochromatic;
 *     colour stickers hard-code their own palette so a parent `color`
 *     cannot accidentally recolour them.
 *   - Stickers are grouped by category for picker ergonomics; each entry
 *     carries a short `label` for aria.
 *
 * Usage:
 *   import { STATUS_STICKERS, StickerGlyph } from './StatusStickers';
 *   // picker:  {STATUS_STICKERS.map(s => <StickerGlyph key={s.id} id={s.id} />)}
 *   // overlay: looked up by id, rendered at (x,y,scale,rotationDeg)
 *
 * Storage contract:
 *   A sticker overlay stores `{ kind: 'sticker', src: 'nex-sticker:<id>' }`.
 *   The viewer resolves the id via `findSticker(id)` → glyph. Unknown ids
 *   render as a small square outline so stale ids fail safely.
 */

import type { ReactElement } from 'react';

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */
const BRAND = '#FF7200';
const BRAND_DEEP = '#C94900';
const PINK = '#FF4D7E';
const GOLD = '#F5C842';
const EMERALD = '#10B981';
const SKY = '#38BDF8';
const VIOLET = '#8B5CF6';
const INK = '#1F2430';
const WHITE = '#FFFFFF';

/* ------------------------------------------------------------------ */
/* Primitive helpers                                                   */
/* ------------------------------------------------------------------ */

function Burst({ fill }: { fill: string }) {
  // 12-point burst used for sparkles and celebration badges.
  return (
    <g fill={fill}>
      <path d="M32 6 L34 26 L54 28 L34 30 L32 50 L30 30 L10 28 L30 26 Z" />
      <circle cx="50" cy="14" r="1.8" />
      <circle cx="14" cy="50" r="1.8" />
      <circle cx="52" cy="44" r="1.4" />
      <circle cx="12" cy="20" r="1.4" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Sticker definitions                                                 */
/* ------------------------------------------------------------------ */

export type StatusStickerCategory = 'expression' | 'celebration' | 'shape';

export interface StatusSticker {
  id: string;             // stable token stored in overlay.src as `nex-sticker:<id>`
  label: string;          // accessible name
  category: StatusStickerCategory;
  svg: ReactElement;      // inline SVG rendered into 64x64 viewBox
}

export const STATUS_STICKERS: StatusSticker[] = [
  /* ---- Expression ---- */
  {
    id: 'smile',
    label: 'Smile',
    category: 'expression',
    svg: (
      <g>
        <circle cx="32" cy="32" r="26" fill={GOLD} />
        <circle cx="24" cy="28" r="3" fill={INK} />
        <circle cx="40" cy="28" r="3" fill={INK} />
        <path d="M22 38 Q32 48 42 38" stroke={INK} strokeWidth="3" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'love',
    label: 'Heart',
    category: 'expression',
    svg: (
      <g>
        <path
          d="M32 54 C 12 42, 6 28, 16 18 C 24 10, 32 18, 32 22 C 32 18, 40 10, 48 18 C 58 28, 52 42, 32 54 Z"
          fill={PINK}
        />
        <path
          d="M22 20 Q26 16 30 20"
          stroke={WHITE}
          strokeWidth="2.5"
          strokeLinecap="round"
          fill="none"
          opacity="0.7"
        />
      </g>
    ),
  },
  {
    id: 'fire',
    label: 'Fire',
    category: 'expression',
    svg: (
      <g>
        <path
          d="M32 4 C 24 16, 18 22, 20 34 C 14 36, 12 46, 20 54 C 26 60, 42 60, 48 52 C 54 44, 48 32, 42 34 C 44 20, 36 14, 32 4 Z"
          fill={BRAND}
        />
        <path
          d="M30 28 C 28 34, 24 38, 26 46 C 28 52, 36 52, 38 46 C 40 40, 34 36, 32 28 Z"
          fill={GOLD}
        />
      </g>
    ),
  },
  {
    id: 'thumbs',
    label: 'Thumbs up',
    category: 'expression',
    svg: (
      <g>
        <path
          d="M20 28 L28 28 L28 18 Q28 12 34 12 Q38 12 38 18 L38 28 L48 28 Q54 28 54 34 L54 48 Q54 54 48 54 L26 54 Q20 54 20 48 Z"
          fill={GOLD}
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <path d="M14 30 L14 54" stroke={INK} strokeWidth="3" strokeLinecap="round" />
      </g>
    ),
  },

  /* ---- Celebration ---- */
  {
    id: 'sparkle',
    label: 'Sparkle',
    category: 'celebration',
    svg: <Burst fill={GOLD} />,
  },
  {
    id: 'star',
    label: 'Star',
    category: 'celebration',
    svg: (
      <g>
        <path
          d="M32 6 L38 24 L58 24 L42 36 L48 54 L32 44 L16 54 L22 36 L6 24 L26 24 Z"
          fill={GOLD}
          stroke={BRAND_DEEP}
          strokeWidth="1.5"
          strokeLinejoin="round"
        />
      </g>
    ),
  },
  {
    id: 'party',
    label: 'Party popper',
    category: 'celebration',
    svg: (
      <g>
        <path
          d="M14 56 L34 14 L50 30 L18 56 Z"
          fill={BRAND}
          stroke={BRAND_DEEP}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="42" cy="18" r="2.5" fill={PINK} />
        <circle cx="52" cy="24" r="2" fill={EMERALD} />
        <circle cx="48" cy="12" r="1.8" fill={SKY} />
        <circle cx="38" cy="10" r="1.6" fill={VIOLET} />
        <circle cx="26" cy="46" r="1.8" fill={GOLD} />
        <circle cx="30" cy="38" r="1.6" fill={PINK} />
      </g>
    ),
  },
  {
    id: 'crown',
    label: 'Crown',
    category: 'celebration',
    svg: (
      <g>
        <path
          d="M8 44 L14 20 L24 36 L32 14 L40 36 L50 20 L56 44 Z"
          fill={GOLD}
          stroke={BRAND_DEEP}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <rect x="8" y="44" width="48" height="8" rx="2" fill={BRAND} />
        <circle cx="32" cy="48" r="2" fill={PINK} />
      </g>
    ),
  },

  /* ---- Shape / decorative ---- */
  {
    id: 'bolt',
    label: 'Lightning',
    category: 'shape',
    svg: (
      <g>
        <path
          d="M36 4 L14 36 L28 36 L24 60 L50 26 L36 26 Z"
          fill={GOLD}
          stroke={BRAND_DEEP}
          strokeWidth="2"
          strokeLinejoin="round"
        />
      </g>
    ),
  },
  {
    id: 'badge',
    label: 'Badge',
    category: 'shape',
    svg: (
      <g>
        <circle cx="32" cy="28" r="20" fill={BRAND} stroke={BRAND_DEEP} strokeWidth="2" />
        <circle cx="32" cy="28" r="14" fill={GOLD} />
        <path d="M24 52 L20 60 L32 56 L44 60 L40 52 Z" fill={BRAND} stroke={BRAND_DEEP} strokeWidth="2" strokeLinejoin="round" />
        <path
          d="M32 20 L34 26 L40 26 L35 30 L37 36 L32 32 L27 36 L29 30 L24 26 L30 26 Z"
          fill={WHITE}
        />
      </g>
    ),
  },
  {
    id: 'speech',
    label: 'Speech bubble',
    category: 'shape',
    svg: (
      <g>
        <path
          d="M6 14 Q6 6 14 6 L50 6 Q58 6 58 14 L58 38 Q58 46 50 46 L26 46 L16 56 L18 46 L14 46 Q6 46 6 38 Z"
          fill={WHITE}
          stroke={INK}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="22" cy="26" r="2" fill={INK} />
        <circle cx="32" cy="26" r="2" fill={INK} />
        <circle cx="42" cy="26" r="2" fill={INK} />
      </g>
    ),
  },
  {
    id: 'tag',
    label: 'Price tag',
    category: 'shape',
    svg: (
      <g>
        <path
          d="M6 32 L32 6 L58 6 L58 32 L32 58 Z"
          fill={BRAND}
          stroke={BRAND_DEEP}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="46" cy="18" r="4" fill={WHITE} />
      </g>
    ),
  },
];

/* ------------------------------------------------------------------ */
/* Lookup                                                              */
/* ------------------------------------------------------------------ */

/** Overlay.src prefix used for NEX-authored stickers. */
export const STICKER_SRC_PREFIX = 'nex-sticker:';

/** Resolve an overlay `src` to a sticker; returns null for unknown/foreign. */
export function findSticker(src: string | null | undefined): StatusSticker | null {
  if (!src || !src.startsWith(STICKER_SRC_PREFIX)) return null;
  const id = src.slice(STICKER_SRC_PREFIX.length);
  return STATUS_STICKERS.find((s) => s.id === id) ?? null;
}

/** Build an overlay-ready src string from a sticker id. */
export function stickerSrc(id: string): string {
  return `${STICKER_SRC_PREFIX}${id}`;
}

/* ------------------------------------------------------------------ */
/* Renderers                                                           */
/* ------------------------------------------------------------------ */

/**
 * Render a sticker glyph at an arbitrary size. The actual sticker art
 * always lives inside a 64x64 viewBox so scaling is uniform and crisp.
 */
export function StickerGlyph({ id, size = 48 }: { id: string; size?: number }) {
  const sticker = STATUS_STICKERS.find((s) => s.id === id);
  if (!sticker) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        role="img"
        aria-label="Unknown sticker"
      >
        <rect x="6" y="6" width="52" height="52" rx="6" fill="none" stroke="currentColor" strokeWidth="2" strokeDasharray="4 4" />
      </svg>
    );
  }
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      role="img"
      aria-label={sticker.label}
    >
      {sticker.svg}
    </svg>
  );
}
