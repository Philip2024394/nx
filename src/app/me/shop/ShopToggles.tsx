'use client';
/**
 * ShopToggles — "Shop is on" + "Accept new enquiries" switches, moved
 * from the old AccountClient when Settings became a navigation hub
 * (owner directive 2026-12-22).
 *
 * The toggles live on /me/shop because the Settings hub only has one
 * "My shop" entry; it is the honest home for every shop-owner control
 * including these on/off switches.
 *
 * PATCH /api/profile is the same endpoint used elsewhere — no new API
 * surface, no change to the server-side enforcement in /api/messages
 * or /[slug]/page.tsx.
 */
import { useState, useTransition } from 'react';
import type { NexUser } from '@/lib/types';
import {
  acceptsEnquiries as resolveAcceptsEnquiries,
  isShopEnabled,
} from '@/lib/account/preferences';

export default function ShopToggles({ user: initialUser }: { user: NexUser }) {
  const [user, setUser] = useState<NexUser>(initialUser);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function save(patch: Partial<Pick<NexUser, 'shopEnabled' | 'acceptsEnquiries'>>) {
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

  const shopOn = isShopEnabled(user);
  const enquiriesOn = resolveAcceptsEnquiries(user);

  return (
    <section
      className="rounded-xl border border-ink-100 bg-white p-4 mb-5"
      data-testid="shop-toggles"
    >
      <h2 className="text-sm font-semibold text-ink-900">Shop settings</h2>
      <p className="mt-0.5 text-[12px] text-ink-500">
        Turn your shop off to pause new listings and new enquiries. Existing conversations and your listings are preserved.
      </p>

      <div className="mt-3 flex items-center justify-between py-1">
        <span className="text-sm text-ink-900">Shop is on</span>
        <input
          type="checkbox"
          role="switch"
          checked={shopOn}
          disabled={isPending}
          onChange={() => save({ shopEnabled: !shopOn })}
          aria-checked={shopOn}
          data-testid="toggle-shop-enabled"
          className="h-5 w-5 accent-brand-500"
        />
      </div>
      {!shopOn && (
        <p className="text-[11px] text-ink-500">
          Your public shop shows &quot;This shop is currently unavailable&quot;.
        </p>
      )}

      <div className="mt-2 flex items-center justify-between py-1">
        <span className={`text-sm ${shopOn ? 'text-ink-900' : 'text-ink-400'}`}>Accept new enquiries</span>
        <input
          type="checkbox"
          role="switch"
          checked={enquiriesOn}
          disabled={isPending || !shopOn}
          onChange={() => save({ acceptsEnquiries: !enquiriesOn })}
          aria-checked={enquiriesOn}
          data-testid="toggle-accepts-enquiries"
          className="h-5 w-5 accent-brand-500"
        />
      </div>
      {shopOn && !enquiriesOn && (
        <p className="text-[11px] text-ink-500">
          New enquiries are blocked. Existing conversations continue.
        </p>
      )}

      {(notice || error) && (
        <div
          role="status"
          aria-live="polite"
          className={`mt-2 text-[12px] ${error ? 'text-off' : 'text-ink-600'}`}
        >
          {error ? `Could not save: ${error}` : notice}
        </div>
      )}
    </section>
  );
}
