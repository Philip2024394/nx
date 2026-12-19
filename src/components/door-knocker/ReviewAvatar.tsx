/**
 * ReviewAvatar — square profile tile for a Door Knocker review card.
 *
 * Owner-authorised 2026-12-19: reviews need a visual identity on the
 * carousel, not just initials. HARD HONESTY RULE: we do NOT use
 * photos of real people as avatars for seed reviewers — a seed review
 * is explicitly illustrative, and pairing it with a real face would
 * imply a real reviewer who does not exist. Instead, we draw:
 *
 *   - For `authorKind === 'shop'`: a hand-drawn SVG brand mark per
 *     known shop (Watch Me / Hammerex Products / X Rated Belts) and a
 *     generic storefront glyph as fallback for any future shop name.
 *     These are brand marks, not personal photos, so the honesty
 *     concern does not apply.
 *
 *   - For `authorKind === 'person'` (default): a flat-illustration
 *     SVG portrait. Head + shoulders silhouette on a warm pastel
 *     background. Palette is seeded by a name-hash so each reviewer
 *     gets a stable, distinct look, but no one in the drawing is a
 *     real person.
 *
 * In both cases, the country flag sits as a chip in the lower-right
 * of the tile — the flag is the honest country signal; we don't lean
 * on facial features to communicate nationality.
 *
 * The avatar is a plain inline SVG with no external image fetches,
 * so the whole carousel stays self-contained and renders identically
 * on the server and after hydration.
 */
import { flagEmoji } from '@/lib/countries';

export interface ReviewAvatarProps {
  name: string;
  countryCode: string;
  kind: 'person' | 'shop';
  /** Pixel size of the square tile. Default 56px. */
  size?: number;
}

export default function ReviewAvatar({
  name,
  countryCode,
  kind,
  size = 56,
}: ReviewAvatarProps) {
  return (
    <div
      className="relative shrink-0 rounded-md overflow-hidden ring-1 ring-white/15 shadow-[0_6px_18px_-10px_rgba(0,0,0,0.65)]"
      style={{ width: size, height: size }}
      aria-hidden="true"
    >
      {kind === 'shop' ? (
        <ShopLogo name={name} size={size} />
      ) : (
        <PersonPortrait name={name} size={size} />
      )}
      <FlagChip code={countryCode} />
    </div>
  );
}

/* ── Person portrait ─────────────────────────────────────────── */

const SKIN_TONES = [
  '#F6D7B6',
  '#E8BE95',
  '#D6A072',
  '#B37F56',
  '#8C5A3A',
  '#5E3A22',
] as const;

const HAIR_TONES = [
  '#1B1410',
  '#3B2518',
  '#5B3A1E',
  '#8A6031',
  '#C58A3C',
  '#2C1A14',
] as const;

const BACKGROUND_TONES = [
  '#FFE5CC',
  '#FFD3B5',
  '#FFF0B3',
  '#D5EEDC',
  '#D1E6F5',
  '#EBD9F2',
  '#F6D4D4',
  '#D8E4CB',
] as const;

const SHIRT_TONES = [
  '#F28E2B',
  '#4E79A7',
  '#59A14F',
  '#E15759',
  '#B07AA1',
  '#76B7B2',
  '#EDC948',
  '#9C755F',
] as const;

/**
 * Small FNV-1a hash. Fast, deterministic across server and browser,
 * no dependencies. We only need a uniform spread across small palette
 * arrays — not cryptographic strength.
 */
