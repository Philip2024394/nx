'use client';

/**
 * Live-updating identity slot for the /claim PageShell sticky header.
 *
 * Mirrors what the visitor is typing in the ClaimForm:
 *   - displayName swaps the fallback "NEX Guest" (or any pre-existing
 *     stored name) as soon as the user types a character in the
 *     "Display name" input.
 *   - A selected country appears under the name with a red map pin —
 *     the red is intentional: it's our "home-country" marker, not a
 *     generic location badge.
 *
 * When no country has been chosen yet, no second line is rendered —
 * we deliberately avoid falling back to the server-stored city/region
 * on this surface because the point of the /claim flow is for the
 * user to tell us the country first.
 */
import { COUNTRIES } from '@/lib/countries';
import { useClaimDraft } from './ClaimDraft';

export function ClaimLiveIdentity({ fallbackName }: { fallbackName: string }) {
  const draft = useClaimDraft();
  const displayName = (draft?.displayName?.trim() || fallbackName || 'NEX Guest');
  const countryCode = draft?.country ?? '';
  const countryName = countryCode
    ? COUNTRIES.find((c) => c.code === countryCode)?.name ?? null
    : null;

  return (
    <div className="min-w-0 flex-1 leading-tight">
      <div className="flex items-center gap-2 min-w-0">
        <span
          className="truncate text-sm font-semibold text-white"
          data-testid="claim-header-name"
        >
          {displayName}
        </span>
      </div>
      {countryName && (
        <div
          className="mt-0.5 flex items-center gap-1 text-[11px] text-ink-300"
          data-testid="claim-header-country"
        >
          {/* Red map pin — this is the home-country marker, not the
              generic "where are you right now" dot. The red is a
              deliberate contrast against the white name above. */}
          <svg
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#ef4444"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
            <circle cx="12" cy="10" r="3" />
          </svg>
          <span className="truncate">{countryName}</span>
        </div>
      )}
    </div>
  );
}
