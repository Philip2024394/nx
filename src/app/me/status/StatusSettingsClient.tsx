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
      <section className="rounded-xl border border-ink-100 bg-white p-4">
        <div className="flex items-center justify-between py-1">
          <div>
            <h2 className="text-sm font-semibold text-ink-900">Status is {on ? 'on' : 'off'}</h2>
            <p className="mt-0.5 text-[12px] text-ink-500">
              {on
                ? 'You can post statuses that other NEX users see.'
                : 'Your statuses are hidden from other users. You still see them yourself.'}
            </p>
          </div>
          <input
            type="checkbox"
            role="switch"
            checked={on}
            disabled={isPending}
            onChange={toggle}
            aria-checked={on}
            data-testid="toggle-status-enabled"
            className="h-5 w-5 accent-brand-500"
          />
        </div>
      </section>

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
