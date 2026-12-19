/**
 * /door-knocker — public packages landing.
 *
 * Reached from the landing-page "View Door Knocker packages" CTA.
 * Public (no claim gate) so a visitor can read the full offer story
 * before signing in. Three tall tinted-black containers show the
 * tiers; each tier's order CTA is "Pay with Stripe" and stays
 * semantically disabled until the payment lane is separately
 * authorised and Stripe keys are configured.
 *
 * Messaging (owner-authorised 2026-12-19):
 *   - Door counts are first-class: Starter 100, Professional 200,
 *     Elite 300.
 *   - What we PROMISE: the door opens. We knock, we introduce the
 *     shop, the door opens and the chat line goes direct to the
 *     owner's NEX destination.
 *   - What we DO NOT promise: that the person behind the door wants
 *     to chat. For those who do, they get direct chat and full shop
 *     access.
 *
 * Secondary "Configure this package" link routes through
 * /checkout/door-knocker (which keeps its own claim gate) so the
 * exploratory marketing and the signed-in configuration flow stay
 * cleanly separated.
 */
import Link from 'next/link';
import {
  DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE,
  formatDoorKnockerPrice,
  listDoorKnockerPackages,
} from '@/lib/door-knocker/pricing';
import ReviewCarousel from '@/components/door-knocker/ReviewCarousel';
import LandingNav from '@/components/landing/LandingNav';
import LandingFooter from '@/components/landing/LandingFooter';

export const dynamic = 'force-dynamic';

/** Per-letter headline for the subtle wave animation. */
function WaveHeadline({ text }: { text: string }) {
  const chars = Array.from(text);
  return (
    <h1 className="mt-4 text-5xl sm:text-6xl font-black tracking-tight leading-[1.02] text-ink-900">
      {chars.map((ch, i) => {
        if (ch === ' ') {
          return (
            <span key={`sp-${i}`} aria-hidden="false" className="inline-block">
              {'\u00A0'}
            </span>
          );
        }
        // Tint every third letter with the brand orange so the colour
        // feels mixed rather than monochrome.
        const orange = i % 3 === 1;
        return (
          <span
            key={`ch-${i}`}
            className="dk-wave-letter inline-block"
            style={{
              animationDelay: `${i * 0.07}s`,
              color: orange ? 'rgb(255 114 0)' : undefined,
            }}
          >
            {ch}
          </span>
        );
      })}
    </h1>
  );
}

