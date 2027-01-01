'use client';

/**
 * /settings/chat — client-only chat preferences.
 *
 * Settings are persisted in localStorage via src/lib/chat/settings.ts
 * because the Supabase table that would host them is BLOCKED by the
 * migration freeze. The page is explicit about this: an advisory
 * banner at the top tells the user that these preferences stay on
 * this device until cross-device sync is enabled.
 *
 * Does NOT auto-invoke permission APIs (Notifications.requestPermission
 * etc.). "Enable notifications" simply flips a preference; the browser
 * permission prompt is deferred to the surface that actually sends a
 * notification.
 *
 * Layout policy (owner directive 2026-12-29, Option A): the iPhone
 * chassis is owned by the shared (chassis) route-group layout — this
 * page does NOT render its own PhoneFrame. On desktop/tablet the
 * chassis layout also paints the canonical NEX desktop wallpaper
 * outside the phone bezel (nex-wallpaper-stormy.png full viewport),
 * so this page only styles the INSIDE of the phone.
 *
 * Visual language (owner directive 2027-01-01): redesigned to match
 * the Settings hub (SettingsClient) exactly — stormy wallpaper,
 * dark scrim, orange N brand header, centred title block, dark
 * glossy ring-orange sections, brand-500 switches. No more
 * light-cream cards; Chat Settings now reads as the same surface
 * family as /me (Settings hub) and /inbox (Notifications Centre).
 */

import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import {
  DEFAULT_CHAT_SETTINGS,
  isChatSettingsStorageAvailable,
  loadChatSettings,
  saveChatSettings,
  type ChatSettings,
} from '@/lib/chat/settings';

