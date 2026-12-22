'use client';

/**
 * WhatsNext — "Check this out" hero button + full-screen editorial overlay.
 *
 * Visual identity (owner directive 2026-12-18 · slide + canyon backdrop):
 *  - The overlay is a SLIDE DECK, not a scrollable page. One slide at a
 *    time. Prev/Next advance the deck; keyboard arrows + touch swipe
 *    also advance. A progress indicator shows position in the essay.
 *  - A single cinematic backdrop (`/whatsnext-hero.png` — Orange-Hued
 *    Cyberpunk Canyon) is pinned behind every slide. It's the world the
 *    essay lives in. Slides glide horizontally over it.
 *  - Each slide contains a tinted-black card (bg-black/75 + backdrop
 *    blur) positioned LEFT or RIGHT on alternating slides so the deck
 *    reads as an editorial spread.
 *  - Headlines use the exact landing-page hero typographic treatment:
 *    `font-black tracking-tight` + brand-500 accent portion + the
 *    shared `.hero-shade` halo. Same brand surface as the landing.
 *
 * Content (preserved verbatim from prior-session approved essay):
 *  - 9 chapters per owner's structural table; former 08 + 09 merged
 *    into chapter 08 "Conversations become's e- commerce."
 *  - All citations and source links preserved.
 *  - Chapter 06 (the turning point) embeds the REAL `PersonalDestination`
 *    in preview mode — no invented functionality.
 *
 * Motion (restrained, no new deps):
 *  - Horizontal slide-in via CSS translate — honours
 *    `prefers-reduced-motion: reduce` (snaps with no transition).
 *  - Stat count-ups when the owning slide becomes active.
 *  - No scroll hijacking. No forced snap. No continuous animation.
 */

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { NexUser, Product } from '@/lib/types';
import PhoneMock from './PhoneMock';
import Link from 'next/link';

type Props = {
  owner: NexUser | null;
  visitor: NexUser;
  products: Product[];
};

/* ----------------------------------------------------------------- */
/*  Motion utilities                                                  */
/* ----------------------------------------------------------------- */

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
    setReduced(mql.matches);
    const handler = (e: MediaQueryListEvent) => setReduced(e.matches);
    mql.addEventListener('change', handler);
    return () => mql.removeEventListener('change', handler);
  }, []);
  return reduced;
}

function parseStatValue(value: string): {
  prefix: string;
  target: number;
  suffix: string;
  decimals: number;
} {
  const m = value.match(/^([^\d.]*)(\d+(?:\.\d+)?)(.*)$/);
  if (!m) return { prefix: '', target: 0, suffix: value, decimals: 0 };
  const prefix = m[1] ?? '';
  const targetStr = m[2] ?? '0';
  const suffix = m[3] ?? '';
  const decimals = targetStr.includes('.')
    ? (targetStr.split('.')[1]?.length ?? 0)
    : 0;
  return { prefix, target: parseFloat(targetStr), suffix, decimals };
}

/** Count up when the host slide becomes `active`. Snaps to final if
 *  reduced motion is preferred. */
function useCountUp(value: string, active: boolean, reduced: boolean) {
  const parsed = useMemo(() => parseStatValue(value), [value]);
  const [current, setCurrent] = useState(0);
  useEffect(() => {
    if (!active) {
      setCurrent(0);
      return;
    }
    if (reduced) {
      setCurrent(parsed.target);
      return;
    }
    const duration = 1400;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setCurrent(parsed.target * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, reduced, parsed.target]);
  const formatted = useMemo(() => {
    const n = parsed.decimals
      ? current.toFixed(parsed.decimals)
      : Math.round(current).toString();
    return `${parsed.prefix}${n}${parsed.suffix}`;
  }, [current, parsed]);
  return formatted;
}

/* ----------------------------------------------------------------- */
/*  Slide-active context — lets stats know when their slide is live.  */
/* ----------------------------------------------------------------- */

import { createContext, useContext } from 'react';
const SlideActiveContext = createContext<boolean>(false);
const useSlideActive = () => useContext(SlideActiveContext);

/* ----------------------------------------------------------------- */
/*  Main component                                                    */
/* ----------------------------------------------------------------- */

export default function WhatsNext({ owner, visitor, products }: Props) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-ink-900 hover:bg-ink-800 text-white text-[15px] font-semibold shadow-[0_10px_30px_-10px_rgba(10,11,16,0.6)] ring-1 ring-inset ring-white/10 hover:ring-brand-500/50 transition"
      >
        Check this out
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-500 group-hover:text-brand-400 transition">
          <path d="M7 7h10v10" />
          <path d="M7 17 17 7" />
        </svg>
      </button>

      {open && <WhatsNextOverlay owner={owner} visitor={visitor} products={products} onClose={() => setOpen(false)} />}
    </>
  );
}

/* ----------------------------------------------------------------- */
/*  Overlay — the slide deck                                          */
/* ----------------------------------------------------------------- */