function hash(s: string, salt: number): number {
  let h = 2166136261 ^ salt;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function pick<T>(arr: readonly T[], seed: number): T {
  // Non-empty palettes are compile-time constants, so arr[i] is always defined.
  return arr[seed % arr.length] as T;
}

function PersonPortrait({ name, size }: { name: string; size: number }) {
  const bg = pick(BACKGROUND_TONES, hash(name, 1));
  const skin = pick(SKIN_TONES, hash(name, 2));
  const hair = pick(HAIR_TONES, hash(name, 3));
  const shirt = pick(SHIRT_TONES, hash(name, 4));
  // Hair variation — four silhouette styles, picked by a 5th hash.
  const style = hash(name, 5) % 4;

  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
    >
      <rect width="100" height="100" fill={bg} />
      {/* Shoulders / torso */}
      <path
        d="M 6 100 Q 6 72 50 72 Q 94 72 94 100 Z"
        fill={shirt}
      />
      {/* Neck shadow strip for depth */}
      <rect x="44" y="64" width="12" height="10" fill={skin} opacity="0.95" />
      {/* Head */}
      <circle cx="50" cy="46" r="22" fill={skin} />
      {/* Hair silhouettes — four variants so the deck has visual range */}
      {style === 0 && (
        // Short, swept — classic crew
        <path
          d="M 28 44 Q 28 22 50 22 Q 72 22 72 44 Q 72 34 60 32 Q 50 30 40 32 Q 28 34 28 44 Z"
          fill={hair}
        />
      )}
      {style === 1 && (
        // Longer, framing both sides of the face
        <path
          d="M 26 54 Q 24 22 50 22 Q 76 22 74 54 Q 74 36 64 34 Q 50 30 36 34 Q 26 36 26 54 Z"
          fill={hair}
        />
      )}
      {style === 2 && (
        // Centre-parted
        <path
          d="M 28 42 Q 28 22 50 22 Q 72 22 72 42 Q 66 34 50 34 Q 34 34 28 42 Z"
          fill={hair}
        />
      )}
      {style === 3 && (
        // Fuller crown, round
        <path
          d="M 24 44 Q 24 20 50 20 Q 76 20 76 44 Q 72 32 50 32 Q 28 32 24 44 Z"
          fill={hair}
        />
      )}
      {/* Eyes — tiny ink dots (closed-ish, abstract so no one person
          is depicted). */}
      <circle cx="42" cy="48" r="1.8" fill="#1A1613" />
      <circle cx="58" cy="48" r="1.8" fill="#1A1613" />
      {/* Mouth — subtle smile curve. */}
      <path
        d="M 44 56 Q 50 59 56 56"
        stroke="#7a3d26"
        strokeWidth="1.5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

/* ── Shop logo marks ─────────────────────────────────────────── */

function ShopLogo({ name, size }: { name: string; size: number }) {
  // Match by normalised name so future casing/punctuation changes
  // don't silently fall back to the generic storefront.
  const key = name.trim().toLowerCase();
  if (key === 'watch me') return <WatchMeLogo size={size} />;
  if (key === 'hammerex products') return <HammerexLogo size={size} />;
  if (key === 'x rated belts') return <XRatedBeltsLogo size={size} />;
  return <GenericStorefrontLogo size={size} />;
}

function WatchMeLogo({ size }: { size: number }) {
  // Watch face on dark background. Brand-orange minute hand so the
  // mark sits well against the dark carousel card.
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Watch Me logo"
    >
      <rect width="100" height="100" fill="#0A0B10" />
      <circle cx="50" cy="50" r="30" fill="none" stroke="#FFFFFF" strokeWidth="3" />
      {/* 12 / 3 / 6 / 9 marker dots */}
      <circle cx="50" cy="24" r="1.8" fill="#FFFFFF" />
      <circle cx="76" cy="50" r="1.8" fill="#FFFFFF" />
      <circle cx="50" cy="76" r="1.8" fill="#FFFFFF" />
      <circle cx="24" cy="50" r="1.8" fill="#FFFFFF" />
      {/* Hour and minute hands */}
      <line x1="50" y1="50" x2="50" y2="30" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round" />
      <line x1="50" y1="50" x2="66" y2="50" stroke="#FF7200" strokeWidth="3" strokeLinecap="round" />
      <circle cx="50" cy="50" r="2.5" fill="#FF7200" />
    </svg>
  );
}

function HammerexLogo({ size }: { size: number }) {
  // Hammer silhouette. Industrial feel — steel head, wood handle.
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Hammerex Products logo"
    >
      <rect width="100" height="100" fill="#141822" />
      {/* Hammer head */}
      <rect x="28" y="22" width="36" height="18" rx="2" fill="#C9CDD5" />
      <rect x="60" y="20" width="12" height="22" fill="#8A8E98" />
      {/* Handle */}
      <rect x="44" y="40" width="8" height="42" fill="#A1683A" />
      <rect x="44" y="40" width="8" height="42" fill="url(#hammergrain)" opacity="0.45" />
      <defs>
        <linearGradient id="hammergrain" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#5a3a1f" stopOpacity="0" />
          <stop offset="0.5" stopColor="#5a3a1f" stopOpacity="0.6" />
          <stop offset="1" stopColor="#5a3a1f" stopOpacity="0" />
        </linearGradient>
      </defs>
      {/* Grip cap */}
      <rect x="42" y="80" width="12" height="4" rx="1" fill="#2A1A0F" />
    </svg>
  );
}

function XRatedBeltsLogo({ size }: { size: number }) {
  // Leather buckle frame with a gold X struck through it. The buckle
  // frame + warm leather palette keeps it unmistakably about belts
  // without reading as risqué.
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="X Rated Belts logo"
    >
      <defs>
        <linearGradient id="leather" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#2b1b12" />
          <stop offset="1" stopColor="#1a0f0a" />
        </linearGradient>
        <linearGradient id="brass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#E7B366" />
          <stop offset="1" stopColor="#8E6025" />
        </linearGradient>
      </defs>
      <rect width="100" height="100" fill="url(#leather)" />
      {/* Belt strap running behind the buckle */}
      <rect x="0" y="42" width="100" height="16" fill="#3a2516" />
      <rect x="0" y="42" width="100" height="2" fill="#5c3b22" />
      <rect x="0" y="56" width="100" height="2" fill="#5c3b22" />
      {/* Buckle frame */}
      <rect
        x="24"
        y="30"
        width="52"
        height="40"
        rx="4"
        fill="none"
        stroke="url(#brass)"
        strokeWidth="4"
      />
      {/* Prong */}
      <rect x="48" y="36" width="4" height="22" rx="1" fill="url(#brass)" />
      {/* X monogram over the frame */}
      <path
        d="M 34 38 L 66 62 M 66 38 L 34 62"
        stroke="#F2B560"
        strokeWidth="5"
        strokeLinecap="round"
        fill="none"
      />
    </svg>
  );
}

function GenericStorefrontLogo({ size }: { size: number }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Shop logo"
    >
      <rect width="100" height="100" fill="#141822" />
      <path d="M 18 40 L 24 24 L 76 24 L 82 40 Z" fill="#FF7200" />
      <rect x="22" y="40" width="56" height="42" fill="#C9CDD5" />
      <rect x="40" y="52" width="20" height="30" fill="#141822" />
    </svg>
  );
}

/* ── Country flag chip ───────────────────────────────────────── */

function FlagChip({ code }: { code: string }) {
  const flag = flagEmoji(code);
  return (
    <div
      className="absolute bottom-0.5 right-0.5 rounded-sm bg-ink-900/70 ring-1 ring-white/25 text-[11px] leading-none px-1 py-[1px]"
      aria-label={`country ${code}`}
    >
      {flag || code}
    </div>
  );
}
