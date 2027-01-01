/**
 * PackagesBody — the inner JSX of the Packages experience, extracted so
 * it can render identically in two places:
 *   1. The standalone `/packages` route (`src/app/(chassis)/packages/page.tsx`),
 *      where the page provides the wallpaper + identity-bar header.
 *   2. The in-container MenuPage overlay in `PersonalDestination.tsx`,
 *      where the chassis + back-bar are already provided by the
 *      surrounding container (passes `hideTitle`).
 *
 * The component is purely presentational — all data is resolved on the
 * server (either by the `/packages` page or by `loadMenuPackages()`)
 * and passed in as props. No data fetching, no session reading.
 *
 * Visual language (owner directive 2026-12-29 flow pass): every package
 * card wears the NEX Directory tile language — black gradient fill,
 * orange brand-500 rim, orange glow shadow, black icon tile with orange
 * ring + orange glyph. Section headings sit transparent on the parent
 * wallpaper; no cream containers; package tiles sit directly on the
 * background image.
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
   * Hides the mobile-only in-frame heading. The standalone `/packages`
   * page carries its own identity-bar header; the in-container variant
   * provides its own back-bar heading via `MenuPage`.
   */
  hideTitle?: boolean;
}

// ---------------------------------------------------------------------------
// Shared tile primitive — the dark Directory card body. Every package
// card on this page is one of these, so the whole surface reads as one
// visual system.
// ---------------------------------------------------------------------------
const DIRECTORY_TILE_BASE =
  'rounded-2xl border-2 border-brand-500/80 ' +
  'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
  'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)]';

