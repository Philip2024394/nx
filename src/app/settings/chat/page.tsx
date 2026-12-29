'use client';

/**
 * /settings/chat — client-only chat preferences.
 *
 * Settings are persisted in localStorage via src/lib/chat/settings.ts
 * because the Supabase table that would host them is BLOCKED by the
 * migration freeze. The page is explicit about this: an advisory banner
 * at the top tells the user that these preferences stay on this device
 * until cross-device sync is enabled.
 *
 * Does NOT auto-invoke permission APIs (Notifications.requestPermission
 * etc.). "Enable notifications" simply flips a preference; the browser
 * permission prompt is deferred to the surface that actually sends a
 * notification.
 *
 * Layout policy (owner directive): on desktop this page renders inside
 * the standard iPhone chassis via <PhoneFrame/>, with content scrolling
 * inside the frame. On mobile the chassis is dropped and the page
 * renders full-width — a phone visitor already IS inside a phone.
 */

import { useEffect, useState } from 'react';
import PhoneFrame from '@/components/PhoneFrame';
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
    setNotice(ok ? 'Saved to this device.' : 'Could not save — browser storage is blocked.');
  }

  function toggleNotif<K extends keyof ChatSettings['notifications']>(key: K) {
    persist({ ...settings, notifications: { ...settings.notifications, [key]: !settings.notifications[key] } });
  }
  function toggleAppearance<K extends keyof ChatSettings['appearance']>(key: K) {
    const current = settings.appearance[key];
    if (typeof current === 'boolean') {
      persist({ ...settings, appearance: { ...settings.appearance, [key]: !current } as ChatSettings['appearance'] });
    }
  }
  function togglePrivacy<K extends keyof ChatSettings['privacy']>(key: K) {
    persist({ ...settings, privacy: { ...settings.privacy, [key]: !settings.privacy[key] } });
  }
  function setBubbleStyle(style: 'rounded' | 'minimal') {
    persist({ ...settings, appearance: { ...settings.appearance, bubbleStyle: style } });
  }

  if (!hydrated) {
    return (
      <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
        <PhoneFrame ariaLabel="Chat settings — mobile preview">
          <div className="p-4 text-sm text-ink-500">Loading settings…</div>
        </PhoneFrame>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Chat settings — mobile preview">
      <div className="p-4 flex flex-col gap-4">
        <header>
          <h1 className="text-xl font-semibold text-ink-900">Chat settings</h1>
          <p className="text-[12px] text-ink-600 mt-1">
            Preferences for how NEX chat looks and behaves on this device.
          </p>
        </header>

        {!available && (
          <div className="rounded-lg bg-yellow-50 border border-yellow-200 px-3 py-2 text-sm text-ink-700">
            Browser storage is blocked — settings will reset when you close the page.
          </div>
        )}

        <div className="rounded-lg bg-white border border-ink-200 px-3 py-2 text-[12px] text-ink-700">
          <span className="font-semibold">Device-only:</span> these preferences stay on this device.
          Cross-device sync is not yet available.
        </div>

        <Section title="Notifications">
          <Toggle label="Enable notifications" checked={settings.notifications.enabled} onChange={() => toggleNotif('enabled')} />
          <Toggle label="Play a sound" checked={settings.notifications.sound} onChange={() => toggleNotif('sound')} disabled={!settings.notifications.enabled} />
          <Toggle label="Show message preview" checked={settings.notifications.preview} onChange={() => toggleNotif('preview')} disabled={!settings.notifications.enabled} />
        </Section>

        <Section title="Appearance">
          <div className="text-sm text-ink-800 mb-1">Bubble style</div>
          <div className="flex items-center gap-2">
            <Choice selected={settings.appearance.bubbleStyle === 'rounded'} onClick={() => setBubbleStyle('rounded')} label="Rounded" />
            <Choice selected={settings.appearance.bubbleStyle === 'minimal'} onClick={() => setBubbleStyle('minimal')} label="Minimal" />
          </div>
          <Toggle label="Dense conversation list" checked={settings.appearance.denseList} onChange={() => toggleAppearance('denseList')} />
        </Section>

        <Section title="Privacy">
          <Toggle label="Send read receipts" checked={settings.privacy.readReceipts} onChange={() => togglePrivacy('readReceipts')} />
          <Toggle label="Send typing indicator" checked={settings.privacy.typingIndicator} onChange={() => togglePrivacy('typingIndicator')} />
          <p className="text-[11px] text-ink-500 mt-1">
            Note: live typing indicators require a realtime transport which is not yet wired into NEX chat.
            This preference is honoured when the transport lands.
          </p>
        </Section>

        {notice && (
          <div role="status" aria-live="polite" className="text-[12px] text-ink-600">
            {notice}
          </div>
        )}
      </div>
      </PhoneFrame>
    </main>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-lg bg-white border border-ink-200 p-3 flex flex-col gap-2">
      <h2 className="text-sm font-semibold text-ink-900">{title}</h2>
      {children}
    </section>
  );
}

function Toggle({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: () => void; disabled?: boolean }) {
  return (
    <label className={`flex items-center justify-between gap-2 text-sm ${disabled ? 'opacity-50' : ''}`}>
      <span>{label}</span>
      <input type="checkbox" checked={checked} onChange={onChange} disabled={disabled} className="h-4 w-4 accent-brand-500" />
    </label>
  );
}

function Choice({ label, selected, onClick }: { label: string; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`text-xs px-2 py-1 rounded border transition ${selected ? 'bg-brand-500 border-brand-600 text-white' : 'bg-white border-ink-200 text-ink-700 hover:bg-ink-50'}`}
    >
      {label}
    </button>
  );
}
