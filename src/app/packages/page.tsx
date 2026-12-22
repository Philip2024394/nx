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
 * Layout policy (owner directive 2026-12-19): on desktop the page is
 * framed inside an iPhone chassis with a tinted-black header card
 * above it (signals "mobile destination previewed on a laptop"). On
 * mobile the chassis is dropped and the page renders full-width — a
 * phone user already IS inside a phone.
 *
 * Component split (owner-authorised 2026-12-19 container extension):
 * the body of this page is extracted to `src/components/PackagesBody.tsx`
 * so the in-container MenuPage overlay inside `PersonalDestination`
 * renders the same JSX without duplicating business logic. This file
 * remains the authoritative route for deep-links, bookmarks and SEO.
 */
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import PhoneFrame from '@/components/PhoneFrame';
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
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      {/* sr-only h1 for mobile — the visible h1 below sits inside
          `hidden sm:block` and so is unavailable on mobile viewports.
          This gives page-has-heading-one a target on every width. */}
      <h1 className="sr-only sm:hidden">Choose your package</h1>
      {/*
       * Desktop-only header card above the iPhone frame. Owner
       * directive 2026-12-19: desktop should carry a header text +
       * tinted-black container around it, so the page reads as a
       * framed preview rather than a floating phone-mock. Hidden on
       * mobile (< sm) because the page title still lives inside the
       * frame content for the mobile layout.
       */}
      <div className="hidden sm:block pt-10">
        <div className="mx-auto w-[380px]">
          <div className="rounded-2xl border border-ink-900/15 bg-ink-900/[0.04] px-5 py-4">
            <div className="text-[11px] uppercase tracking-[0.18em] font-bold text-ink-800/80">
              NEX · Packages
            </div>
            <h1 className="mt-1 text-2xl font-black tracking-tight text-ink-900">
              Choose your package
            </h1>
            <p className="mt-1.5 text-[13px] leading-relaxed text-ink-800">
              Previewed in the mobile frame below. Activation and
              add-on prices shown are development placeholders — no
              live charges are taken.
            </p>
          </div>
        </div>
      </div>

      <PhoneFrame ariaLabel="Packages — mobile preview">
        <PackagesBody
          me={me}
          isGuest={false}
          entitlement={entitlement}
          market={market}
          packages={packages}
        />
      </PhoneFrame>
    </main>
  );
}
