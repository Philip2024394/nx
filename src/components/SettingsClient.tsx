'use client';

/**
 * SettingsClient — redesigned Settings hub matching the "NEX Neon City
 * Settings" owner reference (2026-12-31).
 *
 * Layout, top to bottom:
 *   • Brand header         — orange N tile + NEX wordmark + tagline
 *                            on the left, round gear button on the
 *                            right (opens the help/support link, since
 *                            there is no dedicated settings-search yet
 *                            and we don't ship dead chrome).
 *   • Title block          — centred "Settings" + subtitle.
 *   • Profile card         — dark glossy card with avatar (plus an
 *                            online dot + camera edit badge), display
 *                            name, NEX ID, Online pill, chevron to
 *                            /me/account where the real profile editor
 *                            lives.
 *   • 8 setting rows       — Account, Notifications (with inline
 *                            toggle), Chat, Media, Appearance, Privacy,
 *                            Security, Help. Every row that has a real
 *                            destination page routes there; the two
 *                            rows without a dedicated page yet
 *                            (Appearance, Privacy) open an in-page
 *                            notice so we don't ship dead links.
 *   • Log Out button       — full-width brand gradient. Because NEX
 *                            has no `/api/signout` endpoint (session is
 *                            device-bound), the confirm sheet calls the
 *                            honest existing primitive: `/api/account`
 *                            (DELETE) for claimed users, `/api/account/
 *                            reset` (POST) for guests — same primitives
 *                            AccountClient already uses.
 *   • Bottom tab bar       — Chat / Notifications / Profile / More,
 *                            with "More" active on this surface.
 *
 * All chrome is painted here — the component covers the chassis
 * PhoneFrame's default white inner panel with its own cinematic
 * waterfront wallpaper + dark scrim, so Settings reads as part of the
 * same brand family as the new home splash.
 */

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import type { NexUser } from '@/lib/types';

interface Props {
  user: NexUser;
}

const NOTIFICATIONS_STORAGE_KEY = 'nex.settings.notifications.enabled';