// Transparent wallpaper-friendly section heading. Uses brand-600 on the
// stone-coloured ink of NexWelcome so the text pops on the wallpaper
// without needing its own container.
function SectionHeading({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="px-1 pt-2 pb-1 text-[11px] font-black uppercase tracking-wider text-brand-600 drop-shadow-[0_1px_1px_rgba(255,255,255,0.6)]">
      {children}
    </h2>
  );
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
  // can review what's on offer before deciding to claim.
  if (isGuest) {
    return (
      <main className="flex-1 flex flex-col gap-3 px-4 pb-6">
        {!hideTitle && (
          <h1 className="sr-only sm:not-sr-only text-2xl font-bold text-ink-900 sm:hidden">Packages</h1>
        )}

        <SectionHeading>Claim your NEX ID to activate packages</SectionHeading>
        <div className={`${DIRECTORY_TILE_BASE} p-4 flex flex-col gap-3`}>
          <p className="text-sm text-ink-200 leading-snug">
            Signed in as <span className="font-mono text-white">{me.nexId}</span>.
            Packages are scoped to a claimed NEX identity. Review the
            catalogue below, then claim your NEX ID to activate a package
            on this account.
          </p>
          {onRequestClaim ? (
            <CTAPillButton
              onClick={onRequestClaim}
              icon={<ShieldCheckGlyph />}
              className="w-full"
              compact
            >
              Claim my NEX ID
            </CTAPillButton>
          ) : (
            <CTAPillLink
              href="/claim?return=/packages"
              icon={<ShieldCheckGlyph />}
              className="w-full"
              compact
            >
              Claim my NEX ID
            </CTAPillLink>
          )}
        </div>

        <SectionHeading>Auto-translate add-on</SectionHeading>
        <TranslatorCard variant="guest" />

        <SectionHeading>Door Knocker — NEX-run introductions</SectionHeading>
        <DoorKnockerPackagesSection packages={packages} />

        <DevNotice />
      </main>
    );
  }

  // Claimed surface.
  return (
    <main className="flex-1 flex flex-col gap-3 px-4 pb-6">
      {!hideTitle && (
        <h1 className="sr-only sm:not-sr-only text-2xl font-bold text-ink-900 sm:hidden">Packages</h1>
      )}

      {/* Current package */}
      <SectionHeading>Your current package</SectionHeading>
      <div className={`${DIRECTORY_TILE_BASE} p-4`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              aria-hidden
              className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
            >
              <SparkleIcon />
            </span>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white truncate">Free NEX</div>
              <div className="text-[11px] text-ink-300 truncate">
                Signed in as <span className="font-mono">{me.nexId}</span>
              </div>
            </div>
          </div>
          <span className="shrink-0 rounded-full border border-brand-500/60 bg-brand-500/15 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-brand-300">
            Included
          </span>
        </div>
        {entitlement && (
          <ul className="mt-3 text-[12px] text-ink-200 leading-relaxed space-y-1 pl-5 list-disc marker:text-brand-500">
            <li>
              Up to {entitlement.plan.productAllowance} published products in your shop.
            </li>
            <li>All personal NEX chat and destination features.</li>
          </ul>
        )}
        <p className="mt-3 text-[11px] text-ink-400 leading-relaxed">
          Entitlement shown is provisional. Paid shop activation is not
          available in this build — every account runs on the Free
          package regardless of any earlier dev-only subscription intent.
        </p>
      </div>

      {/* Shop upgrade (market-aware). Renders only when the market is
          unresolved; the resolver still returns null when a live market
          has been settled so this is intentionally hidden post-launch. */}
      {market && market.state !== 'resolved' && (
        <>
          <SectionHeading>Upgrade your shop</SectionHeading>
          <ShopUpgradeCard />
        </>
      )}

      {/* Translator add-on */}
      <SectionHeading>Auto-translate add-on</SectionHeading>
      <TranslatorCard variant="claimed" />

      {/* Door Knocker */}
      <SectionHeading>Door Knocker — NEX-run introductions</SectionHeading>
      <p className="px-1 text-[11px] text-ink-500 leading-snug -mt-1">
        Have NEX knock 100, 200 or 300 doors for your shop. Every door
        that opens is a direct chat line into your NEX destination.
        Stripe payment integration pending.
      </p>
      <DoorKnockerPackagesSection packages={packages} />

      <DevNotice />
    </main>
  );
}

// ---------------------------------------------------------------------------
// TranslatorCard — the Auto-translate add-on tile in Directory
// language. Two variants: `guest` renders the "claim first" disabled
// button; `claimed` renders the real checkout link.
// ---------------------------------------------------------------------------
function TranslatorCard({ variant }: { variant: 'guest' | 'claimed' }) {
  return (
    <div className={`${DIRECTORY_TILE_BASE} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden
            className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
          >
            <GlobeIcon />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Auto-translate</div>
            <div className="text-[11px] text-ink-300">
              Two-way translation on every chat.
            </div>
          </div>
        </div>
        <div className="text-right shrink-0">
          <div className="text-xl font-black text-brand-400 leading-none drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]">
            £2.99
          </div>
          <div className="text-[10px] uppercase tracking-wider text-ink-400 mt-0.5">
            per month
          </div>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-ink-400 leading-relaxed">
        One flat rate. Secure payment via the NEX universal Stripe
        checkout.
      </p>
      {variant === 'claimed' ? (
        <Link
          href="/checkout/translator_monthly?return=/packages"
          className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-gradient-to-b from-amber-300 via-brand-500 to-brand-600 text-white py-2.5 text-sm font-bold shadow-[inset_0_1px_0_rgba(255,255,255,0.55),0_4px_12px_rgba(255,114,0,0.35)] hover:from-amber-200 active:translate-y-px transition"
        >
          Subscribe to Auto-translate
        </Link>
      ) : (
        <button
          type="button"
          disabled
          aria-disabled="true"
          className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-black/50 ring-1 ring-brand-500/30 text-ink-400 py-2.5 text-sm font-medium cursor-not-allowed"
        >
          Claim your NEX ID to subscribe
        </button>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// ShopUpgradeCard — gated / dev-locked placeholder in Directory
// language. Rendered only while the billing market is unresolved.
// ---------------------------------------------------------------------------
function ShopUpgradeCard() {
  return (
    <div className={`${DIRECTORY_TILE_BASE} p-4`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            aria-hidden
            className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
          >
            <StorefrontIcon />
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-white">Shop upgrade</div>
            <div className="text-[11px] text-ink-300">
              Expand your product allowance and unlock premium shop capabilities.
            </div>
          </div>
        </div>
        <span className="shrink-0 rounded-full border border-ink-400/50 bg-ink-800/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-300">
          Not yet
        </span>
      </div>
      <p className="mt-3 text-[11px] text-ink-400 leading-relaxed">
        Paid shop activation is not available in this build. The
        approved billing-country list and the matching regional prices
        are still being finalised — until then every shop runs on the
        Free package.
      </p>
      <button
        type="button"
        disabled
        aria-disabled="true"
        className="mt-3 inline-flex w-full items-center justify-center rounded-xl bg-black/50 ring-1 ring-brand-500/30 text-ink-400 py-2.5 text-sm font-medium cursor-not-allowed"
      >
        Activation not available yet
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DoorKnockerPackagesSection — the three tiered Door Knocker cards
// each as a dark Directory tile with the pack's thumbnail on the left.
// Entire tile is a Link straight into the checkout flow (payment lane
// remains disabled upstream per owner directive).
// ---------------------------------------------------------------------------
function DoorKnockerPackagesSection({
  packages,
}: {
  packages: readonly DoorKnockerPackage[];
}) {
  return (
    <div className="flex flex-col gap-2">
      {packages.map((pkg) => (
        <Link
          key={pkg.id}
          href={`/checkout/door-knocker?package=${pkg.id}`}
          className={
            `group ${DIRECTORY_TILE_BASE} p-3 flex gap-3 items-center ` +
            'transition active:translate-y-px ' +
            'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)]'
          }
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={pkg.imageSrc}
            alt=""
            aria-hidden="true"
            className="w-14 h-14 rounded-xl object-cover shrink-0 ring-1 ring-brand-500/40"
            loading="lazy"
            decoding="async"
          />
          <div className="flex-1 min-w-0">
            <div className="flex items-baseline justify-between gap-2">
              <div className="text-sm font-semibold text-white truncate">
                {pkg.name}
              </div>
              <div className="text-sm font-black text-brand-400 shrink-0 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]">
                {formatDoorKnockerPrice(pkg)}
              </div>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-300 leading-snug line-clamp-2">
              {pkg.tagline}
            </p>
            <div className="mt-1 flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-brand-400">
              View Door Knocker
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M9 18l6-6-6-6" />
              </svg>
              <span className="ml-auto text-ink-500 normal-case tracking-normal font-normal">
                indicative price
              </span>
            </div>
          </div>
        </Link>
      ))}
      <p className="px-1 text-[11px] text-ink-500 leading-relaxed">
        Prices are indicative placeholders. Purchase and campaign
        activation are disabled until the payment lane is separately
        authorised.
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// DevNotice — small footnote at the bottom of the page in both guest
// and claimed branches. Readable on wallpaper without its own
// container.
// ---------------------------------------------------------------------------
function DevNotice() {
  return (
    <p className="px-1 pt-2 text-[11px] text-ink-500 leading-relaxed">
      <strong className="text-ink-700">Dev-build notice:</strong> billing
      is <strong className="text-ink-700">not live</strong>. No charges
      are taken. The approved billing-country list and regional prices
      are tracked as open owner decisions, not settled by this page.
    </p>
  );
}

// ---------------------------------------------------------------------------
// Inline SVG glyphs — kept local; same vocabulary as the Settings hub.
// ---------------------------------------------------------------------------
function SparkleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1" />
      <circle cx="12" cy="12" r="2.5" />
    </svg>
  );
}
function GlobeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}
function StorefrontIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9l1-5h16l1 5" />
      <path d="M4 9v11h16V9" />
      <path d="M9 20v-6h6v6" />
    </svg>
  );
}
