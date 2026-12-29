/**
 * /checkout/door-knocker — Door Knocker configuration + preview.
 *
 * Owner-authorised 2026-12-19 (public-facing batch):
 *   - Guests → redirected through /claim?return=/checkout/door-knocker
 *     so first-time visitors can arrive via a link and still reach the
 *     page after claiming.
 *   - Claimed shop owners see the full configuration form: three
 *     package tiers, country selector (Indonesia only enabled), and
 *     an optional "campaign notes" textarea where they can jot down
 *     their goals. The form state is CLIENT-LOCAL — nothing is
 *     persisted server-side in this build.
 *   - The purchase CTA is disabled at the semantic level. Clicking
 *     "Buy" is a no-op in the UI; a direct API attempt to the backing
 *     endpoint returns 503 payment_lane_not_live (see
 *     /api/door-knocker/entitlement/route.ts).
 *   - No simulated purchase, no entitlement creation, no 72h clock.
 *
 * `from=activation` is accepted as a query-string hint so the page
 * can soften its header copy for first-time claimants arriving from
 * the post-claim activation surface; the hint is READ-ONLY and does
 * NOT alter any security gate.
 *
 * Preserved invariants:
 *   - Same-origin + rate-limit gate is on the API route, not on this
 *     RSC. The page itself never mutates state.
 *   - The `?return=` sanitisation on /claim is the existing
 *     toSafeLocalPath, unchanged by this batch.
 */
import Link from 'next/link';
import { redirect } from 'next/navigation';
import PhoneFrame from '@/components/PhoneFrame';
import { getOrCreateVisitor } from '@/lib/session/session';
import { listDoorKnockerPackages } from '@/lib/door-knocker/pricing';
import { COUNTRIES, flagEmoji } from '@/lib/countries';
import { DOOR_KNOCKER_SUPPORTED_COUNTRIES } from '@/lib/door-knocker/countries';
import DoorKnockerConfigureForm from './_form';

export const dynamic = 'force-dynamic';

// Layout policy (owner directive, sealed): on desktop this page
// renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
// chassis is dropped.

interface Props {
  searchParams: Promise<{ from?: string; package?: string }>;
}

export default async function DoorKnockerCheckoutPage({ searchParams }: Props) {
  const sp = await searchParams;
  const fromActivation = sp.from === 'activation';
  const preselectedId = sp.package ?? null;

  const me = await getOrCreateVisitor();
  if (me.state === 'guest') {
    redirect('/claim?return=/checkout/door-knocker');
  }

  const packages = listDoorKnockerPackages();

  // Country list is the full 61-country table from src/lib/countries.
  // The form disables every row not in the Door Knocker whitelist so
  // the owner can see what's coming without being able to select it.
  const supported = new Set<string>(DOOR_KNOCKER_SUPPORTED_COUNTRIES);
  const countryOptions = COUNTRIES.map((c) => ({
    code: c.code,
    name: c.name,
    flag: flagEmoji(c.code),
    enabled: supported.has(c.code),
  }));

  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Door Knocker checkout — mobile preview">
      <div className="px-5 py-10">
        {/* ── Header ───────────────────────────────────────────── */}
        <header className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 text-[11px] font-bold uppercase tracking-[0.18em]">
            NEX · Door Knocker
          </div>
          <h1 className="hero-shade mt-4 text-4xl sm:text-5xl font-black tracking-tight text-ink-900 leading-[1.05]">
            Configure your Door Knocker campaign
          </h1>
          {fromActivation ? (
            <p className="mt-4 text-[15px] text-ink-700 leading-relaxed">
              Welcome — pick a package to see how a campaign would run
              for your shop. You can revisit this screen any time from{' '}
              <Link href="/packages" className="underline underline-offset-4 decoration-ink-200 hover:decoration-brand-500 hover:text-brand-600">
                /packages
              </Link>
              .
            </p>
          ) : (
            <p className="mt-4 text-[15px] text-ink-700 leading-relaxed">
              Explore the three Door Knocker tiers, pick a target
              market, and jot down what a campaign would look like for
              your shop. Nothing is purchased or activated from this
              screen.
            </p>
          )}
          <p className="mt-3 text-[12px] text-ink-400 leading-relaxed">
            Signed in as <span className="font-mono text-ink-700">{me.nexId}</span>.
            Prices shown are <strong>indicative placeholders</strong> — purchase is
            disabled until the payment lane is separately authorised.
          </p>
        </header>

        {/* ── Service explainer ─────────────────────────────────── */}
        <section className="mt-10 rounded-2xl border border-ink-100 bg-white p-6 shadow-soft">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-brand-600">
            How Door Knocker works
          </h2>
          <div className="mt-4 grid gap-5 text-[14px] text-ink-700 leading-relaxed">
            <div>
              <div className="w-8 h-8 rounded-lg bg-brand-500 text-white grid place-items-center text-sm font-black">1</div>
              <h3 className="mt-3 font-bold text-ink-900">Brief the campaign</h3>
              <p className="mt-1.5 text-ink-700">
                Pick a tier, confirm your target country, and share
                what you want the campaign to achieve. The NEX team
                takes it from there.
              </p>
            </div>
            <div>
              <div className="w-8 h-8 rounded-lg bg-brand-500 text-white grid place-items-center text-sm font-black">2</div>
              <h3 className="mt-3 font-bold text-ink-900">NEX knocks the doors</h3>
              <p className="mt-1.5 text-ink-700">
                We knock 100 / 200 / 300 doors depending on your tier.
                Every opened door is a direct chat line into your NEX
                destination — straight through to you.
              </p>
            </div>
            <div>
              <div className="w-8 h-8 rounded-lg bg-brand-500 text-white grid place-items-center text-sm font-black">3</div>
              <h3 className="mt-3 font-bold text-ink-900">Completion within 72 hours</h3>
              <p className="mt-1.5 text-ink-700">
                Once payment and formal campaign acceptance are both
                in place, the campaign completes within <strong>72
                hours</strong> of that acceptance.
              </p>
            </div>
          </div>
          <p className="mt-5 text-[12px] text-ink-400 leading-relaxed">
            Door Knocker is an introduction service. We promise the
            door opens; we don&apos;t promise every person wants to
            chat. The ones who do get full shop access and direct chat
            with you. The 72-hour completion clock starts only after
            both payment and your acceptance of the campaign brief are
            recorded.
          </p>
        </section>

        {/* ── Configuration form ────────────────────────────────── */}
        <section className="mt-10">
          <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-brand-600">
            Choose your package
          </h2>
          <DoorKnockerConfigureForm
            packages={packages}
            countries={countryOptions}
            preselectedId={preselectedId}
          />
        </section>

        {/* ── Footnote ──────────────────────────────────────────── */}
        <aside className="mt-10 rounded-xl border border-ink-100 bg-ink-50 p-5 text-[12px] text-ink-700 leading-relaxed">
          <strong className="text-ink-900">Dev-build notice:</strong> the
          Door Knocker payment lane is not live. Submitting the form on
          this page does not create a purchase, an entitlement or a
          campaign record. A direct API call to the purchase endpoint
          returns <code className="font-mono text-ink-900">503 payment_lane_not_live</code>.
          Live purchase requires separate owner authorisation of the
          payment integration.
        </aside>

        <div className="mt-10">
          <Link
            href="/packages"
            className="text-[13px] text-ink-700 hover:text-brand-600 underline underline-offset-4 decoration-ink-200 hover:decoration-brand-500"
          >
            ← Back to packages
          </Link>
        </div>
      </div>
      </PhoneFrame>
    </main>
  );
}