export default function SettingsClient({ user }: Props) {
  const isClaimed = user.state === 'claimed';
  const [notifOn, setNotifOn] = useState<boolean>(true);
  const [notice, setNotice] = useState<null | 'appearance' | 'privacy'>(null);
  const [logoutOpen, setLogoutOpen] = useState(false);

  // Notifications preference is device-local for now — the server has
  // no per-user push setting yet, and defaulting to `true` matches the
  // in-browser toast / Service-Worker behaviour that already fires for
  // chat messages on this device.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
      if (raw === '0') setNotifOn(false);
      else setNotifOn(true);
    } catch {
      // localStorage can throw in private-mode / old Safari; the default
      // (on) stays correct.
    }
  }, []);

  function toggleNotifications() {
    setNotifOn((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, next ? '1' : '0');
      } catch {
        // Ignore — the in-memory state still updates so the UI reflects
        // the user's intent for this session.
      }
      return next;
    });
  }

  const displayName = user.displayName || (isClaimed ? 'NEX member' : 'NEX Guest');
  const nexId = user.nexId;

  return (
    <div
      className="relative min-h-full w-full text-white"
      style={{
        // Stormy wallpaper + dark scrim painted as ONE stacked
        // background-image on the root element itself so the image
        // follows the FULL content height (to the footer edge) rather
        // than only the parent's computed viewport height. Shared
        // with /settings/chat and /nex-directory per owner directive
        // 2026-12-31 — the construction-silhouette skyline reads as
        // "under construction / in progress" and fits the settings-
        // and-config tone.
        backgroundImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.45), rgba(0,0,0,0.45) 50%, rgba(0,0,0,0.75)), url('/nex-wallpaper-stormy.png')",
        backgroundSize: 'cover, cover',
        backgroundPosition: 'center, center',
        backgroundRepeat: 'no-repeat, no-repeat',
      }}
    >
      <div className="relative mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5">
        {/* ─── Brand header ──────────────────────────────────────── */}
        <header className="flex items-center gap-3">
          <span
            aria-hidden="true"
            className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl text-[20px] font-black text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
            }}
          >
            N
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="text-[18px] font-black tracking-wide text-white">
              NEX
            </div>
            <div className="text-[11px] text-white/70">
              Chat. Connect. Share.
            </div>
          </div>
          <Link
            href="/support"
            aria-label="Open help"
            className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <GearIcon />
          </Link>
        </header>

        {/* ─── Title block ───────────────────────────────────────── */}
        <div className="text-center">
          <h1 className="m-0 text-[22px] font-extrabold tracking-tight text-white">
            Settings
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            Manage your account and more
          </p>
        </div>

        {/* ─── Profile card ──────────────────────────────────────── */}
        <Link
          href="/me/account"
          aria-label="Edit your profile"
          className="group relative flex items-center gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
        >
          <span className="relative shrink-0">
            <span className="block h-14 w-14 overflow-hidden rounded-full bg-black/60 ring-2 ring-orange-400/70 ring-offset-2 ring-offset-black/40">
              {user.profileImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={user.profileImage}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="grid h-full w-full place-items-center text-[18px] font-bold text-white/85">
                  {initialsFor(displayName)}
                </span>
              )}
            </span>
            <span
              aria-hidden="true"
              className="absolute right-0 top-0 block h-3.5 w-3.5 rounded-full bg-emerald-400 ring-2 ring-black/80"
            />
            <span
              aria-hidden="true"
              className="absolute -bottom-1 left-1/2 grid h-5 w-5 -translate-x-1/2 place-items-center rounded-full text-white shadow-[0_3px_10px_rgba(255,120,30,0.5)] ring-1 ring-black/60"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
              }}
            >
              <CameraIcon />
            </span>
          </span>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate text-[15px] font-bold text-white">
              {displayName}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-white/60">
              {nexId}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-[1px] text-[9.5px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/40">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-400"
              />
              Online
            </div>
          </div>
          <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
            <ChevronRight />
          </span>
        </Link>

        {/* ─── Rows ──────────────────────────────────────────────── */}
        <div className="flex flex-col gap-2">
          <Row
            href="/me/account"
            icon={<UserRowIcon />}
            title="Account"
            subtitle="Manage your account details"
          />
          <Row
            icon={<BellRowIcon />}
            title="Notifications"
            subtitle="Control your notifications"
            right={
              <Toggle
                on={notifOn}
                onChange={toggleNotifications}
                label="Notifications"
              />
            }
          />
          <Row
            href="/settings/chat"
            icon={<ChatRowIcon />}
            title="Chat"
            subtitle="Chat settings and preferences"
          />
          <Row
            href="/me/vault"
            icon={<MediaRowIcon />}
            title="NEX Vault"
            subtitle="Private PIN-protected media"
          />
          <Row
            onClick={() => setNotice('appearance')}
            icon={<AppearanceRowIcon />}
            title="Appearance"
            subtitle="Choose your theme and style"
            right={<AppearanceSwatch />}
          />
          <Row
            onClick={() => setNotice('privacy')}
            icon={<PrivacyRowIcon />}
            title="Privacy"
            subtitle="Your privacy and data control"
          />
          <Row
            href="/me/security"
            icon={<SecurityRowIcon />}
            title="Security"
            subtitle="Password, passkey and more"
          />
          <Row
            href="/support"
            icon={<HelpRowIcon />}
            title="Help"
            subtitle="Get help and support"
          />
        </div>

        {/* ─── Log Out ───────────────────────────────────────────── */}
        <button
          type="button"
          onClick={() => setLogoutOpen(true)}
          className="mt-1 flex w-full items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white shadow-[0_12px_30px_rgba(255,120,30,0.4)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.99]"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        >
          <span className="flex items-center gap-2">
            <LogoutIcon />
            <span className="text-[14px] font-bold">Log Out</span>
          </span>
          <ChevronRight />
        </button>
      </div>

      {/* ─── Bottom tab bar ──────────────────────────────────────── *
          The shared GlobalFooter is now owned by the (chassis) layout
          (sealed 2027-01-01) and rendered exactly once across every
          signed-in page per `footerVisibility`. */}

      {notice === 'appearance' && (
        <Notice
          title="Appearance is coming soon"
          body="Theme and style controls are on the way. For now the whole app uses the sealed NEX sunset theme — wallpaper, cloud layers and orange accents — tuned to be legible day or night."
          onClose={() => setNotice(null)}
        />
      )}
      {notice === 'privacy' && (
        <Notice
          title="Privacy controls are on the way"
          body="A dedicated privacy dashboard will land here. In the meantime you can review the NEX privacy policy and tune what's shared via Account details and Security."
          links={[
            { href: '/privacy', label: 'Privacy policy' },
            { href: '/me/account', label: 'Account details' },
            { href: '/me/security', label: 'Security' },
          ]}
          onClose={() => setNotice(null)}
        />
      )}
      {logoutOpen && (
        <LogoutSheet
          mode={isClaimed ? 'claimed' : 'guest'}
          onClose={() => setLogoutOpen(false)}
        />
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Sub-components                                                     *
 * ────────────────────────────────────────────────────────────────── */

function Row({
  href,
  onClick,
  icon,
  title,
  subtitle,
  right,
}: {
  href?: string;
  onClick?: () => void;
  icon: ReactNode;
  title: string;
  subtitle: string;
  right?: ReactNode;
}) {
  const inner = (
    <>
      <span
        aria-hidden="true"
        className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/50 text-orange-300 ring-1 ring-inset ring-orange-400/40"
      >
        {icon}
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="truncate text-[13.5px] font-semibold text-white">
          {title}
        </div>
        <div className="truncate text-[11px] text-white/60">{subtitle}</div>
      </div>
      <span className="shrink-0 text-orange-300">
        {right ?? <ChevronRight />}
      </span>
    </>
  );

  const baseClass =
    'group flex items-center gap-3 rounded-2xl bg-black/55 px-3 py-2.5 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60';

  if (href) {
    return (
      <Link href={href} className={baseClass}>
        {inner}
      </Link>
    );
  }
  // A Row with no `href` AND no `onClick` is a passive container —
  // only the `right` slot is interactive (e.g. a Toggle). Rendering
  // the wrapper as a <button> in that case nests the Toggle's own
  // <button> inside another <button>, which is invalid HTML and
  // triggers a React hydration error. Render as <div> in that case.
  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={`${baseClass} text-left`}>
        {inner}
      </button>
    );
  }
  return <div className={baseClass}>{inner}</div>;
}

function Toggle({
  on,
  onChange,
  label,
}: {
  on: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onChange();
      }}
      className={
        'relative inline-flex h-6 w-11 items-center rounded-full transition-colors ' +
        (on
          ? 'shadow-[0_4px_14px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/50'
          : 'bg-white/15 ring-1 ring-inset ring-white/20')
      }
      style={
        on
          ? {
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }
          : undefined
      }
    >
      <span
        aria-hidden="true"
        className={
          'inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ' +
          (on ? 'translate-x-5' : 'translate-x-0.5')
        }
      />
    </button>
  );
}

