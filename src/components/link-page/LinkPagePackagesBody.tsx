'use client';

/**
 * LinkPagePackagesBody — Link-Page-specific packages container.
 *
 * Owner directive 2026-12-23: the hamburger-directory "Link Page →
 * Link Page packages" tile must open its OWN container showing the
 * Creator / Business / Pro tiers, not the generic NEX Packages overlay
 * (which lists Door Knocker, Shop upgrade and Translator — none of
 * which are Link Page products).
 *
 * This component is purely presentational. It reads the three
 * `link_page_*_monthly` entries from the universal billing catalogue
 * (single source of truth) and renders them read-only. Every tier is
 * currently `available: false` because Stripe scope beyond the Vault
 * carve-out (Proposal 02) is parked — that is why no "Subscribe" CTA
 * is rendered. When the owner authorises the Link Page SKUs for live
 * billing, the catalogue flips `available: true` and this component
 * surfaces a real CTA without a design change.
 *
 * Scope policy:
 *   - No new SKUs, no price overrides, no new env vars.
 *   - No checkout session creation, no /api/subscribe calls.
 *   - Guest visitors see a "Claim your NEX ID" banner (they must have
 *     a persistent identity before they can own a Link Page).
 *   - Current-tier readout is passed from the host so this stays a
 *     dependency-free client module.
 */

import { PACKAGES, type Package } from '@/lib/billing/catalog';
import type { LinkPageTier } from '@/lib/link-page/themes';
import { maxLinksForTier } from '@/lib/link-page/entitlement';

const LINK_PAGE_CODES = [
  'link_page_creator_monthly',
  'link_page_business_monthly',
  'link_page_pro_monthly',
] as const;

interface Props {
  /** Current Link Page tier for the signed-in visitor. 'free' for
   *  everyone until Stripe grants are wired. */
  tier: LinkPageTier;
  /** Visitor has not claimed a NEX ID yet. */
  isGuest: boolean;
  /** Host callback — guest Claim CTA stays inside the chassis. */
  onRequestClaim?: () => void;
}

export default function LinkPagePackagesBody({
  tier,
  isGuest,
  onRequestClaim,
}: Props) {
  const packages = LINK_PAGE_CODES
    .map((code) => PACKAGES.find((p) => p.code === code))
    .filter((p): p is Package => Boolean(p));

  return (
    <div className="px-4 py-5" data-testid="link-page-packages-body">
      <section className="rounded-xl border border-ink-100 bg-brand-500/5 p-4">
        <h2 className="text-sm font-semibold text-ink-900">
          Link Page plans
        </h2>
        <p className="mt-1 text-xs text-ink-600 leading-relaxed">
          Compare Creator, Business and Pro. Every tier builds on the
          one below it — you can switch at any time.
        </p>
      </section>

      {isGuest ? (
        <section
          className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4"
          data-testid="link-page-packages-claim-prompt"
        >
          <p className="text-sm font-semibold text-amber-900">
            Claim your NEX ID to subscribe
          </p>
          <p className="mt-1 text-xs text-amber-800 leading-relaxed">
            Your Link Page is tied to your NEX identity. Claim your
            NEX ID first, then pick the plan that fits.
          </p>
          {onRequestClaim && (
            <button
              type="button"
              onClick={onRequestClaim}
              className="mt-3 inline-flex items-center justify-center rounded-md bg-amber-900 px-3 py-1.5 text-xs font-semibold text-amber-50 hover:bg-amber-800"
              data-testid="link-page-packages-claim-cta"
            >
              Claim my NEX ID
            </button>
          )}
        </section>
      ) : (
        <section
          className="mt-4 rounded-xl border border-ink-100 bg-ink-50 p-3 text-xs"
          data-testid="link-page-packages-current-tier"
        >
          <span className="font-semibold uppercase tracking-wide text-ink-500">
            Your current Link Page tier
          </span>
          <span className="ml-2 inline-flex items-center rounded-full bg-white px-2 py-0.5 font-semibold text-ink-800 border border-ink-200">
            {labelForTier(tier)}
          </span>
        </section>
      )}

      <ul className="mt-4 flex flex-col gap-3" role="list">
        {packages.map((pkg) => (
          <li key={pkg.code}>
            <TierCard pkg={pkg} ownerTier={tier} />
          </li>
        ))}
      </ul>

      <p className="mt-4 text-[11px] text-ink-500 leading-relaxed">
        Live billing for Link Page plans is pending separate owner
        authorisation. Prices and inclusions above are the published
        catalogue values; nothing is charged until the owner enables
        Link Page checkout.
      </p>
    </div>
  );
}

function TierCard({ pkg, ownerTier }: { pkg: Package; ownerTier: LinkPageTier }) {
  const tier = tierOfCode(pkg.code);
  const isCurrent = ownerTier === tier;
  return (
    <div
      className={`rounded-xl border p-4 ${
        isCurrent
          ? 'border-brand-400 bg-brand-50'
          : 'border-ink-200/70 bg-white/80'
      }`}
      data-testid={`link-page-tier-${tier}`}
    >
      <div className="flex items-baseline justify-between gap-3">
        <h3 className="text-sm font-bold text-ink-900">
          {displayNameForTier(tier)}
        </h3>
        <div className="text-right">
          <div className="text-base font-bold text-ink-900">
            {formatPrice(pkg.priceMinor, pkg.currency)}
          </div>
          <div className="text-[10px] uppercase tracking-wide text-ink-500">
            per month
          </div>
        </div>
      </div>
      <p className="mt-1 text-xs text-ink-700">{pkg.disclosure.tagline}</p>
      <ul className="mt-2 flex flex-col gap-1 text-xs text-ink-700">
        <li className="flex gap-1.5">
          <span aria-hidden="true">•</span>
          <span>Up to {maxLinksForTier(tier)} links on your Link Page.</span>
        </li>
        {pkg.disclosure.bullets.map((b, i) => (
          <li key={i} className="flex gap-1.5">
            <span aria-hidden="true">•</span>
            <span>{b}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3 flex items-center justify-between gap-3">
        {isCurrent ? (
          <span className="inline-flex items-center rounded-full bg-brand-500 px-2 py-0.5 text-[10px] font-semibold text-white">
            Current plan
          </span>
        ) : (
          <span className="inline-flex items-center rounded-full bg-ink-100 px-2 py-0.5 text-[10px] font-semibold text-ink-600">
            {pkg.available ? 'Available' : 'Coming soon'}
          </span>
        )}
        <span className="text-[10px] text-ink-500">
          {pkg.disclosure.renewalCopy ? 'Auto-renews monthly' : ''}
        </span>
      </div>
    </div>
  );
}

function tierOfCode(code: string): LinkPageTier {
  if (code === 'link_page_pro_monthly') return 'pro';
  if (code === 'link_page_business_monthly') return 'business';
  if (code === 'link_page_creator_monthly') return 'creator';
  return 'free';
}

function displayNameForTier(t: LinkPageTier): string {
  switch (t) {
    case 'pro': return 'Pro';
    case 'business': return 'Business';
    case 'creator': return 'Creator';
    case 'free': return 'Free';
  }
}

function labelForTier(t: LinkPageTier): string {
  return displayNameForTier(t);
}

function formatPrice(minor: number, currency: Package['currency']): string {
  const major = minor / 100;
  const sym = currency === 'GBP' ? '£' : currency === 'EUR' ? '€' : '$';
  return `${sym}${major.toFixed(2)}`;
}