function WhatsNextOverlay({ owner, visitor, products, onClose }: Props & { onClose: () => void }) {
  const reduced = usePrefersReducedMotion();
  const [index, setIndex] = useState(0);

  // Build the slide list. Each entry is a node; we render them in a
  // flex row and translateX by -index * 100%.
  const slides: Array<{ side: 'left' | 'right' | 'center'; node: ReactNode }> = useMemo(() => [
    { side: 'center', node: <OpeningSlide /> },
    { side: 'right', node: <IntroSlide reduced={reduced} /> },
    { side: 'left', node: <Chapter01Slide /> },
    { side: 'right', node: <Chapter02Slide /> },
    { side: 'left', node: <Chapter03Slide /> },
    { side: 'right', node: <Chapter04Slide reduced={reduced} /> },
    { side: 'left', node: <Chapter05Slide /> },
    { side: 'right', node: <Chapter06Slide owner={owner} visitor={visitor} products={products} /> },
    { side: 'left', node: <Chapter07Slide /> },
    { side: 'right', node: <Chapter08Slide /> },
    { side: 'left', node: <Chapter09Slide /> },
    { side: 'center', node: <CentrepieceSlide /> },
    { side: 'center', node: <ClosingCtaSlide onClose={onClose} /> },
  ], [owner, visitor, products, onClose, reduced]);

  const total = slides.length;
  const clampedIndex = Math.max(0, Math.min(index, total - 1));

  const go = (next: number) => setIndex(Math.max(0, Math.min(next, total - 1)));
  const next = () => go(clampedIndex + 1);
  const prev = () => go(clampedIndex - 1);

  // Keyboard navigation + Escape.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') return onClose();
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        next();
      }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        prev();
      }
      if (e.key === 'Home') go(0);
      if (e.key === 'End') go(total - 1);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clampedIndex, total, onClose]);

  // Touch swipe.
  const touchRef = useRef<{ x: number; y: number } | null>(null);
  function onTouchStart(e: React.TouchEvent) {
    const t = e.touches[0];
    if (!t) return;
    touchRef.current = { x: t.clientX, y: t.clientY };
  }
  function onTouchEnd(e: React.TouchEvent) {
    const t = touchRef.current;
    if (!t) return;
    const end = e.changedTouches[0];
    if (!end) return;
    const dx = end.clientX - t.x;
    const dy = end.clientY - t.y;
    touchRef.current = null;
    if (Math.abs(dx) < 50 || Math.abs(dy) > Math.abs(dx)) return;
    if (dx < 0) next();
    else prev();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsnext-title"
      className="fixed inset-0 z-[70] bg-ink-900 overflow-hidden"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
    >
      {/* ===== CANYON BACKDROP — pinned behind every slide ===== */}
      <div className="absolute inset-0 pointer-events-none" aria-hidden="true">
        <div
          className="absolute inset-0 bg-cover bg-center bg-no-repeat"
          style={{ backgroundImage: "image-set(url('/whatsnext-hero.webp') type('image/webp'), url('/whatsnext-hero.png') type('image/png'))" }}
        />
        <div className="absolute inset-0 bg-gradient-to-b from-ink-900/55 via-ink-900/35 to-ink-900/80" />
      </div>

      {/* ===== TOP RAIL — progress + close ===== */}
      <div className="absolute top-0 left-0 right-0 z-[85] px-4 sm:px-6 pt-4 flex items-center gap-4">
        <div className="flex-1 min-w-0">
          <ProgressBar current={clampedIndex} total={total} />
        </div>
        <span className="text-[11px] uppercase tracking-[0.25em] font-bold text-white/70 tabular-nums shrink-0 hidden sm:inline">
          {String(clampedIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          title="Close"
          className="w-11 h-11 grid place-items-center rounded-full bg-ink-900/90 hover:bg-ink-800 text-white shadow-xl ring-1 ring-brand-500/40 hover:ring-brand-500 transition"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M18 6 6 18" />
            <path d="m6 6 12 12" />
          </svg>
        </button>
      </div>

      {/* ===== SLIDE DECK ===== */}
      <div className="absolute inset-0">
        <div
          className={
            'flex h-full w-full ' +
            (reduced ? '' : 'transition-transform duration-[650ms] ease-[cubic-bezier(0.22,0.72,0.26,1)]')
          }
          style={{ transform: `translate3d(-${clampedIndex * 100}%, 0, 0)` }}
        >
          {slides.map((slide, i) => (
            <div key={i} className="shrink-0 w-full h-full">
              <SlideFrame side={slide.side} active={i === clampedIndex}>
                {slide.node}
              </SlideFrame>
            </div>
          ))}
        </div>
      </div>

      {/* ===== BOTTOM RAIL — prev / next ===== */}
      <div className="absolute bottom-0 left-0 right-0 z-[85] px-4 sm:px-6 pb-5 pointer-events-none">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={prev}
            disabled={clampedIndex === 0}
            className="pointer-events-auto inline-flex items-center gap-2 px-4 py-3 rounded-xl bg-ink-900/85 hover:bg-ink-800 disabled:opacity-30 disabled:cursor-not-allowed text-white text-[13px] font-semibold ring-1 ring-white/15 shadow-xl backdrop-blur-sm transition"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m15 18-6-6 6-6" />
            </svg>
            Prev
          </button>

          <div className="pointer-events-auto hidden sm:flex items-center gap-1.5">
            {slides.map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => go(i)}
                aria-label={`Go to slide ${i + 1}`}
                aria-current={i === clampedIndex}
                className={
                  'h-1.5 rounded-full transition-all ' +
                  (i === clampedIndex
                    ? 'w-6 bg-brand-500'
                    : 'w-1.5 bg-white/40 hover:bg-white/70')
                }
              />
            ))}
          </div>

          <button
            type="button"
            onClick={next}
            disabled={clampedIndex === total - 1}
            className="pointer-events-auto inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-500 hover:bg-brand-600 disabled:opacity-30 disabled:cursor-not-allowed text-white text-[13px] font-semibold shadow-[0_10px_30px_-10px_rgba(255,114,0,0.55)] transition"
          >
            Next
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="m9 6 6 6-6 6" />
            </svg>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- */