function AppearanceSwatch() {
  return (
    <span
      aria-hidden="true"
      className="block h-6 w-6 rounded-full ring-1 ring-inset ring-orange-300/50 shadow-[0_3px_10px_rgba(255,120,30,0.4)]"
      style={{
        backgroundImage:
          'conic-gradient(from 210deg at 50% 50%, #1a1a1a 0deg, #ff5a00 90deg, #ff9a3c 180deg, #ffb45a 270deg, #1a1a1a 360deg)',
      }}
    />
  );
}

function Notice({
  title,
  body,
  links,
  onClose,
}: {
  title: string;
  body: string;
  links?: { href: string; label: string }[];
  onClose: () => void;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end bg-black/60"
      onClick={onClose}
    >
      <div
        className="mx-auto w-full max-w-md rounded-t-3xl bg-ink-900/95 p-5 pb-8 shadow-[0_-20px_60px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-orange-400/30"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
        <h2 className="text-[15px] font-bold text-white">{title}</h2>
        <p className="mt-1.5 text-[12.5px] leading-snug text-white/75">
          {body}
        </p>
        {links && links.length > 0 && (
          <ul className="mt-3 flex flex-col gap-1.5">
            {links.map((l) => (
              <li key={l.href}>
                <Link
                  href={l.href}
                  prefetch={false}
                  className="flex items-center justify-between rounded-xl bg-black/50 px-3 py-2 text-[12.5px] font-semibold text-white/90 ring-1 ring-inset ring-orange-400/30 hover:bg-black/70"
                  onClick={onClose}
                >
                  {l.label}
                  <ChevronRight />
                </Link>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full rounded-full bg-black/60 px-4 py-2.5 text-[12.5px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
        >
          Close
        </button>
      </div>
    </div>
  );
}

function LogoutSheet({
  mode,
  onClose,
}: {
  mode: 'claimed' | 'guest';
  onClose: () => void;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setError(null);
    setPending(true);
    try {
      // NEX has no `/api/signout` — the session cookie is the identity.
      // The honest primitives are reset (guest) and delete (claimed),
      // both of which end the current session cleanly.
      const endpoint = mode === 'guest' ? '/api/account/reset' : '/api/account';
      const method = mode === 'guest' ? 'POST' : 'DELETE';
      const r = await fetch(endpoint, {
        method,
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirm: true }),
      });
      if (!r.ok) {
        const d = (await r.json().catch(() => ({}))) as { error?: string };
        setError(d.error ?? 'logout_failed');
        return;
      }
      // After reset the same sid still identifies the same guest —
      // reload /me to show the fresh state. After delete the cookie
      // is cleared so /  will mint a fresh guest.
      window.location.href = mode === 'guest' ? '/me' : '/';
    } finally {
      setPending(false);
    }
  }

  const heading = mode === 'guest' ? 'Log out of this device?' : 'Log out?';
  const body =
    mode === 'guest'
      ? 'You are signed in as a NEX Guest on this device. Logging out resets your guest account here — your NEX ID stays the same but local chats and settings on this device are cleared.'
      : 'Logging out ends this session. Because your account is claimed, you will be able to sign back in with your NEX ID.';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 flex items-end bg-black/60"
      onClick={() => {
        if (!pending) onClose();
      }}
    >
      <div
        className="mx-auto w-full max-w-md rounded-t-3xl bg-ink-900/95 p-5 pb-8 shadow-[0_-20px_60px_rgba(0,0,0,0.6)] ring-1 ring-inset ring-orange-400/30"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-white/20" />
        <h2 className="text-[15px] font-bold text-white">{heading}</h2>
        <p className="mt-1.5 text-[12.5px] leading-snug text-white/75">
          {body}
        </p>
        {error && (
          <p className="mt-2 rounded-lg bg-red-500/15 px-3 py-2 text-[11.5px] text-red-200 ring-1 ring-inset ring-red-400/40">
            Could not log out ({error}). Try again.
          </p>
        )}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={pending}
            className="flex-1 rounded-full bg-black/60 px-3 py-2.5 text-[12.5px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirm}
            disabled={pending}
            className="flex-1 rounded-full px-3 py-2.5 text-[12.5px] font-bold text-white shadow-[0_6px_18px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-50"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            {pending ? 'Logging out…' : 'Log out'}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Helpers                                                            *
 * ────────────────────────────────────────────────────────────────── */

function initialsFor(name: string): string {
  return name
    .replace(/^@nx-/, '')
    .split(/[\s._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('')
    .slice(0, 2);
}

/* ────────────────────────────────────────────────────────────────── *
 * Icons                                                              *
 * ────────────────────────────────────────────────────────────────── */

function GearIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h0a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51h0a1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v0a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z" />
    </svg>
  );
}

function CameraIcon() {
  return (
    <svg
      width="12"
      height="12"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
      <circle cx="12" cy="13" r="4" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.4"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <polyline points="9 18 15 12 9 6" />
    </svg>
  );
}

function LogoutIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
      <polyline points="16 17 21 12 16 7" />
      <line x1="21" y1="12" x2="9" y2="12" />
    </svg>
  );
}

function UserRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

function BellRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}

function ChatRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}

function MediaRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <polyline points="21 15 16 10 5 21" />
    </svg>
  );
}

function AppearanceRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="13.5" cy="6.5" r="1" fill="currentColor" />
      <circle cx="17.5" cy="10.5" r="1" fill="currentColor" />
      <circle cx="8.5" cy="7.5" r="1" fill="currentColor" />
      <circle cx="6.5" cy="12.5" r="1" fill="currentColor" />
      <path d="M12 2a10 10 0 1 0 0 20 4 4 0 0 0 4-4 2 2 0 0 1 2-2h1a3 3 0 0 0 3-3 10 10 0 0 0-10-11z" />
    </svg>
  );
}

function PrivacyRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function SecurityRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect x="3" y="11" width="18" height="11" rx="2" />
      <path d="M7 11V7a5 5 0 0 1 10 0v4" />
    </svg>
  );
}

function HelpRowIcon() {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

