'use client';
/**
 * SecurityClient — profile visibility + hide-online + display currency.
 *
 * Moved out of AccountClient when Settings became a navigation hub
 * (owner directive 2026-12-22). The PATCH /api/profile contract and
 * the public enforcement surfaces are unchanged — only the location
 * of the controls has moved.
 */
import { useState, useTransition } from 'react';
import type { NexUser, ProfileVisibility } from '@/lib/types';
import { profileVisibilityOf } from '@/lib/account/preferences';
import { SectionCard } from '@/components/ui/SectionCard';

interface Props {
  user: NexUser;
}

export default function SecurityClient({ user: initialUser }: Props) {
  const [user, setUser] = useState<NexUser>(initialUser);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(patch: Partial<Pick<NexUser, 'profileVisibility' | 'hideOnline' | 'currencyPref'>>) {
    setError(null);
    setNotice(null);
    setUser((prev) => ({ ...prev, ...patch }));
    startTransition(async () => {
      const r = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(patch),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'update_failed');
        return;
      }
      const data = await r.json() as { user: NexUser };
      setUser(data.user);
      setNotice('Saved.');
    });
  }

  return (
    <div className="flex flex-col gap-5" data-testid="security-settings">
      <SectionCard title="Who can view my profile" icon={<SectionVisibilityGlyph />}>
        <p className="text-[12px] text-ink-500 px-1">
          Controls your public /{user.slug ?? '…'} page and whether you appear in public directories.
        </p>
        <div className="mt-1 flex flex-col gap-1.5">
          {(['public', 'contacts', 'hidden'] as const).map((v) => (
            <VisibilityChoice
              key={v}
              value={v}
              selected={profileVisibilityOf(user) === v}
              disabled={isPending}
              onClick={() => save({ profileVisibility: v })}
            />
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Online presence" icon={<SectionOnlineGlyph />}>
        <p className="text-[12px] text-ink-500 px-1">
          Fine-grained control that complements your profile visibility.
        </p>
        <div className="mt-1 flex items-center justify-between py-1 px-1">
          <span className="text-sm text-ink-900">Hide my online status</span>
          <input
            type="checkbox"
            role="switch"
            checked={user.hideOnline}
            disabled={isPending}
            onChange={() => save({ hideOnline: !user.hideOnline })}
            aria-checked={user.hideOnline}
            data-testid="toggle-hide-online"
            className="h-5 w-5 accent-brand-500"
          />
        </div>
        {!user.hideOnline && (
          <p className="text-[11px] text-ink-500 px-1">Other users may see when you were last active.</p>
        )}
      </SectionCard>

      <SectionCard title="Display currency" icon={<SectionCurrencyGlyph />}>
        <p className="text-[12px] text-ink-500 px-1">
          Used for prices across NEX. Your country is set in Account details.
        </p>
        <select
          value={user.currencyPref}
          disabled={isPending}
          onChange={(e) => save({ currencyPref: e.target.value as NexUser['currencyPref'] })}
          data-testid="currency-pref"
          className="mt-1 w-full rounded-xl border border-ink-200 bg-white px-3 py-2.5 text-sm"
        >
          <option value="GBP">GBP · British pound</option>
          <option value="USD">USD · US dollar</option>
          <option value="EUR">EUR · Euro</option>
          <option value="IDR">IDR · Indonesian rupiah</option>
        </select>
      </SectionCard>

      {(notice || error) && (
        <div
          role="status"
          aria-live="polite"
          className={`text-[12px] ${error ? 'text-off' : 'text-ink-600'}`}
        >
          {error ? `Could not save: ${error}` : notice}
        </div>
      )}
    </div>
  );
}

function SectionVisibilityGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}

function SectionOnlineGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

function SectionCurrencyGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M15 8a3 3 0 0 0-3-2 3 3 0 0 0 0 6 3 3 0 0 1 0 6 3 3 0 0 1-3-2" />
      <path d="M12 5v2M12 17v2" />
    </svg>
  );
}

function VisibilityChoice({
  value,
  selected,
  disabled,
  onClick,
}: {
  value: ProfileVisibility;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const copy = value === 'public'
    ? { title: 'Public', desc: 'Anyone can view your profile and find you in public directories.' }
    : value === 'contacts'
      ? { title: 'Contacts only', desc: 'Only your accepted contacts can view your profile. You are hidden from public directories.' }
      : { title: 'Hidden', desc: 'Your profile page returns 404 to everyone except you. You are hidden from public directories.' };
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={selected}
      data-testid={`visibility-${value}`}
      className={`text-left rounded-lg border px-3 py-2.5 ${
        selected ? 'border-brand-500 bg-brand-50' : 'border-ink-200 bg-white hover:bg-ink-50'
      } ${disabled ? 'opacity-60' : ''}`}
    >
      <div className="text-sm font-semibold text-ink-900">{copy.title}</div>
      <div className="text-[11px] text-ink-500">{copy.desc}</div>
    </button>
  );
}
