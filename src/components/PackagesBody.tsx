/**
 * PackagesBody — the inner JSX of the Packages experience, extracted so
 * it can render identically in two places:
 *   1. The standalone `/packages` route (`src/app/packages/page.tsx`),
 *      where it sits inside a `<PhoneFrame>` on desktop.
 *   2. The in-container MenuPage overlay in `PersonalDestination.tsx`,
 *      where the chassis is already provided by the surrounding
 *      container and no extra frame is needed.
 *
 * The component is purely presentational — all data is resolved on the
 * server (either by the `/packages` page or by `loadMenuPackages()`)
 * and passed in as props. No data fetching, no session reading.
 *
 * Scope policy (owner-sealed 2026-12-19): this file is a re-export of
 * markup only. It does not introduce new pricing tiers, change
 * SHOP_PLANS, change /api/subscribe commercial policy, add live billing,
 * or change currency/commercial policy. The Asia/outside-Asia price and
 * display currency decision is explicitly deferred.
 */
import Link from 'next/link';
import type { resolveEntitlement } from '@/lib/billing/entitlement';
import type { MarketResolution } from '@/lib/billing/market';
import {
  formatDoorKnockerPrice,
  type DoorKnockerPackage,
} from '@/lib/door-knocker/pricing';
import type { NexUser } from '@/lib/types';
import { CTAPillLink, CTAPillButton, ShieldCheckGlyph } from '@/components/ui/CTAPill';
import { SectionCard } from '@/components/ui/SectionCard';

type Entitlement = Awaited<ReturnType<typeof resolveEntitlement>>;

interface Props {
  me: NexUser;
  isGuest: boolean;
  entitlement: Entitlement | null;
  market: MarketResolution | null;
  packages: readonly DoorKnockerPackage[];
  /**
   * When provided, the "Claim my NEX ID" CTA rendered for guest callers
   * uses this click handler instead of navigating to `/claim`. The
   * in-container MenuPage uses this so a guest tapping Claim from the
   * packages overlay transitions to the claim overlay rather than
   * leaving the chassis.
   */
  onRequestClaim?: () => void;
  /**
   * Hides the mobile-only in-frame heading. The standalone page already
   * renders a tinted-black header card above the `PhoneFrame` on
   * desktop plus its own h1 inside the frame on mobile. The in-container
   * variant provides its own back-bar heading via `MenuPage`, so this
   * flag lets the embedder suppress the default h1.
   */
  hideTitle?: boolean;
}