export default async function DoorKnockerPackagesPage() {
  const packages = listDoorKnockerPackages();

  return (
    <>
      <LandingNav />
      <main className="min-h-screen bg-ink-50/50 pt-16">
      {/*
       * Scoped stylesheet for the subtle wave animation. The animation
       * is a 6px vertical bob per letter with staggered delays, giving
       * a gentle wave across the headline without pulling focus.
       * Respects prefers-reduced-motion by nulling the transform.
       */}
      <style>{`
        @keyframes dkWave {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-6px); }
        }
        .dk-wave-letter {
          animation: dkWave 2.6s ease-in-out infinite;
          will-change: transform;
        }
        @media (prefers-reduced-motion: reduce) {
          .dk-wave-letter { animation: none !important; }
        }
      `}</style>

      <div className="max-w-5xl mx-auto px-5 sm:px-8 py-10 sm:py-16">
        {/* ── Header (no shade, wave animation, mixed orange) ──── */}
        <header className="max-w-3xl">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-brand-500/10 text-brand-600 text-[11px] font-bold uppercase tracking-[0.18em]">
            NEX · Door Knocker
          </div>
          <WaveHeadline text={"Let's knock doors."} />
          <p className="mt-5 text-[16px] sm:text-[17px] text-ink-700 leading-relaxed">
            Pick a package. NEX knocks the doors. We promise each door
            opens — a direct chat line into your NEX destination. We
            don&apos;t promise every person behind the door wants to
            chat. The ones who do get full shop access and direct
            conversation with you.
          </p>
        </header>

        {/* ── Three tall tinted-black containers ─────────────── */}
        <section className="mt-10 flex flex-col gap-5">
          {packages.map((pkg) => {
            const highlight = pkg.id === 'professional';
            return (
              <article
                key={pkg.id}
                className={
                  'relative flex flex-col sm:flex-row gap-6 rounded-2xl p-6 sm:p-8 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.55)] text-ink-50 overflow-hidden transition ' +
                  (highlight
                    ? 'bg-gradient-to-br from-ink-900 via-ink-900 to-[rgba(255,114,0,0.18)] ring-1 ring-brand-500/60'
                    : 'bg-gradient-to-br from-ink-900 via-ink-900 to-[rgba(255,114,0,0.08)] ring-1 ring-white/10')
                }
              >
                {/* Decorative orange glow in the corner for the mixed feel */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute -top-16 -right-16 w-56 h-56 rounded-full bg-brand-500/25 blur-3xl"
                />

                {highlight && (
                  <div className="absolute top-4 right-4 z-10 px-2.5 py-1 rounded-full bg-brand-500 text-white text-[10px] font-bold uppercase tracking-wider shadow">
                    Most popular
                  </div>
                )}

                <div className="relative shrink-0">
                  <img
                    src={pkg.imageSrc}
                    alt={pkg.imageAlt}
                    className="w-full sm:w-56 h-56 sm:h-auto rounded-xl object-cover border border-white/10 ring-1 ring-brand-500/30"
                    loading="lazy"
                    decoding="async"
                  />
                  <div className="absolute -bottom-3 -left-3 rounded-full bg-brand-500 text-white text-[11px] font-black uppercase tracking-wider px-3 py-1 shadow-[0_8px_24px_-8px_rgba(255,114,0,0.9)]">
                    {pkg.knocks} knocks
                  </div>
                </div>

                <div className="relative flex-1 min-w-0 flex flex-col">
                  <div className="flex items-baseline justify-between gap-3">
                    <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
                      {pkg.name}
                    </h2>
                    <div className="text-right shrink-0">
                      <div className="text-2xl sm:text-3xl font-black text-brand-500">
                        {formatDoorKnockerPrice(pkg)}
                      </div>
                      <div className="text-[10px] uppercase tracking-wider text-ink-50/60 font-semibold">
                        Indicative · non-binding
                      </div>
                    </div>
                  </div>

                  <p className="mt-2 text-[14px] text-ink-50/85 leading-relaxed">
                    {pkg.tagline}
                  </p>

                  <ul className="mt-4 space-y-2 text-[13px] text-ink-50/85">
                    {pkg.inclusions.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          aria-hidden="true"
                          className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0"
                        />
                        <span className="leading-relaxed">{item}</span>
                      </li>
                    ))}
                  </ul>

                  <p className="mt-4 text-[11px] text-ink-50/55 leading-relaxed italic">
                    {pkg.envelope}
                  </p>

                  <div className="mt-5 flex flex-col sm:flex-row gap-2 sm:items-center">
                    <button
                      type="button"
                      disabled
                      aria-disabled="true"
                      title="Stripe integration awaiting owner authorisation"
                      className="inline-flex items-center justify-center gap-2 rounded-md bg-brand-500/90 text-white py-2.5 px-5 text-sm font-bold cursor-not-allowed opacity-70"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <rect x="2" y="5" width="20" height="14" rx="2"/>
                        <path d="M2 10h20"/>
                      </svg>
                      {DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE
                        ? 'Pay with Stripe'
                        : 'Pay with Stripe — integration pending'}
                    </button>
                    <Link
                      href={`/checkout/door-knocker?package=${pkg.id}`}
                      className="inline-flex items-center justify-center rounded-md border border-white/25 bg-white/5 text-white hover:bg-white/10 py-2.5 px-5 text-sm font-semibold transition"
                    >
                      Configure this package →
                    </Link>
                  </div>

                  {/* Reviews carousel — moves left, pauses on hover. Seed
                      cards wear an "Illustrative example" pill until a
                      real order-ref-gated submission flow is authorised. */}
                  <ReviewCarousel packageId={pkg.id} />
                </div>
              </article>
            );
          })}
        </section>

        {/* ── Promise / honesty block ───────────────────────────── */}
        <section className="mt-12 grid sm:grid-cols-2 gap-4">
          <div
            className="relative overflow-hidden rounded-2xl border border-brand-500/40 p-6 shadow-soft min-h-[220px] bg-cover bg-center"
            style={{ backgroundImage: "url('/door-knocker/global-doors.png')" }}
          >
            {/* Dark gradient scrim so the headline + body copy stay
                readable regardless of what the backing image shows. */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-ink-900/85 via-ink-900/70 to-[rgba(255,114,0,0.35)]"
            />
            <div className="relative">
              <h3 className="text-sm font-bold uppercase tracking-[0.14em] text-brand-500">
                What we promise
              </h3>
              <p className="mt-3 text-[15px] text-white font-semibold leading-snug">
                The door opens.
              </p>
              <p className="mt-2 text-[13px] text-ink-50/90 leading-relaxed">
                We knock on the number of doors in your package. Every
                door that opens is a direct chat line into your NEX
                destination — no middle layer, no forwarding, no delay.
              </p>
            </div>
          </div>
          <div
            className="relative overflow-hidden rounded-2xl border border-ink-900/40 p-6 shadow-soft min-h-[220px] bg-cover bg-center"
            style={{ backgroundImage: "url('/door-knocker/connected-city.png')" }}
          >
            {/* Dark gradient scrim so the headline + body copy stay
                readable regardless of what the backing image shows. */}
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-br from-ink-900/85 via-ink-900/70 to-[rgba(255,114,0,0.35)]"
            />
            <div className="relative">
              <h3 className="text-sm font-bold uppercase tracking-[0.14em] text-brand-500">
                What we don&apos;t promise
              </h3>
              <p className="mt-3 text-[15px] text-white font-semibold leading-snug">
                That every person wants to chat.
              </p>
              <p className="mt-2 text-[13px] text-ink-50/90 leading-relaxed">
                Some doors open to a hello and close again — that&apos;s
                how introductions work. For the people who do want to
                talk, they get your full shop and direct chat with you.
              </p>
            </div>
          </div>
        </section>

        {/* ── Direct-marketing explainer under the containers ─── */}
        <section className="mt-10 rounded-2xl bg-gradient-to-br from-ink-900 via-ink-900 to-[rgba(255,114,0,0.12)] p-6 sm:p-8 text-ink-50 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.55)]">
          <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-white">
            Direct marketing. <span className="text-brand-500">Simple as that.</span>
          </h2>
          <p className="mt-4 text-[15px] text-ink-50/85 leading-relaxed">
            Door Knocker packages are direct marketing for your shop.
            If your shop sells handbags, we market direct to handbag
            buyers. Simple as that.
          </p>
          <p className="mt-3 text-[15px] text-ink-50/85 leading-relaxed">
            Every customer is an opportunity — and because you have a
            direct chat-feed connection to your NEX destination, every
            conversation we open lands straight with you.
          </p>
          <p className="mt-5 text-[12px] text-ink-50/55 leading-relaxed">
            Prices shown are indicative placeholders. Live purchase via
            Stripe becomes available once the payment integration is
            separately authorised. The 72-hour completion window starts
            only after both payment and your acceptance of the
            campaign brief are recorded.
          </p>
        </section>

        {/* ── Back nav ──────────────────────────────────────────── */}
        <div className="mt-10">
          <Link
            href="/"
            className="text-[13px] text-ink-700 hover:text-brand-600 underline underline-offset-4 decoration-ink-200 hover:decoration-brand-500"
          >
            ← Back home
          </Link>
        </div>
      </div>
      </main>
      <LandingFooter />
    </>
  );
}