/*  SlideFrame — positions a tinted-black card LEFT / RIGHT / CENTER  */
/* ----------------------------------------------------------------- */

/**
 * SlideFrame — landscape card, no scroll.
 *
 * Owner directive 2026-12-19: "the container should be landscape meaning
 * we don't need any scrolling bar." The card is a wide landscape surface
 * centred in the viewport, sized to fit between the top rail
 * (progress + close) and the bottom rail (prev / next). `overflow-hidden`
 * guarantees no scrollbar renders; content must be authored to fit.
 *
 * `relative` positioning lets each chapter drop a small `<FactLink />` in
 * the card's bottom-right corner — the citation affordance replacing the
 * old inline `Sources` blocks.
 *
 * `side` is retained for API compatibility but no longer alternates the
 * card left/right — the landscape card is always centred.
 */
function SlideFrame({
  side: _side,
  active,
  children,
}: {
  side: 'left' | 'right' | 'center';
  active: boolean;
  children: ReactNode;
}) {
  return (
    <SlideActiveContext.Provider value={active}>
      <section className="relative w-full h-full flex items-center justify-center px-4 sm:px-8 lg:px-12 pt-20 pb-32">
        {/*
          Fixed-proportion card. Owner directive 2026-12-19:
          "all containers on slide must be same height and same width."
          We lock the card to `aspect-[16/10]` so it renders as the
          identical rectangle on every slide, independent of content.
          Max-h caps it so it never clips the top progress rail or the
          bottom prev/next rail on short viewports; on tall viewports
          the aspect ratio decides the final size.
        */}
        <div
          className={
            'relative w-full max-w-5xl aspect-[16/10] max-h-[calc(100dvh-13rem)] ' +
            'rounded-3xl bg-black/75 backdrop-blur-md ring-1 ring-white/10 ' +
            'shadow-[0_40px_80px_-30px_rgba(0,0,0,0.65)] ' +
            'p-5 sm:p-8 lg:p-10 pb-10 sm:pb-12 text-white ' +
            'overflow-hidden ' +
            'transition-all duration-[700ms] ease-out ' +
            (active ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4')
          }
        >
          {children}
        </div>
      </section>
    </SlideActiveContext.Provider>
  );
}

/**
 * FactLink — small "Fact ↗" affordance anchored to the card's bottom-right.
 *
 * Owner directive 2026-12-19: "each statement must have fact link small
 * bottom right." Replaces the old labelled `Sources` list that lived
 * inside the body. Opens the citation in a new tab. Positioned absolute
 * against the SlideFrame card (which is `relative`).
 */
function FactLink({ href, label = 'Fact' }: { href: string; label?: string }) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="absolute bottom-3 right-4 sm:bottom-4 sm:right-5 inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.25em] font-bold text-brand-400 hover:text-brand-500 transition"
    >
      {label}
      <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M7 17 17 7" />
        <path d="M8 7h9v9" />
      </svg>
    </a>
  );
}

/* ----------------------------------------------------------------- */
/*  Slides — content lifted verbatim from the prior pass              */
/* ----------------------------------------------------------------- */

function OpeningSlide() {
  return (
    <>
      {/* Text block — constrained to the left half on desktop so the
          skater portrait in the lower-right doesn't collide with the
          headline. */}
      <div className="relative z-10 max-w-xl sm:max-w-2xl lg:max-w-3xl">
        <Eyebrow>What&rsquo;s Next?</Eyebrow>
        <h1
          id="whatsnext-title"
          className="hero-shade mt-5 font-black tracking-tight text-white text-[30px] sm:text-5xl lg:text-6xl leading-[0.98]"
        >
          The internet was built for us.
          <br />
          <span className="text-brand-500">Somewhere along the way, we became the product.</span>
        </h1>
        <p className="mt-6 text-lg sm:text-xl text-white/85 leading-relaxed">
          And perhaps it&rsquo;s time we changed that.
        </p>
        <div className="mt-8 inline-flex items-center gap-3 text-[11px] uppercase tracking-[0.3em] font-bold text-white/70">
          <span className="h-px w-10 bg-brand-500" aria-hidden="true" />
          Slide to begin
        </div>
      </div>

      {/* Lower-right accent portrait — the urban skater image the owner
          picked for the opening slide. Pointer-events disabled so it
          doesn't catch clicks meant for the deck. `select-none` + draggable
          false keeps it image-y, not grabby. */}
      <img
        src="/whatsnext-slide1-skater.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none select-none absolute bottom-0 right-0 h-[60%] sm:h-[75%] lg:h-[90%] w-auto object-contain object-right-bottom z-0"
      />
    </>
  );
}

