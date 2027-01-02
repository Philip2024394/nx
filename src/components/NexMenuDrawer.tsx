'use client';

/**
 * NexMenuDrawer — the shared "More" slide-up menu + SignInNotice.
 *
 * Owner directive 2026-12-31 (iteration): the "beautifully NEX menu"
 * design. Painted with the same orange/black cinematic palette as the
 * home splash (literal brand gradient `#ff8a2a → #ff5a00`, orange ring
 * accents, dark panel with inset glow). A world-clock header shows the
 * viewer's local time and lets them peek at major cities via a native
 * dropdown.
 *
 * Replaces the per-component drawer duplicates that previously lived
 * inside GlobalFooter.tsx and MobileSplash.tsx — those now re-export
 * from here so every surface wears the same drawer.
 *
 * Honesty posture preserved: "Sign In" does NOT fake credential auth.
 * The parent passes `onSignIn` which opens `SignInNotice` — the real
 * identity path is Claim.
 *
 * Phone-frame fit: on desktop (sm+) the drawer card is width-capped to
 * roughly match the (chassis) phone panel (~360px), so when the user
 * is looking at a chassis page scaled to ~370px the drawer slides up
 * *inside* the bezel visually rather than overflowing the device.
 */

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

/* ────────────────────────────────────────────────────────────────── *
 * World-clock cities.                                                *
 *                                                                    *
 * Short list of major hubs covering the main business zones a NEX    *
 * user is most likely to care about. `tz` is an IANA timezone id —   *
 * `Intl.DateTimeFormat` resolves these natively in every evergreen   *
 * browser, no library needed.                                        *
 * ────────────────────────────────────────────────────────────────── */

type WorldCity = { id: string; label: string; tz: string };

const WORLD_CITIES: readonly WorldCity[] = [
  { id: 'local', label: 'Local time', tz: '' }, // tz: '' → viewer's device tz
  { id: 'jakarta', label: 'Jakarta', tz: 'Asia/Jakarta' },
  { id: 'singapore', label: 'Singapore', tz: 'Asia/Singapore' },
  { id: 'tokyo', label: 'Tokyo', tz: 'Asia/Tokyo' },
  { id: 'dubai', label: 'Dubai', tz: 'Asia/Dubai' },
  { id: 'london', label: 'London', tz: 'Europe/London' },
  { id: 'paris', label: 'Paris', tz: 'Europe/Paris' },
  { id: 'newyork', label: 'New York', tz: 'America/New_York' },
  { id: 'losangeles', label: 'Los Angeles', tz: 'America/Los_Angeles' },
  { id: 'sydney', label: 'Sydney', tz: 'Australia/Sydney' },
];

/* ────────────────────────────────────────────────────────────────── *
 * NexMenuDrawer                                                      *
 * ────────────────────────────────────────────────────────────────── */

