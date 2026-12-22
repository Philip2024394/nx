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
import { listDoorKnockerPackages } from '@/lib/door-knocker/pricing';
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

        {/* ── Image-only poster cards (owner direction 2026-12-22) ─
            Three uniform poster tiles replace the old text-heavy
            tinted-black containers. Each poster links to the package
            details + purchase flow at /checkout/door-knocker. The
            per-tier review carousel is preserved below each poster. */}
        <section className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-5">
          {packages.map((pkg) => {
            const posterSrc = `/door-knocker/${pkg.id}-poster.png`;
            const detailsHref = `/checkout/door-knocker?package=${pkg.id}`;
            return (
              <article
                key={pkg.id}
                className="group relative flex flex-col overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-soft transition hover:-translate-y-0.5 hover:shadow-[0_18px_50px_-18px_rgba(10,11,16,0.25)]"
              >
                <Link
                  href={detailsHref}
                  aria-label={`View ${pkg.name} Door Knocker package details and purchase`}
                  className="relative block aspect-[3/4] w-full overflow-hidden bg-ink-100"
                >
                  <img
                    src={posterSrc}
                    alt={pkg.imageAlt}
                    className="absolute inset-0 w-full h-full object-cover select-none"
                    loading="lazy"
                    decoding="async"
                  />
                </Link>
                <div className="p-4 flex flex-col gap-3">
                  <Link
                    href={detailsHref}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white py-3 text-sm font-semibold shadow-[0_10px_30px_-12px_rgba(255,114,0,0.6)] transition"
                  >
                    View details &amp; purchase
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                  </Link>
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
            style={{ backgroundImage: "image-set(url('/door-knocker/global-doors.webp') type('image/webp'), url('/door-knocker/global-doors.png') type('image/png'))" }}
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
            style={{ backgroundImage: "image-set(url('/door-knocker/connected-city.webp') type('image/webp'), url('/door-knocker/connected-city.png') type('image/png'))" }}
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
