'use client';

/**
 * NEX Live — reusable Follow / Following button.
 *
 * Wraps POST /api/live/follow (owner-sealed contract; see
 * `src/app/api/live/follow/route.ts`). The follow graph lives in the
 * Live store ONLY — following a creator MUST NOT create a contact
 * (Principle #2).
 *
 * Phase 1 scope (owner-sealed 2026-12-23): reusable so the Sponsor
 * pitch dashboard can use the same button that lives in the feed.
 * Follow is a safe, no-payment action — it is not gated by Stripe
 * Indonesia or any commercial clearance.
 *
 * Contract:
 *   - Optimistic update + rollback on failure.
 *   - When `isClaimed` is false, the button is disabled (viewer has no
 *     identity to attribute a follow to). A tooltip-label is NOT added
 *     here because PitchDashboard / RightRail handle their own hints.
 *   - `onChange` fires with the server-confirmed `following` boolean
 *     AFTER the API returns OK. Rollback does NOT fire `onChange`.
 */
import { useState, useTransition } from 'react';

export interface FollowButtonProps {
  creatorUserId: string;
  initialFollowing: boolean;
  isClaimed: boolean;
  /** Visual variant. `rail` = compact icon stack; `cta` = pill-shaped
   *  button used in the Sponsor pitch dashboard. */
  variant?: 'rail' | 'cta';
  /** Optional accessible label suffix (e.g. the creator's display name). */
  creatorLabel?: string;
  onChange?: (following: boolean) => void;
}

export function FollowButton({
  creatorUserId,
  initialFollowing,
  isClaimed,
  variant = 'cta',
  creatorLabel,
  onChange,
}: FollowButtonProps) {
  const [following, setFollowing] = useState<boolean>(initialFollowing);
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  function handleClick() {
    if (!isClaimed || pending) return;
    setError(null);
    const prev = following;
    const next = !prev;
    // Optimistic.
    setFollowing(next);
    startTransition(async () => {
      try {
        const r = await fetch('/api/live/follow', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ creatorUserId, value: next }),
        });
        const j = (await r.json()) as { ok?: boolean; following?: boolean; error?: string };
        if (!r.ok || !j.ok || typeof j.following !== 'boolean') {
          throw new Error(j.error ?? 'follow_failed');
        }
        setFollowing(j.following);
        onChange?.(j.following);
      } catch (e) {
        // Rollback.
        setFollowing(prev);
        setError((e as Error).message);
      }
    });
  }

  const label = following ? 'Following' : 'Follow';
  const aria = following
    ? `Unfollow${creatorLabel ? ` ${creatorLabel}` : ''}`
    : `Follow${creatorLabel ? ` ${creatorLabel}` : ''}`;

  if (variant === 'rail') {
    return (
      <button
        type="button"
        onClick={handleClick}
        aria-pressed={following}
        aria-label={aria}
        disabled={!isClaimed || pending}
        data-testid="follow-button-rail"
        className="flex flex-col items-center gap-1 focus:outline-none focus:ring-2 focus:ring-white/60 rounded-full p-1 disabled:opacity-60"
      >
        <span
          className={
            following
              ? 'flex h-11 w-11 items-center justify-center rounded-full bg-white text-black ring-1 ring-white/20'
              : 'flex h-11 w-11 items-center justify-center rounded-full bg-black/40 ring-1 ring-white/20 text-white backdrop-blur'
          }
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            {following ? (
              <path d="M5 12l5 5L20 7" />
            ) : (
              <>
                <line x1="12" y1="5" x2="12" y2="19" />
                <line x1="5" y1="12" x2="19" y2="12" />
              </>
            )}
          </svg>
        </span>
        <span className="text-[11px] font-medium text-white opacity-90">{label}</span>
      </button>
    );
  }

  // variant === 'cta'
  return (
    <button
      type="button"
      onClick={handleClick}
      aria-pressed={following}
      aria-label={aria}
      disabled={!isClaimed || pending}
      data-testid="follow-button-cta"
      className={
        following
          ? 'inline-flex items-center justify-center rounded-full border border-gray-300 bg-white px-4 py-2 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-60'
          : 'inline-flex items-center justify-center rounded-full bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-60'
      }
    >
      {label}
      {error && (
        <span className="sr-only" role="alert">
          Follow action failed — please try again.
        </span>
      )}
    </button>
  );
}