export default function ChatSettingsPage() {
  const [settings, setSettings] = useState<ChatSettings>(DEFAULT_CHAT_SETTINGS);
  const [available, setAvailable] = useState<boolean>(true);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setAvailable(isChatSettingsStorageAvailable());
    setSettings(loadChatSettings());
    setHydrated(true);
  }, []);

  function persist(next: ChatSettings) {
    setSettings(next);
    const ok = saveChatSettings(next);
    setNotice(
      ok
        ? 'Saved to this device.'
        : 'Could not save — browser storage is blocked.',
    );
  }

  function toggleNotif<K extends keyof ChatSettings['notifications']>(key: K) {
    persist({
      ...settings,
      notifications: {
        ...settings.notifications,
        [key]: !settings.notifications[key],
      },
    });
  }
  function toggleAppearance<K extends keyof ChatSettings['appearance']>(key: K) {
    const current = settings.appearance[key];
    if (typeof current === 'boolean') {
      persist({
        ...settings,
        appearance: {
          ...settings.appearance,
          [key]: !current,
        } as ChatSettings['appearance'],
      });
    }
  }
  function togglePrivacy<K extends keyof ChatSettings['privacy']>(key: K) {
    persist({
      ...settings,
      privacy: {
        ...settings.privacy,
        [key]: !settings.privacy[key],
      },
    });
  }
  function setBubbleStyle(style: 'rounded' | 'minimal') {
    persist({
      ...settings,
      appearance: { ...settings.appearance, bubbleStyle: style },
    });
  }

  return (
    <div
      className="relative min-h-full sm:min-h-[760px] w-full overflow-hidden text-white"
      data-nex-chat-settings="root"
    >
      {/* ─── Stormy sunset wallpaper + dark scrim ───
          Same asset Settings and NEX Directory share (owner
          directive 2026-12-31). Keeps all internal NX settings
          surfaces reading as one visual family. */}
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10"
        style={{
          backgroundImage: "url('/nex-wallpaper-stormy.png')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 -z-10 bg-gradient-to-b from-black/45 via-black/45 to-black/75"
      />

      <div className="relative mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5">
        {/* ─── Brand header (matches SettingsClient) ─── */}
        <header className="flex items-center gap-3" data-nex-chat-settings="identity">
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
            href="/me"
            aria-label="Back to Settings"
            className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <BackIcon />
          </Link>
        </header>

        {/* ─── Title block ─── */}
        <div className="text-center">
          <h1 className="m-0 text-[22px] font-extrabold tracking-tight text-white">
            Chat settings
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            How NEX chat looks and behaves on this device.
          </p>
          <span
            className="mt-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2.5 py-1 text-[11px] font-semibold text-orange-300 ring-1 ring-inset ring-orange-400/40"
            aria-label="These preferences are stored on this device only"
          >
            <svg
              aria-hidden="true"
              viewBox="0 0 24 24"
              width="10"
              height="10"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <rect x="6" y="2" width="12" height="20" rx="2" />
              <path d="M11 18h2" />
            </svg>
            Device
          </span>
        </div>

        {!hydrated ? (
          <div className="rounded-2xl bg-black/55 px-4 py-4 text-sm text-white/75 ring-1 ring-inset ring-orange-400/30">
            Loading settings…
          </div>
        ) : (
          <>
            {!available && (
              <div className="rounded-2xl bg-black/55 px-3 py-2 text-[12px] text-amber-200 ring-1 ring-inset ring-amber-400/60">
                <span className="font-semibold">Storage blocked:</span>{' '}
                settings will reset when you close the page.
              </div>
            )}

            <div className="rounded-2xl bg-black/55 px-3 py-2 text-[12px] text-white/80 ring-1 ring-inset ring-orange-400/30">
              <span className="font-semibold text-orange-300">
                Device-only:
              </span>{' '}
              these preferences stay on this device. Cross-device sync is not
              yet available.
            </div>

            {/* ─── Notifications ─── */}
            <Section title="Notifications" icon={<BellGlyph />}>
              <SwitchRow
                label="Enable notifications"
                checked={settings.notifications.enabled}
                onChange={() => toggleNotif('enabled')}
              />
              <SwitchRow
                label="Play a sound"
                checked={settings.notifications.sound}
                onChange={() => toggleNotif('sound')}
                disabled={!settings.notifications.enabled}
              />
              <SwitchRow
                label="Show message preview"
                checked={settings.notifications.preview}
                onChange={() => toggleNotif('preview')}
                disabled={!settings.notifications.enabled}
              />
            </Section>

            {/* ─── Appearance ─── */}
            <Section title="Appearance" icon={<SparkleGlyph />}>
              <div className="px-1 pt-1">
                <div className="mb-2 text-[11px] font-black uppercase tracking-wider text-orange-300">
                  Bubble style
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <TileChoice
                    selected={settings.appearance.bubbleStyle === 'rounded'}
                    onClick={() => setBubbleStyle('rounded')}
                    label="Rounded"
                    description="Soft chat bubbles."
                    icon={<BubbleRoundedIcon />}
                  />
                  <TileChoice
                    selected={settings.appearance.bubbleStyle === 'minimal'}
                    onClick={() => setBubbleStyle('minimal')}
                    label="Minimal"
                    description="Flat, compact rows."
                    icon={<BubbleMinimalIcon />}
                  />
                </div>
              </div>
              <SwitchRow
                label="Dense conversation list"
                checked={settings.appearance.denseList}
                onChange={() => toggleAppearance('denseList')}
              />
            </Section>

            {/* ─── Privacy ─── */}
            <Section title="Privacy" icon={<ShieldGlyph />}>
              <SwitchRow
                label="Send read receipts"
                checked={settings.privacy.readReceipts}
                onChange={() => togglePrivacy('readReceipts')}
              />
              <SwitchRow
                label="Send typing indicator"
                checked={settings.privacy.typingIndicator}
                onChange={() => togglePrivacy('typingIndicator')}
              />
              <p className="px-1 text-[11px] leading-snug text-white/55">
                Live typing indicators require a realtime transport which is
                not yet wired into NEX chat. This preference is honoured when
                the transport lands.
              </p>
            </Section>

            {notice && (
              <div
                role="status"
                aria-live="polite"
                className="self-center rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-400/30 shadow-[0_2px_6px_rgba(0,0,0,0.25)] backdrop-blur-sm"
              >
                {notice}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Section — dark glossy card (bg-black/55 + ring-orange-400/30) with a
// small uppercase header. Matches the Settings hub rows exactly so
// Chat Settings reads as the same surface family.
// ---------------------------------------------------------------------------
function Section({
  title,
  icon,
  children,
}: {
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30">
      <div className="mb-2 flex items-center gap-2 px-1">
        <span
          aria-hidden="true"
          className="grid h-7 w-7 place-items-center rounded-lg bg-black/50 text-orange-300 ring-1 ring-inset ring-orange-400/40"
        >
          {icon}
        </span>
        <h2 className="text-[11px] font-black uppercase tracking-[0.12em] text-white/85">
          {title}
        </h2>
      </div>
      <div className="flex flex-col gap-1">{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// SwitchRow — label + iOS-style switch, brand-500 when on. Full-row
// hit target. Disabled rows fade.
// ---------------------------------------------------------------------------
function SwitchRow({
  label,
  checked,
  onChange,
  disabled = false,
}: {
  label: string;
  checked: boolean;
  onChange: () => void;
  disabled?: boolean;
}) {
  return (
    <label
      className={
        'flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-2 py-2 transition ' +
        (disabled
          ? 'cursor-not-allowed opacity-50'
          : 'cursor-pointer hover:bg-white/5')
      }
    >
      <span className="flex-1 text-sm font-medium text-white/90">{label}</span>
      <input
        type="checkbox"
        role="switch"
        className="peer sr-only"
        checked={checked}
        disabled={disabled}
        onChange={onChange}
      />
      <span
        aria-hidden
        className={
          'relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition ' +
          (checked
            ? 'border-brand-600 bg-gradient-to-b from-amber-300 via-brand-500 to-brand-600 shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_2px_6px_rgba(255,114,0,0.35)]'
            : 'border-white/20 bg-black/40')
        }
      >
        <span
          className={
            'inline-block h-5 w-5 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.25)] transition-transform ' +
            (checked ? 'translate-x-[22px]' : 'translate-x-[2px]')
          }
        />
      </span>
    </label>
  );
}

// ---------------------------------------------------------------------------
// TileChoice — radio-style tile in the Directory language: black
// gradient fill, orange rim, orange icon/text when selected; muted rim
// when idle. Entire tile is the hit target.
// ---------------------------------------------------------------------------
function TileChoice({
  label,
  description,
  icon,
  selected,
  onClick,
}: {
  label: string;
  description: string;
  icon: ReactNode;
  selected: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={
        'group flex flex-col items-start gap-1 rounded-2xl border-2 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
        'px-3 py-3 text-left transition active:translate-y-px ' +
        (selected
          ? 'border-brand-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)]'
          : 'border-brand-500/30 shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_2px_6px_rgba(0,0,0,0.25)] hover:border-brand-500/70')
      }
    >
      <span
        aria-hidden
        className={
          'grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-black/50 ring-1 ' +
          (selected
            ? 'ring-brand-500/60 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]'
            : 'ring-brand-500/25 text-white/60')
        }
      >
        {icon}
      </span>
      <span className="text-sm font-semibold leading-tight text-white">
        {label}
      </span>
      <span className="text-[11px] leading-snug text-white/60">
        {description}
      </span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Inline SVG glyphs — kept local; same stroke-style vocabulary as the
// Settings hub so they read as part of one family.
// ---------------------------------------------------------------------------
function BackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-4 w-4"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}
function BellGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}
function SparkleGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </svg>
  );
}
function ShieldGlyph() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M12 3 4 6v6c0 4.5 3.2 8.5 8 10 4.8-1.5 8-5.5 8-10V6l-8-3z" />
    </svg>
  );
}
function BubbleRoundedIcon() {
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
function BubbleMinimalIcon() {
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
      <rect x="3" y="6" width="18" height="4" rx="1" />
      <rect x="3" y="14" width="12" height="4" rx="1" />
    </svg>
  );
}
