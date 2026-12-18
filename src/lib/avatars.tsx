/**
 * Preset avatars — a small library of hand-crafted inline-SVG portraits
 * users can pick from when they don't want to upload their own photo.
 *
 * Why inline SVG, not image files:
 *   - Zero network request; renders instantly on first paint.
 *   - Zero cost — no third-party service, no attribution burden.
 *   - Crisp at every size; avatars are rendered small on cards and
 *     larger in the account hero.
 *
 * Storage contract:
 *   A user's `profileImage` field is one of:
 *     - `preset:<id>` → render the matching SVG from PRESET_AVATARS
 *     - `data:image/...` → user-uploaded image, render as <img>
 *     - `https://...`   → external URL, render as <img>
 *     - `null`          → no avatar; fall back to initials tile
 *
 * The preset ids are stable (`avatar-01` … `avatar-12`) so a later
 * redesign of the artwork doesn't invalidate existing selections.
 *
 * Style notes: twelve geometric flat-style portraits — six skew
 * masculine, six feminine, all on pastel backgrounds. Not meant to
 * depict any real person; designed to be inclusive and friendly rather
 * than photoreal.
 */
import type { ReactElement } from 'react';

export interface PresetAvatar {
  id: string;            // stable token, e.g. 'avatar-01' or 'nex-01'
  label: string;         // accessible name
  bg: string;            // background colour (hex) — visible around transparent SVGs, behind the tile for photos
  /** Inline SVG portrait (viewBox="0 0 64 64"). Mutually exclusive with `src`. */
  svg?: ReactElement;
  /** Static-asset URL for a photo-based preset (e.g. '/avatar-presets/av1.png'). Mutually exclusive with `svg`. */
  src?: string;
}

/**
 * Preset ids assigned to new free accounts that haven't picked an
 * avatar yet. `pickRandomPhotoPresetId()` draws from this list. Keep
 * these in sync with the entries below that carry a `src`.
 */
export const PHOTO_PRESET_IDS = [
  'nex-01', 'nex-02', 'nex-03', 'nex-04', 'nex-05', 'nex-06',
] as const;

/** Deterministic-feeling random pick for new guest assignment. */
export function pickRandomPhotoPresetId(): string {
  const i = Math.floor(Math.random() * PHOTO_PRESET_IDS.length);
  return PHOTO_PRESET_IDS[i]!;
}

/* ------------------------------------------------------------------ */
/* Palette                                                             */
/* ------------------------------------------------------------------ */
const SKIN = {
  light: '#F5D4B3',
  tan: '#E0B080',
  olive: '#C89670',
  brown: '#8C5E3C',
  deep: '#5A3620',
};
const HAIR = {
  black: '#1F2430',
  brown: '#4A2E1F',
  auburn: '#8B3A1F',
  blond: '#E6B860',
  pink: '#FF7AA8',
  teal: '#2EB0A6',
  silver: '#C7CAD3',
  purple: '#8A4FFF',
};

