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
import { SectionCard } from '@/components/ui/SectionCard';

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
    <div data-testid="shop-toggles" className="mb-5">
      <SectionCard title="Shop settings" icon={<SectionShopGlyph />}>
        <p className="text-[12px] text-ink-500 px-1">
          Turn your shop off to pause new listings and new enquiries. Existing conversations and your listings are preserved.
        </p>

        <div className="mt-2 flex items-center justify-between py-1 px-1">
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
          <p className="text-[11px] text-ink-500 px-1">
            Your public shop shows &quot;This shop is currently unavailable&quot;.
          </p>
        )}

        <div className="mt-2 flex items-center justify-between py-1 px-1">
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
          <p className="text-[11px] text-ink-500 px-1">
            New enquiries are blocked. Existing conversations continue.
          </p>
        )}

        {(notice || error) && (
          <div
            role="status"
            aria-live="polite"
            className={`mt-2 text-[12px] px-1 ${error ? 'text-off' : 'text-ink-600'}`}
          >
            {error ? `Could not save: ${error}` : notice}
          </div>
        )}
      </SectionCard>
    </div>
  );
}

function SectionShopGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 9l1-4h14l1 4" />
      <path d="M4 9v10h16V9" />
      <path d="M9 13h6" />
    </svg>
  );
}
