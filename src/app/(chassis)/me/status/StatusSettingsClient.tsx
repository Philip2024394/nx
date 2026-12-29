'use client';
/**
 * StatusSettingsClient — Status ON/OFF toggle.
 *
 * Mirrors the previous AccountClient toggle verbatim: same PATCH field
 * (`statusEnabled`), same optimistic + reconcile pattern, same copy.
 * The /api/statuses route (POST + GET) enforces the semantics
 * server-side.
 */
import { useState, useTransition } from 'react';
import type { NexUser } from '@/lib/types';
import { isStatusEnabled } from '@/lib/account/preferences';
import { SectionCard } from '@/components/ui/SectionCard';

export default function StatusSettingsClient({ user: initialUser }: { user: NexUser }) {
  const [user, setUser] = useState<NexUser>(initialUser);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function toggle() {
    const next = !isStatusEnabled(user);
    setError(null);
    setNotice(null);
    setUser((prev) => ({ ...prev, statusEnabled: next }));
    startTransition(async () => {
      const r = await fetch('/api/profile', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ statusEnabled: next }),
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

  const on = isStatusEnabled(user);

  return (
    <div className="flex flex-col gap-5" data-testid="status-settings">
      <SectionCard title={`Status is ${on ? 'on' : 'off'}`} icon={<SectionStatusGlyph />}>
        <div className="flex items-center justify-between py-1 px-1">
          <p className="text-[12px] text-ink-500">
            {on
              ? 'You can post statuses that other NEX users see.'
              : 'Your statuses are hidden from other users. You still see them yourself.'}
          </p>
          <input
            type="checkbox"
            role="switch"
            checked={on}
            disabled={isPending}
            onChange={toggle}
            aria-checked={on}
            data-testid="toggle-status-enabled"
            className="h-5 w-5 accent-brand-500 shrink-0 ml-3"
          />
        </div>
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

function SectionStatusGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}