export default function PackagesBody({
  me,
  isGuest,
  entitlement,
  market,
  packages,
  onRequestClaim,
  hideTitle = false,
}: Props) {
  // Guest surface: the standalone /packages route redirects guests to
  // /claim (so this path is reached only from in-container callers —
  // landing preview chassis, in-app burger-menu Packages entry). We
  // render the real catalogue + a Claim banner at the top so a guest
  // can review what's on offer before deciding to claim. Door Knocker
  // tiers, Shop upgrade and Translator add-on are public catalogue
  // data; current-package status and billing-market pricing require a
  // claimed identity and are deliberately gated below.
  if (isGuest) {
    return (
      <div className="px-5 py-8 sm:pt-10">
        {!hideTitle && (
          <h1 className="text-2xl font-bold sm:hidden">Packages</h1>
        )}
        <div className="mt-4">
          <SectionCard title="Claim your NEX ID to activate packages">
            <p className="text-sm text-ink-700 px-1">
              Signed in as <span className="font-mono">{me.nexId}</span>.
              Packages are scoped to a claimed NEX identity. Review the
              catalogue below, then claim your NEX ID to activate a
              package on this account.
            </p>
            {onRequestClaim ? (
              <CTAPillButton
                onClick={onRequestClaim}
                icon={<ShieldCheckGlyph />}
                className="mt-1 w-full"
                compact
              >
                Claim my NEX ID
              </CTAPillButton>
            ) : (
              <CTAPillLink
                href="/claim?return=/packages"
                icon={<ShieldCheckGlyph />}
                className="mt-1 w-full"
                compact
              >
                Claim my NEX ID
              </CTAPillLink>
            )}
          </SectionCard>
        </div>

        {/* Auto-translate add-on — catalogue view (price from the
            central catalogue; activation disabled for guests). */}
        <section className="mt-8">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
            Auto-translate add-on
          </h2>
          <p className="mt-1 text-xs text-ink-400">
            Two-way auto-translation on every chat. Activation requires
            a claimed NEX ID.
          </p>
          <div className="mt-3 rounded-xl border border-ink-100 p-4">
            <div className="flex items-baseline justify-between">
              <h3 className="font-semibold">Auto-translate</h3>
              <div>
                <span className="text-2xl font-bold">£2.99</span>
                <span className="text-xs text-ink-400"> / month</span>
              </div>
            </div>
            <p className="mt-1 text-sm text-ink-400">
              One flat rate. Secure payment via the NEX universal Stripe checkout.
            </p>
            <button
              type="button"
              disabled
              aria-disabled="true"
              className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-ink-100 text-ink-400 py-2 text-sm font-medium cursor-not-allowed"
            >
              Claim your NEX ID to subscribe
            </button>
          </div>
        </section>

        {/* Door Knocker — catalogue view (same tiers the claimed
            surface shows; purchase remains disabled per the Door
            Knocker owner-directive availability flag). */}
        <section className="mt-10">
          <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
            Door Knocker — NEX-run introductions
          </h2>
          <p className="mt-1 text-xs text-ink-400">
            Have NEX knock 100, 200 or 300 doors for your shop. Every
            door that opens is a direct chat line into your NEX
            destination. Prices are development placeholders — no
            live charges are taken.
          </p>
          <DoorKnockerPackagesSection packages={packages} />
        </section>

        <p className="mt-8 text-[11px] text-ink-400 leading-relaxed">
          <strong>Dev-build notice:</strong> billing is <strong>not live</strong>.
          No charges are taken. The approved billing-country list and
          regional prices are tracked as open owner decisions, not
          settled by this page.
        </p>
      </div>
    );
  }

  // Claimed surface: identical markup to the prior inline implementation
  // in `src/app/packages/page.tsx`. The server has already resolved
  // entitlement + market, so no runtime data access happens here.
  return (
    <div className="px-5 py-8 sm:pt-10">
      {!hideTitle && (
        <h1 className="text-2xl font-bold sm:hidden">Packages</h1>
      )}
      <p className="mt-2 text-sm text-ink-400 sm:mt-0">
        Your current NEX package and the optional add-ons available
        on this account. Prices are development placeholders — no
        live charges are taken.
      </p>

      {/* Current package */}
      <section className="mt-8">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
          Your current package
        </h2>
        <div className="mt-3 rounded-xl border border-ink-100 p-4">
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold">Free NEX</h3>
            <span className="text-xs text-ink-400">Included</span>
          </div>
          <p className="mt-1 text-sm text-ink-400">
            Signed in as <span className="font-mono">{me.nexId}</span>.
          </p>
          {entitlement && (
            <ul className="mt-3 text-sm text-ink-700 list-disc pl-5 space-y-1">
              <li>
                Up to {entitlement.plan.productAllowance} published products
                in your shop.
              </li>
              <li>All personal NEX chat and destination features.</li>
            </ul>
          )}
          <p className="mt-3 text-[11px] text-ink-400 leading-relaxed">
            Entitlement shown is provisional. Paid shop activation is not
            available in this build — every account runs on the Free
            package regardless of any earlier dev-only subscription
            intent.
          </p>
        </div>
      </section>

      {/* Shop upgrade (market-aware) */}
      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
          Upgrade your shop
        </h2>
        {market && <ShopUpgradeCard market={market} />}
      </section>

      {/* Translator add-on */}
      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
          Auto-translate add-on
        </h2>
        <p className="mt-1 text-xs text-ink-400">
          Two-way auto-translation on every chat. Entitlement is tied
          to your NEX account.
        </p>
        <div className="mt-3 rounded-xl border border-ink-100 p-4">
          <div className="flex items-baseline justify-between">
            <h3 className="font-semibold">Auto-translate</h3>
            <div>
              <span className="text-2xl font-bold">£2.99</span>
              <span className="text-xs text-ink-400"> / month</span>
            </div>
          </div>
          <p className="mt-1 text-sm text-ink-400">
            One flat rate. Secure payment via the NEX universal Stripe checkout.
          </p>
          <Link
            href="/checkout/translator_monthly?return=/packages"
            className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-brand-500 text-white py-2 text-sm font-medium hover:bg-brand-600"
          >
            Subscribe to Auto-translate
          </Link>
        </div>
      </section>

      {/* Door Knocker */}
      <section className="mt-10">
        <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-ink-700">
          Door Knocker — NEX-run introductions
        </h2>
        <p className="mt-1 text-xs text-ink-400">
          Have NEX knock 100, 200 or 300 doors for your shop. Every
          door that opens is a direct chat line into your NEX
          destination. Stripe payment integration pending.
        </p>
        <DoorKnockerPackagesSection packages={packages} />
      </section>

      <p className="mt-8 text-[11px] text-ink-400 leading-relaxed">
        <strong>Dev-build notice:</strong> billing is <strong>not live</strong>.
        No charges are taken without separate owner approval. The
        approved billing-country list and regional prices are tracked
        as open owner decisions, not settled by this page.
      </p>
    </div>
  );
}