export default function NexMenuDrawer({
  onClose,
  onSignIn,
}: {
  onClose: () => void;
  onSignIn: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="NEX menu"
      // Mobile: `fixed inset-0` = viewport = phone area (no bezel,
      // drawer tucks into device bottom). Desktop (sm+): switch to
      // `sm:absolute sm:inset-0` so the backdrop and drawer anchor
      // to the nearest positioned ancestor — PhoneFrame's
      // `sm:relative` innerRound panel in chassis, or the parent
      // PhoneMock/PhoneFrame in landing preview. Using `fixed` on
      // desktop would resolve to the `sm:scale-[0.88]` transform
      // wrapper whose height includes PhoneFrame's `my-10`
      // margin-box, so the drawer would hang ~40px below the phone
      // bottom. Matches the fix applied to GlobalFooter.
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm sm:absolute sm:inset-0"
      onClick={onClose}
    >
      <div
        className={
          // Width: full-bleed on mobile; ~360px on desktop so it tucks
          // inside the (chassis) phone panel (~370px visible after the
          // 0.88 scale on a 420px frame). Rounded only on top — the
          // drawer always sits flush with the viewport bottom.
          'relative w-full max-w-md sm:max-w-[360px] ' +
          'rounded-t-[1.75rem] overflow-hidden ' +
          'shadow-[0_-24px_60px_rgba(0,0,0,0.65),0_-6px_0_rgba(255,120,30,0.25)] ' +
          'ring-1 ring-inset ring-orange-400/35'
        }
        onClick={(e) => e.stopPropagation()}
        style={{
          // Layered background: dark base + subtle orange glow at the
          // top edge so the drawer feels like it's lit by the brand
          // gradient as it rises.
          backgroundImage:
            'radial-gradient(130% 70% at 50% -10%, rgba(255,140,40,0.25) 0%, rgba(255,90,0,0.08) 35%, transparent 65%), linear-gradient(180deg, rgba(14,14,20,0.96) 0%, rgba(8,8,12,0.98) 100%)',
        }}
      >
        {/* Drag handle */}
        <div className="pt-3">
          <div className="mx-auto h-1 w-10 rounded-full bg-white/30" />
        </div>

        {/* ─── World-clock header ──────────────────────────────── */}
        <WorldClockHeader />

        {/* ─── Section label ───────────────────────────────────── */}
        <div className="px-5 pt-4">
          <div
            className="text-[11px] font-bold uppercase tracking-[0.18em]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ffb45a 0%, #ff5a00 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            NEX menu
          </div>
          <p className="mt-1 text-[11px] text-white/55">
            Jump anywhere in the app
          </p>
        </div>

        {/* ─── Menu items ──────────────────────────────────────── */}
        <div className="grid grid-cols-2 gap-2 px-5 pt-3">
          <MenuPrimaryButton
            onClick={onSignIn}
            icon={<KeyIcon />}
            label="Sign In"
          />
          <MenuPrimaryLink
            href="/claim"
            onClose={onClose}
            icon={<SparkleIcon />}
            label="Claim NEX ID"
          />
          <MenuSecondaryLink
            href="/welcome"
            onClose={onClose}
            icon={<GuestIcon />}
            label="Continue as Guest"
          />
          <MenuSecondaryLink
            href="/packages"
            onClose={onClose}
            icon={<PackageIcon />}
            label="Packages"
          />
          <MenuSecondaryLink
            href="/nex-directory"
            onClose={onClose}
            icon={<CompassIcon />}
            label="Directory"
          />
          {/* NEX Socials — sealed 2027-01-02. Surfaces the four-intent
              social-discovery destination from the drawer so users can
              reach it without knowing the URL. */}
          <MenuSecondaryLink
            href="/socials"
            onClose={onClose}
            icon={<HeartsIcon />}
            label="Socials"
          />
          {/* My Profile — sealed 2027-01-02. Three-tab surface
              (Profile / Socials / Shop) each with its own avatar. */}
          <MenuSecondaryLink
            href="/profile"
            onClose={onClose}
            icon={<GuestIcon />}
            label="My Profile"
          />
          <MenuSecondaryLink
            href="/support"
            onClose={onClose}
            icon={<LifebuoyIcon />}
            label="Support"
          />
        </div>

        {/* ─── Close ───────────────────────────────────────────── */}
        <div className="px-5 pb-6 pt-4">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-white/8 px-3 py-2.5 text-[12px] font-semibold text-white/80 ring-1 ring-inset ring-white/10 hover:bg-white/14 hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * SignInNotice — moved here so GlobalFooter + MobileSplash can both  *
 * import from one place.                                             *
 * ────────────────────────────────────────────────────────────────── */

export function SignInNotice({ onClose }: { onClose: () => void }) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sign in is being finalised"
      className="fixed inset-0 z-50 grid place-items-center bg-black/60 px-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-2xl bg-ink-900/95 p-5 text-white shadow-2xl ring-1 ring-inset ring-orange-400/30"
        onClick={(e) => e.stopPropagation()}
      >
        <h2 className="text-base font-bold">Sign in is being finalised</h2>
        <p className="mt-2 text-[13px] leading-relaxed text-white/75">
          Credential sign-in isn&rsquo;t ready yet. To keep your
          conversations and contacts across devices, the real path today
          is to <span className="font-semibold text-white">Claim your NEX ID</span>.
          You can also continue as a guest to look around.
        </p>
        <div className="mt-4 flex flex-col gap-2">
          <Link
            href="/claim"
            className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-3 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            Claim your NEX ID
          </Link>
          <Link
            href="/welcome"
            className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/5 px-5 py-2.5 text-[13px] font-semibold text-white hover:bg-white/10"
          >
            Continue as Guest
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-[12px] font-semibold text-white/75 hover:text-white"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * WorldClockHeader                                                   *
 *                                                                    *
 * Live local time on the left; dropdown of major cities on the       *
 * right. Updates every second. Uses `Intl.DateTimeFormat` with       *
 * explicit timeZone — zero dependencies.                             *
 * ────────────────────────────────────────────────────────────────── */

function WorldClockHeader() {
  const [selectedId, setSelectedId] = useState<string>('local');
  const [now, setNow] = useState<Date>(() => new Date());

  // Resolve viewer's detected timezone once for the "Local" label
  // suffix. Fallback to "local" when the browser doesn't expose it.
  const localTzLabel = useMemo(() => {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'local';
    } catch {
      return 'local';
    }
  }, []);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  // WORLD_CITIES[0] is the "Local time" entry — guaranteed present by
  // construction. The `!` keeps the type non-optional under
  // `noUncheckedIndexedAccess` without pulling in a runtime guard for
  // a static literal.
  const city: WorldCity =
    WORLD_CITIES.find((c) => c.id === selectedId) ?? WORLD_CITIES[0]!;

  const timeFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
        timeZone: city.tz || undefined,
      }),
    [city.tz]
  );
  const dateFmt = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        weekday: 'short',
        day: '2-digit',
        month: 'short',
        timeZone: city.tz || undefined,
      }),
    [city.tz]
  );

  const timeStr = timeFmt.format(now);
  const dateStr = dateFmt.format(now);
  const tzLabel = city.id === 'local' ? localTzLabel : city.tz;

  return (
    <div className="mx-5 mt-3 flex items-center justify-between rounded-2xl bg-black/45 px-4 py-3 ring-1 ring-inset ring-orange-400/25">
      {/* Clock display */}
      <div className="flex min-w-0 flex-col">
        <div
          className="font-black tabular-nums leading-none"
          style={{
            fontSize: '28px',
            letterSpacing: '-0.02em',
            backgroundImage:
              'linear-gradient(90deg, #ffb45a 0%, #ff5a00 100%)',
            WebkitBackgroundClip: 'text',
            backgroundClip: 'text',
            color: 'transparent',
          }}
        >
          {timeStr}
        </div>
        <div className="mt-1 flex items-center gap-1.5 text-[10px] font-medium leading-none text-white/65">
          <ClockIcon />
          <span className="truncate">{dateStr}</span>
          <span className="text-white/35">·</span>
          <span className="truncate text-white/55">{tzLabel}</span>
        </div>
      </div>

      {/* City dropdown */}
      <label className="relative flex shrink-0 items-center">
        <span className="sr-only">Select city</span>
        <GlobeIcon />
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="ml-1.5 rounded-full border-0 bg-white/10 py-1.5 pl-2 pr-7 text-[11px] font-semibold text-white ring-1 ring-inset ring-white/15 outline-none focus:ring-orange-300/60"
          style={{ appearance: 'none' }}
        >
          {WORLD_CITIES.map((c) => (
            <option
              key={c.id}
              value={c.id}
              className="bg-ink-900 text-white"
            >
              {c.label}
            </option>
          ))}
        </select>
        <span
          aria-hidden="true"
          className="pointer-events-none absolute right-2 text-white/60"
        >
          <ChevronDownIcon />
        </span>
      </label>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Menu item primitives                                               *
 * ────────────────────────────────────────────────────────────────── */

function MenuPrimaryButton({
  onClick,
  icon,
  label,
}: {
  onClick: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex items-center gap-2.5 rounded-xl px-3 py-3 text-left text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.28)] ring-1 ring-inset ring-orange-300/50 transition hover:shadow-[0_8px_22px_rgba(255,120,30,0.45)]"
      style={{
        backgroundImage:
          'linear-gradient(135deg, rgba(255,154,60,0.95) 0%, rgba(255,90,0,0.95) 100%)',
      }}
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black/30 text-white ring-1 ring-inset ring-white/25">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </button>
  );
}

