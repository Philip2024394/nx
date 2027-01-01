/**
 * /packages — single public hub for shop activation and the translator
 * add-on.
 *
 * Scope boundary (owner-sealed 2026-12-19): this page only COMPOSES
 * the two existing flows. It does NOT introduce new pricing tiers,
 * change SHOP_PLANS, change /api/subscribe commercial policy, add live
 * billing, or change currency/commercial policy. The Asia/outside-Asia
 * price and display currency decision is explicitly deferred.
 *
 * W-UI pass (owner-authorised 2026-12-19):
 *   - Guests are redirected to /claim?return=/packages. ClaimForm
 *     honours the `return` query parameter: on successful claim the
 *     browser is sent to the validated return path (here: `/packages`)
 *     rather than the default `/${slug}` destination. Validation of the
 *     `return` value is server-side via `toSafeLocalPath` (see
 *     src/lib/safe-redirect.ts) — any hostile value is dropped to null
 *     and the default destination is used instead.
 *   - Claimed users see their actual current package. The entitlement
 *     resolver is explicitly provisional (see
 *     src/lib/billing/entitlement.ts) — until CC-W3-1 is resolved, every
 *     claimed user is treated as Free, regardless of any stored
 *     `billingActive` flag.
 *   - The Shop upgrade card surfaces the `unresolved` market state
 *     honestly. It does NOT present a working activation flow while the
 *     server will reject activation attempts.
 *   - Auto-translate stays as a local browser preference (localStorage
 *     key `nex:translator-active`) — its card is always shown; the page
 *     does NOT gate it on any entitlement.
 *
 * Layout policy (owner directive 2026-12-29, Option A + flow pass):
 *   - The iPhone chassis is owned by the shared (chassis) route-group
 *     layout. This page no longer wraps in its own <main> — the chassis
 *     layout already provides it.
 *   - The desktop-only tinted-black header card above the frame has
 *     been retired per the owner directive "remove background container
 *     so packages are sitting on the background image". The page body
 *     itself carries the NEX wallpaper + identity-bar header so the
 *     package tiles sit directly on the wallpaper.
 *
 * Component split (owner-authorised 2026-12-19 container extension):
 * the body of this page is extracted to `src/components/PackagesBody.tsx`
 * so the in-container MenuPage overlay inside `PersonalDestination`
 * renders the same JSX without duplicating business logic. This file
 * remains the authoritative route for deep-links, bookmarks and SEO.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PackagesBody from '@/components/PackagesBody';
import { resolveEntitlement } from '@/lib/billing/entitlement';
import { resolveBillingMarket } from '@/lib/billing/market';
import { listDoorKnockerPackages } from '@/lib/door-knocker/pricing';

export const dynamic = 'force-dynamic';

export default async function PackagesPage() {
  const me = await getOrCreateVisitor();
  if (me.state === 'guest') {
    redirect('/claim?return=/packages');
  }

  const entitlement = await resolveEntitlement(me);
  const market = await resolveBillingMarket(me);
  const packages = listDoorKnockerPackages();

  return (
    <div
      className="min-h-[760px] flex flex-col bg-cover bg-center bg-no-repeat"
      style={{ backgroundImage: "url('/nex-wallpaper-phone.png?v=2')" }}
      data-nex-packages="root"
    >
      {/* Identity bar — same rhythm as NexWelcome / Chat settings:
          title + tagline on the left, current-tier pill on the right. */}
      <header
        className="flex items-center justify-between px-5 pt-6 pb-4"
        data-nex-packages="identity"
      >
        <div className="leading-tight">
          <h1 className="text-ink-900 font-black text-base tracking-tight m-0">
            Packages
          </h1>
          <div className="text-[11px] text-ink-500">
            Your NEX plan and available add-ons.
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-800 bg-gradient-to-b from-gray-100 via-gray-300 to-gray-400 border border-gray-400 rounded-full px-2.5 py-1 shadow-[inset_0_1px_0_rgba(255,255,255,0.6),0_1px_2px_rgba(0,0,0,0.15)]"
          aria-label="Your current NEX package"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="9" />
            <path d="M8.5 12.5 11 15l5-6" />
          </svg>
          Free NEX
        </span>
      </header>

      <PackagesBody
        me={me}
        isGuest={false}
        entitlement={entitlement}
        market={market}
        packages={packages}
        hideTitle
      />
    </div>
  );
}