function DoorKnockerPackagesSection({
  packages,
}: {
  packages: readonly DoorKnockerPackage[];
}) {
  return (
    <div className="mt-3 space-y-3">
      {packages.map((pkg) => (
        <Link
          key={pkg.id}
          href={`/checkout/door-knocker?package=${pkg.id}`}
          className="group flex gap-3 rounded-xl border border-ink-100 p-3 bg-white hover:border-brand-500/50 hover:shadow-[0_12px_30px_-20px_rgba(10,11,16,0.35)] transition"
        >
          <img
            src={pkg.imageSrc}
            alt=""
            aria-hidden="true"
            className="w-16 h-16 rounded-lg object-cover shrink-0 border border-ink-100"
            loading="lazy"
            decoding="async"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <div className="font-semibold text-ink-900 truncate">{pkg.name}</div>
              <div className="text-sm font-black text-ink-900 shrink-0">
                {formatDoorKnockerPrice(pkg)}
                <span className="ml-1 text-[9px] uppercase tracking-wider text-ink-400 font-semibold">
                  indicative
                </span>
              </div>
            </div>
            <p className="mt-1 text-[12px] text-ink-700 leading-snug line-clamp-2">
              {pkg.tagline}
            </p>
            <div className="mt-1 text-[11px] text-brand-600 font-semibold group-hover:underline">
              View Door Knocker →
            </div>
          </div>
        </Link>
      ))}
      <p className="text-[11px] text-ink-400 leading-relaxed">
        Prices are indicative placeholders. Purchase and campaign
        activation are disabled until the payment lane is separately
        authorised.
      </p>
    </div>
  );
}

function ShopUpgradeCard({ market }: { market: MarketResolution }) {
  if (market.state === 'resolved') {
    return null;
  }
  return (
    <div className="mt-3 rounded-xl border border-ink-100 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">Shop upgrade</h3>
        <span className="text-xs text-ink-400">Not available yet</span>
      </div>
      <p className="mt-1 text-sm text-ink-400">
        Paid shop activation is not available in this build. The approved
        billing-country list and the matching regional prices are still
        being finalised — until then every shop runs on the Free package.
      </p>
      <button
        type="button"
        disabled
        aria-disabled="true"
        className="mt-3 inline-flex w-full items-center justify-center rounded-md bg-ink-100 text-ink-400 py-2 text-sm font-medium cursor-not-allowed"
      >
        Activation not available yet
      </button>
    </div>
  );
}