/* ------------------------------------------------------------------ */
/* Primitive shapes                                                    */
/* ------------------------------------------------------------------ */
function Face({ skin }: { skin: string }) {
  return <circle cx="32" cy="34" r="16" fill={skin} />;
}
function Eyes({ y = 34, dx = 6, color = '#1F2430' }: { y?: number; dx?: number; color?: string }) {
  return (
    <>
      <circle cx={32 - dx} cy={y} r="1.6" fill={color} />
      <circle cx={32 + dx} cy={y} r="1.6" fill={color} />
    </>
  );
}
function SmileMouth({ y = 42 }: { y?: number }) {
  return <path d={`M28 ${y} Q32 ${y + 3} 36 ${y}`} stroke="#1F2430" strokeWidth="1.4" fill="none" strokeLinecap="round" />;
}
function Glasses() {
  return (
    <g stroke="#1F2430" strokeWidth="1.3" fill="none">
      <circle cx="26" cy="34" r="3.5" />
      <circle cx="38" cy="34" r="3.5" />
      <path d="M29.5 34 L34.5 34" />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* 12 presets                                                          */
/* ------------------------------------------------------------------ */
export const PRESET_AVATARS: PresetAvatar[] = [
  // ---- Photo presets (shipped as PNGs in /public/avatar-presets) ----
  // These are the default-avatar pool for brand-new free accounts.
  // They render as cropped square images via UserAvatar's `src` branch.
  { id: 'nex-01', label: 'Urban portrait 1', bg: '#1F2430', src: '/avatar-presets/av1.png' },
  { id: 'nex-02', label: 'Urban portrait 2', bg: '#1F2430', src: '/avatar-presets/av2.png' },
  { id: 'nex-03', label: 'Urban portrait 3', bg: '#1F2430', src: '/avatar-presets/av3.png' },
  { id: 'nex-04', label: 'Urban portrait 4', bg: '#1F2430', src: '/avatar-presets/av4.png' },
  { id: 'nex-05', label: 'Urban portrait 5', bg: '#1F2430', src: '/avatar-presets/av5.png' },
  { id: 'nex-06', label: 'Urban portrait 6', bg: '#1F2430', src: '/avatar-presets/av6.png' },

  // ---- SVG presets (original flat portraits, kept as alternates) ----
  // 01 — Short dark hair + warm smile
  {
    id: 'avatar-01',
    label: 'Short dark',
    bg: '#FFE3C8',
    svg: (
      <g>
        <Face skin={SKIN.light} />
        <path d="M18 28 Q32 14 46 28 Q44 22 32 20 Q20 22 18 28 Z" fill={HAIR.black} />
        <Eyes />
        <SmileMouth />
      </g>
    ),
  },
  // 02 — Beanie
  {
    id: 'avatar-02',
    label: 'Beanie',
    bg: '#C9EAD6',
    svg: (
      <g>
        <Face skin={SKIN.tan} />
        <path d="M16 26 Q16 16 32 16 Q48 16 48 26 L48 30 L16 30 Z" fill="#FF7200" />
        <path d="M16 28 L48 28" stroke="#C94900" strokeWidth="1.2" />
        <Eyes />
        <SmileMouth />
      </g>
    ),
  },
  // 03 — Glasses + stubble
  {
    id: 'avatar-03',
    label: 'Glasses',
    bg: '#D8E1FF',
    svg: (
      <g>
        <Face skin={SKIN.olive} />
        <path d="M18 26 Q32 16 46 26 L46 28 Q32 22 18 28 Z" fill={HAIR.brown} />
        <Glasses />
        <SmileMouth />
        <path d="M27 44 Q32 46 37 44" stroke="#1F2430" strokeWidth="0.9" opacity="0.4" fill="none" />
      </g>
    ),
  },
  // 04 — Long curly dark
  {
    id: 'avatar-04',
    label: 'Curly dark',
    bg: '#F6DAFF',
    svg: (
      <g>
        <path d="M14 36 Q12 18 32 14 Q52 18 50 36 Q50 48 46 50 Q40 46 32 48 Q24 46 18 50 Q14 48 14 36 Z" fill={HAIR.black} />
        <Face skin={SKIN.brown} />
        <Eyes />
        <SmileMouth />
        <circle cx="21" cy="36" r="2" fill={HAIR.black} opacity="0.7" />
        <circle cx="43" cy="36" r="2" fill={HAIR.black} opacity="0.7" />
      </g>
    ),
  },
  // 05 — Pink bob
  {
    id: 'avatar-05',
    label: 'Pink bob',
    bg: '#FFE3C8',
    svg: (
      <g>
        <path d="M14 38 Q12 18 32 16 Q52 18 50 38 L50 44 Q42 42 32 42 Q22 42 14 44 Z" fill={HAIR.pink} />
        <Face skin={SKIN.light} />
        <Eyes />
        <SmileMouth />
      </g>
    ),
  },
  // 06 — Headphones
  {
    id: 'avatar-06',
    label: 'Headphones',
    bg: '#C8F0FF',
    svg: (
      <g>
        <Face skin={SKIN.deep} />
        <path d="M18 24 Q32 14 46 24" stroke={HAIR.black} strokeWidth="4" fill="none" strokeLinecap="round" />
        <rect x="14" y="28" width="6" height="10" rx="3" fill="#FF7200" />
        <rect x="44" y="28" width="6" height="10" rx="3" fill="#FF7200" />
        <Eyes />
        <SmileMouth />
      </g>
    ),
  },
  // 07 — Ponytail auburn
  {
    id: 'avatar-07',
    label: 'Ponytail',
    bg: '#FFE3C8',
    svg: (
      <g>
        <path d="M46 22 Q52 32 50 44 Q48 42 48 38" fill={HAIR.auburn} />
        <Face skin={SKIN.tan} />
        <path d="M18 28 Q24 16 34 16 Q46 16 48 28 Q42 22 32 22 Q22 22 18 30 Z" fill={HAIR.auburn} />
        <Eyes />
        <SmileMouth />
        <path d="M20 40 Q23 42 23 46" stroke={HAIR.auburn} strokeWidth="1" fill="none" opacity="0.6" />
      </g>
    ),
  },
  // 08 — Buzzcut + earring
  {
    id: 'avatar-08',
    label: 'Buzzcut',
    bg: '#D8E1FF',
    svg: (
      <g>
        <Face skin={SKIN.olive} />
        <path d="M18 28 Q22 20 32 20 Q42 20 46 28 Q32 24 18 28 Z" fill={HAIR.black} opacity="0.85" />
        <Eyes />
        <SmileMouth />
        <circle cx="48" cy="40" r="1.4" fill="#F5C842" />
      </g>
    ),
  },
  // 09 — Hijab
  {
    id: 'avatar-09',
    label: 'Hijab',
    bg: '#FFF3C8',
    svg: (
      <g>
        <path d="M12 44 Q12 16 32 14 Q52 16 52 44 L52 52 L12 52 Z" fill="#2EB0A6" />
        <path d="M22 28 Q22 24 26 24 L38 24 Q42 24 42 28 L42 40 Q32 44 22 40 Z" fill={SKIN.tan} />
        <Eyes y={32} dx={5} />
        <SmileMouth y={38} />
      </g>
    ),
  },
  // 10 — Silver curls
  {
    id: 'avatar-10',
    label: 'Silver curls',
    bg: '#E8E4FF',
    svg: (
      <g>
        <Face skin={SKIN.light} />
        <circle cx="20" cy="24" r="4" fill={HAIR.silver} />
        <circle cx="26" cy="20" r="4" fill={HAIR.silver} />
        <circle cx="32" cy="18" r="4" fill={HAIR.silver} />
        <circle cx="38" cy="20" r="4" fill={HAIR.silver} />
        <circle cx="44" cy="24" r="4" fill={HAIR.silver} />
        <circle cx="46" cy="30" r="3" fill={HAIR.silver} />
        <circle cx="18" cy="30" r="3" fill={HAIR.silver} />
        <Eyes />
        <SmileMouth />
      </g>
    ),
  },
  // 11 — Teal mohawk
  {
    id: 'avatar-11',
    label: 'Teal mohawk',
    bg: '#FFDADA',
    svg: (
      <g>
        <Face skin={SKIN.tan} />
        <path d="M28 20 L32 10 L36 20 Z" fill={HAIR.teal} />
        <path d="M22 24 Q24 20 28 20 L36 20 Q40 20 42 24 Q32 22 22 24 Z" fill={HAIR.teal} />
        <Eyes />
        <SmileMouth />
      </g>
    ),
  },
  // 12 — Braided purple
  {
    id: 'avatar-12',
    label: 'Braided purple',
    bg: '#D1F7E6',
    svg: (
      <g>
        <path d="M14 36 Q12 16 32 14 Q52 16 50 36 L50 50 L14 50 Z" fill={HAIR.purple} />
        <Face skin={SKIN.brown} />
        <Eyes />
        <SmileMouth />
        <path d="M18 34 Q16 42 18 50" stroke={HAIR.black} strokeWidth="1.2" fill="none" opacity="0.5" />
        <path d="M46 34 Q48 42 46 50" stroke={HAIR.black} strokeWidth="1.2" fill="none" opacity="0.5" />
      </g>
    ),
  },
];

/** Lookup — returns null for unknown ids so an old/unknown preset falls
 *  back to the initials tile rather than rendering a broken image. */
export function findPreset(id: string): PresetAvatar | null {
  return PRESET_AVATARS.find((a) => a.id === id) ?? null;
}

/** Does the stored string reference a preset? */
export function isPresetRef(ref: string | null | undefined): ref is string {
  return typeof ref === 'string' && ref.startsWith('preset:');
}

/** Strip the `preset:` prefix. */
export function presetIdOf(ref: string): string {
  return ref.replace(/^preset:/, '');
}

/**
 * Render any avatar form (preset, data URL, http URL, or null) into a
 * round tile. Falls back to a brand-coloured initial for null / unknown
 * preset refs.
 */
export function UserAvatar({
  profileImage,
  displayName,
  size = 64,
  className = '',
}: {
  profileImage?: string | null;
  displayName?: string;
  size?: number;
  className?: string;
}) {
  const style = { width: size, height: size } as const;

  if (isPresetRef(profileImage)) {
    const preset = findPreset(presetIdOf(profileImage));
    if (preset) {
      // Photo preset — render the static asset cropped to the tile.
      if (preset.src) {
        return (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={preset.src}
            alt={preset.label}
            className={`rounded-full object-cover ${className}`}
            style={{ ...style, background: preset.bg }}
          />
        );
      }
      // SVG preset — render the inline portrait.
      if (preset.svg) {
        return (
          <div
            className={`rounded-full overflow-hidden grid place-items-center ${className}`}
            style={{ ...style, background: preset.bg }}
            aria-label={preset.label}
          >
            <svg viewBox="0 0 64 64" width={size} height={size} role="img">
              {preset.svg}
            </svg>
          </div>
        );
      }
    }
  }

  if (profileImage && !isPresetRef(profileImage)) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={profileImage}
        alt=""
        className={`rounded-full object-cover ${className}`}
        style={style}
      />
    );
  }

  const initial = (displayName || 'NEX').charAt(0).toUpperCase();
  return (
    <div
      className={`rounded-full bg-brand-500 text-white grid place-items-center font-black shadow-[0_4px_12px_rgba(255,114,0,0.35)] ${className}`}
      style={{ ...style, fontSize: size * 0.4 }}
    >
      {initial}
    </div>
  );
}
