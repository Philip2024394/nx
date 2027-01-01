/**
 * Sample 2 — chat settings page.
 *
 * NX chat parity (2026-12-31): mirrors `/settings/chat` 1:1 — same
 * sections (Notifications / Appearance / Privacy), same bubble-style
 * selector, same SectionCard chrome. Owner directive 2026-12-30:
 * "reproduce the NX experience, but don't connect it to or alter the
 * real NX chat backend".
 *
 * Isolation: persists to an isolated `sample2.chat.settings.v1`
 * localStorage key via `@/lib/sample-2/chatSettings` so the sample-2
 * demo can never collide with a real user's NEX chat preferences.
 * Reuses the pure-UI `SectionCard` component.
 */
'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { SectionCard } from '@/components/ui/SectionCard';
import {
  DEFAULT_SAMPLE2_CHAT_SETTINGS,
  isSample2ChatSettingsStorageAvailable,
  loadSample2ChatSettings,
  saveSample2ChatSettings,
  type Sample2ChatSettings,
} from '@/lib/sample-2/chatSettings';

export default function Sample2ChatSettingsPage() {
  const [settings, setSettings] = useState<Sample2ChatSettings>(
    DEFAULT_SAMPLE2_CHAT_SETTINGS,
  );
  const [available, setAvailable] = useState<boolean>(true);
  const [hydrated, setHydrated] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    setAvailable(isSample2ChatSettingsStorageAvailable());
    setSettings(loadSample2ChatSettings());
    setHydrated(true);
  }, []);

  function persist(next: Sample2ChatSettings) {
    setSettings(next);
    const ok = saveSample2ChatSettings(next);
    setNotice(
      ok ? 'Saved to this device.' : 'Could not save — browser storage is blocked.',
    );
  }

  function toggleNotif<K extends keyof Sample2ChatSettings['notifications']>(key: K) {
    persist({
      ...settings,
      notifications: {
        ...settings.notifications,
        [key]: !settings.notifications[key],
      },
    });
  }
  function toggleAppearance<K extends keyof Sample2ChatSettings['appearance']>(key: K) {
    const current = settings.appearance[key];
    if (typeof current === 'boolean') {
      persist({
        ...settings,
        appearance: {
          ...settings.appearance,
          [key]: !current,
        } as Sample2ChatSettings['appearance'],
      });
    }
  }
  function togglePrivacy<K extends keyof Sample2ChatSettings['privacy']>(key: K) {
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
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-3 px-4 pb-6 pt-4">
        {/* ─── Header ─────────────────────────────────────────────── */}
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/link-page/sample-2/chat"
            prefetch={false}
            aria-label="Back to chat"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <span className="h-4 w-4">
              <Sample2Icon k="arrowLeft" />
            </span>
          </Link>
          <div className="min-w-0 flex-1 text-center">
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
              Sample demo
            </div>
            <h1 className="truncate text-[15px] font-semibold leading-tight text-white">
              Chat settings
            </h1>
          </div>
          <span
            aria-label="Device-only"
            className="inline-flex items-center gap-1 rounded-full bg-black/50 px-2.5 py-1 text-[10px] font-semibold text-white/80 ring-1 ring-inset ring-white/15"
          >
            <span className="h-2.5 w-2.5">
              <Sample2Icon k="shield" />
            </span>
            Device
          </span>
        </header>

        {/* ─── Content — same panel pattern as the production surface */}
        <div className="flex flex-col gap-3 rounded-2xl bg-white/95 p-3 ring-1 ring-inset ring-ink-200/40">
          {!hydrated ? (
            <div className="rounded-2xl border-2 border-brand-500/40 bg-black/40 px-3 py-4 text-sm text-white backdrop-blur-sm">
              Loading settings…
            </div>
          ) : (
            <>
              {!available && (
                <div className="rounded-2xl border-2 border-amber-400/70 bg-amber-50/95 px-3 py-2 text-[12px] text-amber-900 shadow-[0_2px_10px_rgba(255,114,0,0.08)]">
                  <span className="font-semibold">Storage blocked:</span>{' '}
                  settings will reset when you close the page.
                </div>
              )}

              <div className="rounded-2xl border-2 border-brand-500/40 bg-stone-50/95 px-3 py-2 text-[12px] text-ink-700 shadow-[0_2px_10px_rgba(255,114,0,0.08)]">
                <span className="font-semibold text-brand-600">Sample demo:</span>{' '}
                preferences stay on this device and only affect this sample
                chat — they do not sync to the real NEX chat.
              </div>

              <SectionCard title="Notifications" icon={<BellGlyph />}>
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
              </SectionCard>

              <SectionCard title="Appearance" icon={<SparkleGlyph />}>
                <div className="px-1 pt-1">
                  <div className="text-[11px] font-black uppercase tracking-wider text-brand-600 mb-2">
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
              </SectionCard>

              <SectionCard title="Privacy" icon={<ShieldGlyph />}>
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
                <p className="px-1 text-[11px] text-ink-500 leading-snug">
                  Sample-only: these flags shape this demo chat but do not
                  interact with any real NEX transport.
                </p>
              </SectionCard>

              {notice && (
                <div
                  role="status"
                  aria-live="polite"
                  className="self-center rounded-full bg-black/70 px-3 py-1 text-[11px] font-semibold text-white shadow-[0_2px_6px_rgba(0,0,0,0.25)] backdrop-blur-sm"
                >
                  {notice}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}

// ─── SwitchRow — label + iOS-style switch ──────────────────────────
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
        'flex min-h-[44px] items-center justify-between gap-3 rounded-xl px-2 py-2 ' +
        (disabled
          ? 'cursor-not-allowed opacity-50'
          : 'cursor-pointer hover:bg-brand-50/60')
      }
    >
      <span className="flex-1 text-sm font-medium text-ink-900">{label}</span>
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
            : 'border-ink-300 bg-ink-200')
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

// ─── TileChoice — radio-style tile ─────────────────────────────────
function TileChoice({
  label,
  description,
  icon,
  selected,
  onClick,
}: {
  label: string;
  description: string;
  icon: React.ReactNode;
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
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black px-3 py-3 ' +
        'text-left text-white transition active:translate-y-px ' +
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
            ? 'text-brand-500 ring-brand-500/60 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]'
            : 'text-ink-300 ring-brand-500/25')
        }
      >
        {icon}
      </span>
      <span className="text-sm font-semibold leading-tight text-white">
        {label}
      </span>
      <span className="text-[11px] leading-snug text-ink-300">{description}</span>
    </button>
  );
}

// ─── Glyphs ────────────────────────────────────────────────────────
function BellGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}
function SparkleGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
    </svg>
  );
}
function ShieldGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 4 6v6c0 4.5 3.2 8.5 8 10 4.8-1.5 8-5.5 8-10V6l-8-3z" />
    </svg>
  );
}
function BubbleRoundedIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}
function BubbleMinimalIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="18" height="4" rx="1" />
      <rect x="3" y="14" width="12" height="4" rx="1" />
    </svg>
  );
}