function IntroSlide({ reduced }: { reduced: boolean }) {
  return (
    <>
      <Eyebrow>What&rsquo;s Next · Opening</Eyebrow>
      <h2 className="hero-shade mt-3 font-black tracking-tight text-white text-[22px] sm:text-3xl lg:text-[42px] leading-[1.02]">
        Your attention has a price.
        <br />
        <span className="text-brand-500">And the internet has learned how to sell it.</span>
      </h2>

      <div className="mt-4">
        <EditorialBody twoColumn dense>
          <p>Think about how much of your life happens online. Your conversations, friendships, shopping and communities. Billions of people create, share and connect every day.</p>
          <p>But that attention has a price.</p>
          <p>For major internet platforms, more activity means more opportunities to sell advertising and turn user data into commercial value.</p>
          <p className="font-semibold text-white">You create the content. You build the audience. Yet they control the platform, the visibility and the rules.</p>
          <p className="font-bold text-brand-500">You&rsquo;re building your business. But you&rsquo;re helping build theirs too.</p>
        </EditorialBody>

        <StatsGrid cols={2}>
          <Stat big="$196.2 billion" small="Meta&rsquo;s reported advertising revenue in 2025 (SEC annual report)." reduced={reduced} />
          <Stat big="2024" small="FTC staff report on the data practices of nine major social and streaming companies." reduced={reduced} />
        </StatsGrid>
      </div>

      <PullQuote>
        If attention is the currency of the internet, who should benefit most from the relationships that attention creates?
      </PullQuote>

      <FactLink href="https://www.ftc.gov/news-events/news/press-releases/2024/09/ftc-staff-report-finds-large-social-media-video-streaming-companies-have-engaged-vast-surveillance" />
    </>
  );
}

function ChapterHeading({
  number,
  lead,
  accent,
}: {
  number: string;
  lead: string;
  accent: string;
}) {
  return (
    <>
      <div className="flex items-baseline gap-4">
        <span className="font-mono text-sm font-bold tracking-widest text-brand-400">{number}</span>
        <span className="h-px flex-1 bg-brand-500/30" aria-hidden="true" />
      </div>
      <h2 className="hero-shade mt-3 font-black tracking-tight text-white text-[22px] sm:text-3xl lg:text-[40px] leading-[1.05]">
        {lead}
        <br />
        <span className="text-brand-500">{accent}</span>
      </h2>
    </>
  );
}

function Chapter01Slide() {
  return (
    <>
      <ChapterHeading number="01" lead="Your data has value." accent="Who benefits?" />
      <p className="mt-2 italic font-serif text-[13px] sm:text-sm text-white/80">
        Every click creates information. Every interaction can create commercial value.
      </p>

      {/* Visual motif — the escalation chain, bolder now that it anchors
          the tightened essay. */}
      <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] uppercase tracking-[0.3em] font-black text-brand-400">
        <span>Attention</span>
        <Arrow />
        <span>Data</span>
        <Arrow />
        <span>Insight</span>
        <Arrow />
        <span className="text-brand-500">Advertising</span>
      </div>

      <div className="mt-4">
        <EditorialBody twoColumn>
          <p>Every video watched, product browsed, search made and link clicked can reveal something about you.</p>
          <p>In September 2024, the US Federal Trade Commission reported that nine major social media and video-streaming companies collected extensive user data, shared information and used it for advertising and automated systems.</p>
          <p>People create the content. People build the communities. Their activity helps power valuable advertising businesses.</p>
          <p>For businesses, the problem is just as real: you build an audience, but the platform controls visibility. Reaching people who already follow you can still mean competing for attention or paying for advertising.</p>
          <p className="font-bold text-white">You create the value. They control the platform. And you may have to pay to reach your own audience.</p>
          <p>The future should be different.</p>
          <p className="font-bold text-brand-500">NEX brings people, conversations and commerce together — making relationships, not advertising reach, the starting point of the customer experience.</p>
        </EditorialBody>
      </div>

      <FactLink href="https://www.ftc.gov/reports/look-behind-screens-examining-data-practices-social-media-video-streaming-services" />
    </>
  );
}

