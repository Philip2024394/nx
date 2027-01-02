'use client';

/**
 * ClaimIdentityHero — identity card shown above the claim form on
 * `/claim`, sealed 2027-01-02. Replaces the previous
 * `ClaimIdentityBanner` (which painted a separate "You are currently
 * / NX-xxxx / NEX Guest — automatic, no registration" card that
 * duplicated what the PageShell avatar header also showed).
 *
 * New shape (owner directive 2027-01-02):
 *
 *   ┌───────────────────────────────────────────────┐
 *   │  ┌───┐   NEX Guest                            │
 *   │  │ N │   NX-450413                            │
 *   │  └───┘   ─ Indonesia (when country chosen)    │
 *   └───────────────────────────────────────────────┘
 *
 * The "N" square on the left is the NX brand tile (same orange
 * gradient + ring the chassis brand badges use, no avatar). The text
 * column is live-mirrored against the ClaimDraft context:
 *   • displayName swaps "NEX Guest" as soon as the visitor types.
 *   • A selected country appears as a third muted line with a red
 *     home-country pin.
 *
 * Deliberately avoids the previous "You are currently" caption — the
 * layout already reads as "this is you". Honesty-friendly: when no
 * country has been chosen, we render nothing for that line (no
 * guessed location, no "automatic, no registration" filler).
 */
import { COUNTRIES } from '@/lib/countries';
import { useClaimDraft } from './ClaimDraft';

export function ClaimIdentityHero({ nexId }: { nexId: string }) {
  const draft = useClaimDraft();
  const typedName = draft?.displayName?.trim() ?? '';
  const displayName = typedName || 'NEX Guest';
  const countryCode = draft?.country ?? '';
  const countryName = countryCode
    ? COUNTRIES.find((c) => c.code === countryCode)?.name ?? null
    : null;

  return (
    <section
      className="flex items-center gap-3 rounded-2xl bg-black/55 p-3.5 ring-1 ring-inset ring-orange-400/40 shadow-[0_8px_30px_rgba(255,120,30,0.18)] backdrop-blur-sm"
      data-testid="claim-identity-hero"
    >
      <span
        aria-hidden="true"
        className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl text-white ring-1 ring-inset ring-orange-300/50 shadow-[0_8px_22px_rgba(255,120,30,0.5)]"
        style={{
          backgroundImage:
            'linear-gradient(135deg, #ff8a2a 0%, #ff5a00 100%)',
          fontFamily: 'serif',
          fontStyle: 'italic',
          fontWeight: 900,
          fontSize: 30,
          letterSpacing: '-0.02em',
        }}
      >
        N
      </span>
      <div className="min-w-0 flex-1 leading-tight">
        <div
          className="truncate text-[15px] font-bold text-white"
          data-testid="claim-hero-name"
        >
          {displayName}
        </div>
        <div
          className="mt-0.5 truncate font-mono text-[13px] font-semibold text-orange-300"
          data-testid="claim-hero-id"
        >
          {nexId}
        </div>
        {countryName && (
          <div
            className="mt-1 flex items-center gap-1 text-[11px] text-white/65"
            data-testid="claim-hero-country"
          >
            {/* Red map pin — the "home-country" marker, deliberate
                contrast against the white name above. */}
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
    </section>
  );
}