function MenuPrimaryLink({
  href,
  onClose,
  icon,
  label,
}: {
  href: string;
  onClose: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      onClick={onClose}
      className="group relative flex items-center gap-2.5 rounded-xl px-3 py-3 text-left text-[13px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.28)] ring-1 ring-inset ring-orange-300/50 transition hover:shadow-[0_8px_22px_rgba(255,120,30,0.45)]"
      style={{
        backgroundImage:
          'linear-gradient(135deg, rgba(255,154,60,0.95) 0%, rgba(255,90,0,0.95) 100%)',
      }}
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black/30 text-white ring-1 ring-inset ring-white/25">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

function MenuSecondaryLink({
  href,
  onClose,
  icon,
  label,
}: {
  href: string;
  onClose: () => void;
  icon: ReactNode;
  label: string;
}) {
  return (
    <Link
      href={href}
      onClick={onClose}
      className="group flex items-center gap-2.5 rounded-xl bg-black/50 px-3 py-3 text-left text-[13px] font-semibold text-white ring-1 ring-inset ring-orange-400/30 transition hover:bg-black/70 hover:ring-orange-400/55"
    >
      <span className="grid h-7 w-7 shrink-0 place-items-center rounded-lg bg-black/55 text-orange-200 ring-1 ring-inset ring-orange-400/30">
        {icon}
      </span>
      <span className="truncate">{label}</span>
    </Link>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Icons                                                              *
 * ────────────────────────────────────────────────────────────────── */

const svgProps = {
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  className: 'h-4 w-4',
};

function KeyIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="7.5" cy="15.5" r="4.5" />
      <path d="M11 12l9-9" />
      <path d="M16 7l3 3" />
    </svg>
  );
}

function SparkleIcon() {
  return (
    <svg {...svgProps}>
      <path d="M12 3v3" />
      <path d="M12 18v3" />
      <path d="M3 12h3" />
      <path d="M18 12h3" />
      <path d="M12 7l2.5 2.5L17 12l-2.5 2.5L12 17l-2.5-2.5L7 12l2.5-2.5z" />
    </svg>
  );
}

function GuestIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
    </svg>
  );
}

function PackageIcon() {
  return (
    <svg {...svgProps}>
      <path d="M21 8l-9 4-9-4 9-4 9 4z" />
      <path d="M3 8v8l9 4 9-4V8" />
      <path d="M12 12v8" />
    </svg>
  );
}

function HeartsIcon() {
  return (
    <svg {...svgProps}>
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function CompassIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
    </svg>
  );
}

function LifebuoyIcon() {
  return (
    <svg {...svgProps}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3.5" />
      <path d="M4.9 4.9l4.6 4.6" />
      <path d="M14.5 14.5l4.6 4.6" />
      <path d="M19.1 4.9l-4.6 4.6" />
      <path d="M9.5 14.5l-4.6 4.6" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3.5 w-3.5 text-orange-300/80"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3a14 14 0 0 1 0 18" />
      <path d="M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

function ChevronDownIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}