function Arrow() {
  return (
    <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-brand-500/60">
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function Chapter02Slide() {
  return (
    <>
      <ChapterHeading number="02" lead="The customer is giving" accent="more than they realise." />
      <div className="mt-4">
        <EditorialBody twoColumn>
          <p>Every interaction generates information. In September 2024 the US Federal Trade Commission published findings from its investigation of nine major social and streaming companies.</p>
          <p>It identified extensive data collection, tracking, retention and sharing — and raised concerns about how personal information was used in automated systems and targeted advertising.</p>
          <p>The question isn&rsquo;t whether platforms should earn money. Of course they should. The question is whether people understand the value of what they contribute, and have meaningful control over it.</p>
          <p>Businesses deserve more than constantly chasing the next click. Communities deserve places where relationships can grow without depending entirely on advertising algorithms.</p>
        </EditorialBody>
        <PullQuote>Technology should work harder for people — not simply extract more value from their attention.</PullQuote>
      </div>
      <FactLink href="https://www.ftc.gov/reports/look-behind-screens-examining-data-practices-social-media-video-streaming-services" />
    </>
  );
}

function Chapter03Slide() {
  return (
    <>
      <ChapterHeading number="03" lead="The traditional website" accent="is facing a new reality." />
      <div className="mt-4">
        <EditorialBody twoColumn dense>
          <p>For years, the formula seemed simple. Build a website. Make it beautiful. Add products. Install a chatbot. Advertise. Wait for visitors.</p>
          <p>But a website does not automatically create an audience. Search engines and social platforms have become major gateways to discovery. Their algorithms decide what gets ranked, recommended and seen — not necessarily what is best for the customer or the business.</p>
          <p>How many people find your website without paid promotion? How many return? How much does it cost to stay visible?</p>
          <p>Even targeted advertising has limits. A furniture business can target furniture shoppers, but it cannot guarantee every paid click comes from someone genuinely ready to buy.</p>
          <p>
            The scale of this market is significant.{' '}
            <span className="font-bold text-white">
              US internet advertising generated <span className="text-brand-400">$258.6 billion</span> in 2024.
            </span>{' '}
            Search advertising accounted for <span className="text-brand-400 font-semibold">$102.9 billion</span>, while social media advertising generated <span className="text-brand-400 font-semibold">$88.8 billion</span>.
            <span className="block mt-1 text-[10px] uppercase tracking-[0.2em] font-bold text-white/55">Source: IAB / PwC, Full Year 2024</span>
          </p>
          <p>The challenge is no longer simply having a website. It is keeping your business visible, relevant and connected in an online world shaped by constantly changing data and algorithms.</p>
          <p className="font-bold text-white">This is where NEX takes a different approach.</p>
          <p>NEX is designed to go beyond a static website: bringing website checks, ongoing improvements and customer communication into a connected business experience. Instead of relying on discovery alone, businesses can give customers a direct path to explore, ask questions and shop.</p>
          <p className="font-bold text-brand-500">The next destination may not be another website. It may be a better-connected business — and a relationship that lasts.</p>
        </EditorialBody>
      </div>
      <FactLink href="https://www.iab.com/" />
    </>
  );
}

function Chapter04Slide({ reduced }: { reduced: boolean }) {
  return (
    <>
      <ChapterHeading number="04" lead="Customers are" accent="telling us something." />
      {/* 2-column grid — text on the left, stats on the right. Compacts
          the slide vertically so the pullquote + close paragraphs fit
          without clipping the fixed landscape card. */}
      <div className="mt-3 grid grid-cols-1 md:grid-cols-[1fr_240px] gap-x-6 gap-y-3 items-start">
        <div>
          <EditorialBody dense>
            <p>People expect convenience. They want to ask questions, get answers and make decisions without unnecessary forms, account creation or switching between apps.</p>
          </EditorialBody>
          <PullQuote>
            A question answered today can become an order today. A question answered tomorrow might become somebody else&rsquo;s sale.
          </PullQuote>
          <EditorialBody dense>
            <p>The opportunity is to shorten the distance between a customer&rsquo;s question and the business that can answer it.</p>
            <p>With NEX, customers can move from discovering a product to asking the business directly — without having to start the journey somewhere else.</p>
            <p className="font-bold text-brand-500">Less friction. More conversation. A more connected path to commerce.</p>
          </EditorialBody>
        </div>
        <div className="space-y-2.5">
          <Stat big="~70%" small="Average online cart abandonment rate (Baymard, average of 50 studies)." reduced={reduced} />
          <Stat big="18%" small="of US shoppers who abandoned a purchase for a stated reason cited a required account." reduced={reduced} />
        </div>
      </div>
      <FactLink href="https://baymard.com/lists/cart-abandonment-rate" />
    </>
  );
}

function Chapter05Slide() {
  return (
    <>
      <ChapterHeading number="05" lead="AI is changing the future." accent="But the real opportunity is how we use it." />
      <div className="mt-4">
        <EditorialBody twoColumn>
          <p>We are entering a world of intelligent assistants, automated workflows, conversational discovery and increasingly sophisticated search.</p>
          <p>The way people discover products, ask questions and reach businesses is changing. Websites are not disappearing — but the technology people use to find and interact with them is evolving.</p>
          <p className="font-bold text-white">These are not features we are claiming for NEX today.</p>
          <p>They describe the environment NEX is being designed for: an internet where a personal destination brings together structured product information, direct messaging and a clear business presence — accessible to the people customers choose to connect with, and potentially to intelligent systems acting on their behalf.</p>
          <p>The biggest opportunity isn&rsquo;t adding another AI chatbot to another website.</p>
          <p className="font-bold text-brand-500">It&rsquo;s rethinking how people, businesses and the intelligent technology around them connect.</p>
        </EditorialBody>
      </div>
    </>
  );
}

function Chapter06Slide({
  owner,
  visitor,
  products,
}: {
  owner: NexUser | null;
  visitor: NexUser;
  products: Product[];
}) {
  /**
   * Owner directive 2026-12-19: the iPhone on this slide must visibly
   * show a conversation between friends — not an empty chat tab. We
   * pass a short scripted thread that the real PreviewModeProvider +
   * ChatView will render as the initial state inside the chassis. The
   * same shape is used by the landing hero (see `src/app/page.tsx`) —
   * `senderUserId: visitor.id` → right-aligned ("mine"), any other id
   * → left-aligned incoming. Point incoming at `owner.id` so the real
   * BubbleShell labels them as the destination owner.
   */
  const now = Date.now();
  const friendsChatScript = owner
    ? [
        {
          id: 'c06-m1',
          senderUserId: owner.id,
          body: 'Family dinner Saturday? \uD83C\uDF5D',
          createdAt: new Date(now - 5 * 60_000).toISOString(),
        },
        {
          id: 'c06-m2',
          senderUserId: visitor.id,
          body: 'Count me in \u2764\uFE0F',
          createdAt: new Date(now - 4 * 60_000).toISOString(),
        },
        {
          id: 'c06-m3',
          senderUserId: owner.id,
          body: 'Nice. I\u2019ll grab the pastries from the shop on the way \uD83E\uDD50',
          createdAt: new Date(now - 3 * 60_000).toISOString(),
        },
        {
          id: 'c06-m4',
          senderUserId: visitor.id,
          body: 'Perfect \uD83D\uDE0A see you there',
          createdAt: new Date(now - 2 * 60_000).toISOString(),
        },
      ]
    : undefined;
  return (
    <>
      <ChapterHeading number="06" lead="This is why" accent="we created NEX." />
      {/* Owner directive 2026-12-19: pull the text block up from the
          footer of the card. `items-start` aligns the text column to
          the TOP of the grid row so the copy no longer sits low
          against the card's bottom edge, and the headline sits tight
          under the chapter heading. The phone is still centred inside
          its column via its own flex wrapper. */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-[1fr_auto] gap-8 items-start">
        <div>
          <EditorialBody dense>
            <p>NEX is for family and friends too — not just business. The same destination that carries your shop also carries your conversations.</p>
            <p>Share your NEX link or short NEX ID. Chat with the people who matter without exposing your phone number. No followers to chase. No algorithm deciding who sees your message.</p>
            <p>Just the people you choose, in one place that is yours.</p>
          </EditorialBody>
          <h3 className="hero-shade mt-4 font-black tracking-tight text-white text-lg sm:text-xl">
            Your people. Your world. <span className="text-brand-500">One NEX.</span>
          </h3>
        </div>

        {owner ? (
          <figure className="flex flex-col items-center justify-center shrink-0">
            <div className="scale-[0.6] sm:scale-[0.65] origin-center -my-24">
              <PhoneMock
                variant="chat"
                ariaLabel="A real NEX chat conversation, previewed inside the What's Next essay"
                owner={owner}
                visitor={visitor}
                products={products}
                scriptedMessages={friendsChatScript}
              />
            </div>
            <figcaption className="mt-1 text-[10px] uppercase tracking-[0.2em] font-bold text-brand-400 text-center">
              Figure 01 — a real NEX chat
            </figcaption>
          </figure>
        ) : null}
      </div>
    </>
  );
}

function Chapter07Slide() {
  return (
    <>
      {/* Text block — constrained to the left so the lower-right
          "Social Media Freedom Squad" portrait has room to breathe
          without colliding with the editorial copy. */}
      <div className="relative z-10 max-w-xl sm:max-w-2xl lg:max-w-3xl">
        <ChapterHeading number="07" lead="Your audience is" accent="not your community." />
        <div className="mt-4">
          <EditorialBody>
            <p>There is a difference between having followers and having people you can actually reach. A follower count looks impressive — but how many of those people can you contact directly?</p>
            <p>Think about your family WhatsApp group, your school friends, your college community, your local team, your customers.</p>
            <p className="font-semibold text-white">These relationships already exist. But they&rsquo;re scattered across different platforms and accounts.</p>
            <p>NEX is built around a simple idea: bring the people who matter closer. Share your NEX link or ID. Give your community a destination where conversation, discovery and shopping come together.</p>
            <p className="font-semibold text-white">You don&rsquo;t need millions of followers. You need meaningful connections.</p>
          </EditorialBody>
          <PullQuote>Because a community is worth more than a number on a screen.</PullQuote>
        </div>
      </div>

      {/* Lower-right accent portrait — "Social Media Freedom Squad".
          Same decorative-image pattern as OpeningSlide / CentrepieceSlide:
          pointer-events-none + aria-hidden so it doesn't catch clicks and
          doesn't double-announce to screen readers. */}
      <img
        src="/whatsnext-social-media-freedom-squad.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none select-none absolute bottom-0 right-0 h-[55%] sm:h-[70%] lg:h-[85%] w-auto object-contain object-right-bottom z-0"
      />
    </>
  );
}

function Chapter08Slide() {
  return (
    <>
      {/* Text block constrained to the left half so the lower-right
          "Tech-Savvy Skater Shopping Assistant" portrait has room to
          breathe. Owner directive 2026-12-19. Single-column body (not
          twoColumn) because half the card width is reserved for the
          image — a two-column body inside half-width would be cramped.
          Follow-up tweak 2026-12-19: nudge the text block upward with a
          small negative top margin so the heading sits closer to the
          card's top edge; owner request "move this container up little". */}
      <div className="relative z-10 max-w-xl sm:max-w-2xl lg:max-w-3xl -mt-2 sm:-mt-4 lg:-mt-6">
        <ChapterHeading number="08" lead="Conversations" accent="become&rsquo;s e- commerce." />
        <div className="mt-4">
          <EditorialBody dense>
            <p>Friday afternoon. Friends are chatting. Someone suggests food. Within seconds the conversation turns into a plan — someone discovers a shop, shares a product, everyone participates.</p>
            <p>A college community arranges lunch. A customer discovers something and reaches the merchant directly. A family member already knows where to find you.</p>
            <p>These aren&rsquo;t technological dreams. They are everyday human activities that deserve a simpler digital experience.</p>
            <p className="font-semibold text-white">NEX follows a merchant-direct approach.</p>
            <p>Merchants connect with customers directly — NEX does not take a marketplace commission from every sale or hold customer funds as an intermediary.</p>
          </EditorialBody>
          <PullQuote>
            The magic isn&rsquo;t another feature. It&rsquo;s removing the distance between people and the things they want to do together.
          </PullQuote>
        </div>
      </div>

      {/* Lower-right accent portrait — "Tech-Savvy Skater Shopping
          Assistant". Same decorative-image pattern as OpeningSlide /
          Chapter07Slide / CentrepieceSlide. pointer-events-none +
          aria-hidden so it doesn't catch clicks and doesn't
          double-announce to screen readers. */}
      <img
        src="/whatsnext-tech-savvy-skater.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none select-none absolute bottom-0 right-0 h-[55%] sm:h-[70%] lg:h-[85%] w-auto object-contain object-right-bottom z-0"
      />
    </>
  );
}

function Chapter09Slide() {
  return (
    <>
      <ChapterHeading number="09" lead="The future" accent="belongs to connection." />
      <div className="mt-4">
        <EditorialBody twoColumn>
          <p>The future isn&rsquo;t about the most beautiful website. Or the biggest ad budget. Or the most followers.</p>
          <p>The opportunity lies in building genuine connections and making it easier for people to interact.</p>
          <p>Technology will keep changing. AI will keep advancing. Search and commerce will evolve.</p>
          <p className="font-semibold text-white">But one thing won&rsquo;t change.</p>
          <p>People will still want to talk to their family. Friends will still want to meet. Communities will still come together. Customers will still want to trust the people they buy from.</p>
          <p>NEX isn&rsquo;t about spending more time navigating the digital world. It&rsquo;s about making more of that world accessible through one destination.</p>
        </EditorialBody>
      </div>
    </>
  );
}

function CentrepieceSlide() {
  return (
    <div className="relative h-full flex flex-col justify-center text-center">
      {/*
       * Owner directive 2026-12-19: Orange Skater Coding image anchored
       * to the lower-right of the Centrepiece slide. Decorative only —
       * aria-hidden + role="presentation" because the headline above
       * already carries the message.
       */}
      <img
        src="/whatsnext-skater-coding.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none select-none absolute bottom-0 right-0 h-[55%] sm:h-[70%] lg:h-[85%] w-auto object-contain object-right-bottom z-0"
      />
      <div className="relative z-10 max-w-3xl lg:max-w-4xl mx-auto px-2 sm:px-4">
        <Eyebrow center>The centrepiece</Eyebrow>
        <p className="hero-shade mt-5 font-black tracking-tight text-white text-[26px] sm:text-4xl lg:text-5xl leading-[1.05]">
          People built the internet. People made it valuable.
          <br />
          <span className="text-brand-500">It&rsquo;s time the internet started working harder for the people.</span>
        </p>
      </div>
    </div>
  );
}

function ClosingCtaSlide({ onClose }: { onClose: () => void }) {
  return (
    <div className="relative h-full flex flex-col justify-center text-center">
      {/* Owner directive 2026-12-19: Connected in the Neon City as a
          background image for this container. Sits BENEATH the content
          (z-0) with a dark-to-transparent overlay that keeps the white
          headline + body legible. The SlideFrame card already clips
          overflow, so inset-0 + object-cover fills the card edge-to-edge
          without leaking past the rounded corners. */}
      <img
        src="/whatsnext-connected-neon-city.png"
        alt=""
        aria-hidden="true"
        draggable={false}
        className="pointer-events-none select-none absolute inset-0 w-full h-full object-cover object-center z-0"
      />
      <div
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/60 via-black/45 to-black/75 z-0"
        aria-hidden="true"
      />
      <div className="relative z-10">
      <Eyebrow center>What&rsquo;s Next?</Eyebrow>
      <h2 className="hero-shade mt-5 font-black tracking-tight text-white text-4xl sm:text-5xl lg:text-6xl leading-[0.98]">
        Your people. Your world. <span className="text-brand-500">One NEX.</span>
      </h2>
      <p className="mt-5 text-lg sm:text-xl font-semibold text-white/90">Chat. Shop. Connect.</p>
      <p className="mt-2 text-base italic font-serif text-white/70">Experience what&rsquo;s next.</p>

      <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-center gap-3">
        <Link
          href="/claim"
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[15px] font-semibold shadow-[0_10px_30px_-10px_rgba(255,114,0,0.6)] transition"
        >
          Claim your NEX
        </Link>
        <Link
          href="/alex"
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[15px] font-semibold ring-1 ring-inset ring-white/20 transition"
        >
          Explore a live NEX
        </Link>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-transparent text-white/80 text-[15px] font-semibold ring-1 ring-inset ring-white/20 hover:text-white hover:ring-white/40 transition"
        >
          Back to landing
        </button>
      </div>

      {/* Ad slot — folded into the closing slide so we stay inside the
          deck model (no scrollable overflow below). */}
      <div className="mt-10 rounded-2xl bg-black text-white p-5 ring-1 ring-white/10 text-left">
        <div className="flex items-center justify-between gap-4">
          <span className="inline-flex items-center gap-2 text-[10px] uppercase tracking-[0.2em] font-bold text-white/60">
            <span className="w-1 h-1 rounded-full bg-brand-500" aria-hidden="true" />
            Ad
          </span>
          <div className="flex items-center gap-4 text-[12px] text-white/70">
            <a href="#" className="hover:text-white underline underline-offset-4 decoration-white/30">Ad options</a>
            <a href="#" className="hover:text-white underline underline-offset-4 decoration-white/30">Learn more</a>
          </div>
        </div>
        <div className="mt-4 grid sm:grid-cols-[1fr_auto] gap-4 items-end">
          <div>
            <div className="hero-shade font-black tracking-tight text-white text-lg sm:text-xl">
              Your people. Your world. <span className="text-brand-500">One NEX.</span>
            </div>
            <p className="mt-1 text-[13px] text-white/70">
              One destination for chat, shopping and the people you want to
              hear from.
            </p>
          </div>
          <Link
            href="/claim"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-brand-500 text-white text-[12px] font-semibold hover:bg-brand-600 transition shrink-0"
          >
            Claim your NEX
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12h14" />
              <path d="m12 5 7 7-7 7" />
            </svg>
          </Link>
        </div>
      </div>
      </div>
    </div>
  );
}

/* ----------------------------------------------------------------- */
/*  Primitives                                                        */
/* ----------------------------------------------------------------- */

function ProgressBar({ current, total }: { current: number; total: number }) {
  const pct = total <= 1 ? 100 : (current / (total - 1)) * 100;
  return (
    <div className="h-1 w-full rounded-full bg-white/15 overflow-hidden">
      <div
        className="h-full bg-brand-500 transition-all duration-[650ms] ease-out"
        style={{ width: `${pct}%` }}
        aria-hidden="true"
      />
    </div>
  );
}

function Eyebrow({ children, center = false }: { children: ReactNode; center?: boolean }) {
  return (
    <div
      className={
        'text-[11px] uppercase tracking-[0.3em] font-bold text-brand-400 ' +
        (center ? 'text-center ' : '')
      }
    >
      {children}
    </div>
  );
}

function EditorialBody({
  children,
  className = '',
  twoColumn = false,
  dense = false,
}: {
  children: ReactNode;
  className?: string;
  twoColumn?: boolean;
  /** Tighter type + spacing for essays with many short paragraphs. */
  dense?: boolean;
}) {
  const typeScale = dense
    ? 'text-[12px] sm:text-[12.5px] leading-[1.55] '
    : 'text-[13px] sm:text-[14px] leading-[1.6] ';
  const paraGap = dense ? 'space-y-2 ' : 'space-y-3 ';
  return (
    <div
      className={
        typeScale +
        'text-white/85 ' +
        (twoColumn
          ? 'md:columns-2 ' + (dense ? 'md:gap-6 ' : 'md:gap-8 ') + paraGap + '[&>*]:break-inside-avoid '
          : paraGap) +
        className
      }
    >
      {children}
    </div>
  );
}

function PullQuote({ children }: { children: ReactNode }) {
  return (
    <blockquote className="my-4 border-l-4 border-brand-500 pl-4 font-serif italic text-base sm:text-lg leading-[1.35] tracking-tight text-white break-inside-avoid">
      {children}
    </blockquote>
  );
}

function StatsGrid({ cols, children }: { cols: 2 | 3; children: ReactNode }) {
  return (
    <div className={'mt-4 grid gap-2.5 ' + (cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
      {children}
    </div>
  );
}

function Stat({ big, small, reduced }: { big: string; small: string; reduced: boolean }) {
  const active = useSlideActive();
  const display = useCountUp(big, active, reduced);
  return (
    <div className="rounded-2xl p-3 bg-white/5 border border-white/10 backdrop-blur-sm">
      <div className="font-black tracking-tight text-xl sm:text-2xl leading-none tabular-nums text-brand-400">
        {display}
      </div>
      <p className="mt-1.5 text-[11px] leading-snug text-white/75">{small}</p>
    </div>
  );
}

function Pillar({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
      <div>
        <div className="text-[13px] font-bold text-white">{title}</div>
        <div className="mt-0.5 text-[13px] text-white/75 leading-relaxed">{children}</div>
      </div>
    </li>
  );
}
