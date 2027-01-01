'use client';

/**
 * CityMerchantCard — presents a business INSIDE the NEX City chrome.
 *
 * Doctrine contract (sealed 2027-01-01):
 *   The only business fields rendered here are identity + catalogue
 *   (logo, name, tagline, product highlight). The business's own
 *   background is NEVER shown — the surrounding `<CityEnvironmentFrame>`
 *   owns the backdrop.
 *
 * This component refuses to render outside a `<CityEnvironmentFrame>`
 * (runtime guard) so nothing else in the app can accidentally render a
 * merchant in "city mode" without the city chrome. The guard is a thin
 * belt-and-braces alongside the data-model separation in
 * `src/lib/nex-city/types.ts`.
 *
 * §5/§6/§11 data-integrity rules enforced here:
 *   • rating / review count / opening hours are rendered ONLY when
 *     actually provided (no placeholder filler);
 *   • the verification badge reads from the placement (verified /
 *     owner-provided / unverified), never from a guessed field;
 *   • if no coordinates exist, no "x km away" text appears.
 */
import { useIsInNexCity } from './CityDisplayContext';
import type { CityMerchantPlacement } from '@/lib/nex-city/types';

/**
 * Narrow view of a business the card needs. Intentionally NOT imported
 * from `src/lib/types.ts` — the city layer does not depend on the full
 * business shape, only a subset that excludes any background field.
 */
export interface CityMerchantView {
  businessId: string;
  name: string;
  tagline?: string;
  logoUrl?: string | null;
  primaryProductThumbUrl?: string | null;
  /** null when the business has not opted to show a rating. */
  rating?: number | null;
  /** null when no reviews exist — never render a fake count. */
  reviewCount?: number | null;
  /** null if the business has not published opening hours. */
  openingHoursLabel?: string | null;
}

export interface CityMerchantCardProps {
  merchant: CityMerchantView;
  placement: CityMerchantPlacement;
  /** Optional click handler — typically navigates to `/nex-city/shop/[id]`. */
  onOpen?: () => void;
}

export default function CityMerchantCard({
  merchant,
  placement,
  onOpen,
}: CityMerchantCardProps) {
  const inCity = useIsInNexCity();
  if (!inCity) {
    // Fail visibly in dev so a misplacement is caught immediately;
    // production render returns null rather than leaking a bare card.
    if (process.env.NODE_ENV !== 'production') {
      // eslint-disable-next-line no-console
      console.error(
        '[nex-city] CityMerchantCard rendered outside <CityEnvironmentFrame>',
      );
    }
    return null;
  }

  const verificationLabel = placement.locationVerified
    ? 'Verified'
    : placement.approvedBy
      ? 'Owner-provided'
      : 'Unverified';

  const verificationTone = placement.locationVerified
    ? 'bg-emerald-500/20 text-emerald-200 ring-emerald-400/30'
    : placement.approvedBy
      ? 'bg-amber-500/20 text-amber-100 ring-amber-400/30'
      : 'bg-white/10 text-white/70 ring-white/20';

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group relative flex w-full items-center gap-3 rounded-2xl bg-black/35 p-3 text-left ring-1 ring-white/10 backdrop-blur-sm transition hover:bg-black/45"
      aria-label={merchant.name}
      data-nex-city-merchant={merchant.businessId}
    >
      {/* Logo — business identity, allowed here. */}
      <div className="relative h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-white/10 ring-1 ring-white/15">
        {merchant.logoUrl ? (
          <img
            src={merchant.logoUrl}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-sm font-semibold text-white/70">
            {initials(merchant.name)}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <h3 className="truncate text-sm font-semibold text-white">
            {merchant.name}
          </h3>
          <span
            className={
              'shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ' +
              verificationTone
            }
            aria-label={`Listing status: ${verificationLabel}`}
          >
            {verificationLabel}
          </span>
        </div>
        {merchant.tagline ? (
          <p className="mt-0.5 truncate text-xs text-white/75">
            {merchant.tagline}
          </p>
        ) : null}

        <div className="mt-1 flex items-center gap-3 text-[11px] text-white/70">
          {/* Rating + review count — only when BOTH are present. */}
          {merchant.rating != null && merchant.reviewCount != null ? (
            <span aria-label={`Rating ${merchant.rating} from ${merchant.reviewCount} reviews`}>
              ★ {merchant.rating.toFixed(1)} ({merchant.reviewCount})
            </span>
          ) : null}
          {merchant.openingHoursLabel ? (
            <span>{merchant.openingHoursLabel}</span>
          ) : null}
          {placement.promotedUntil ? (
            <span
              className="rounded-full bg-orange-400/20 px-1.5 py-0.5 text-[10px] font-medium text-orange-100 ring-1 ring-orange-300/30"
              title="Promoted placement"
            >
              Promoted
            </span>
          ) : null}
        </div>
      </div>

      {merchant.primaryProductThumbUrl ? (
        <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/15">
          <img
            src={merchant.primaryProductThumbUrl}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
          />
        </div>
      ) : null}
    </button>
  );
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).slice(0, 2);
  return parts.map((p) => p[0]?.toUpperCase() ?? '').join('');
}
