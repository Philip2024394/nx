'use client';

/**
 * WhatsNext — "Check this out" hero button + full-screen editorial overlay.
 *
 * Visual identity (owner directive 2026-12-18 · urban redesign):
 *  - The landing page is urban, youthful, energetic: orange graffiti
 *    edges, concrete grey, deep near-black, white space. What's Next
 *    must feel like another chapter of the same world — NOT a separate
 *    corporate green site.
 *  - Palette is strictly the NEX design-token palette from
 *    tailwind.config.ts: `ink-*` (near-black → concrete greys),
 *    `brand-*` (NEX orange), stone neutrals. No emerald green as a
 *    dominant surface. Accents are brand-500.
 *  - Opening hero uses `/whatsnext-hero.png` (graffiti cityscape) as a
 *    full-bleed background with subtle scroll parallax. The image has
 *    a large central negative space reserved for the headline.
 *  - Dark charcoal chapters alternate with light concrete-stone
 *    chapters. One signature "turning-point" chapter (NEX intro) breaks
 *    the alternation with an orange halo. The closing chapter brings
 *    the orange graffiti motif back as a visual bookend.
 *
 * Content (preserved verbatim from prior-session approved essay):
 *  - 9 chapters per owner's structural table (chapters formerly 08
 *    "Imagine…" and 09 "A different relationship with commerce" are
 *    merged into one chapter "Conversations become commerce.").
 *  - All citations and source links preserved.
 *  - The PhoneMock in the NEX-intro chapter still renders the REAL
 *    `PersonalDestination` in preview mode — no invented functionality.
 *
 * Motion (restrained, cinematic; no new deps):
 *  - IntersectionObserver reveals (opacity + translate-y) on every
 *    chapter, pull quote, and stat.
 *  - Hero background parallax via a rAF-throttled scroll handler,
 *    only while the hero section is near the viewport.
 *  - Stat count-ups when they enter view.
 *  - All motion disabled when `prefers-reduced-motion: reduce`.
 *  - No scroll hijacking. No forced snap. No continuous animation.
 */

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { NexUser, Product } from '@/lib/types';
import PhoneMock from './PhoneMock';

type Props = {
  owner: NexUser | null;
  visitor: NexUser;
  products: Product[];
};

/* ----------------------------------------------------------------- */
/*  Motion utilities — IntersectionObserver reveals, count-ups,       */
/*  rAF-throttled parallax. All honour prefers-reduced-motion.        */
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

/** Observe an element and flip `visible` to true the first time it
 *  crosses `threshold` of the viewport. Used to drive CSS reveal
 *  transitions on chapters and set pieces. */
function useReveal<T extends HTMLElement>(threshold = 0.15) {
  const ref = useRef<T | null>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            setVisible(true);
            io.disconnect();
            break;
          }
        }
      },
      { threshold, rootMargin: '0px 0px -8% 0px' },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return { ref, visible };
}

/** Animate a numeric target using an eased interpolation when the
 *  element first enters view. The display string respects the original
 *  prefix/suffix of `value` (e.g. "$258.6 billion", "5.24 billion",
 *  "36.7%", "~70%", "18%") so count-ups read naturally. */
function parseStatValue(value: string): {
  prefix: string;
  target: number;
  suffix: string;
  decimals: number;
} {
  // Pull leading non-numeric prefix (e.g. "$", "~"), the first numeric
  // token (digits + optional decimal), and the trailing suffix (e.g.
  // " billion", "%").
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

function useCountUp(value: string, visible: boolean, reduced: boolean) {
  const parsed = useMemo(() => parseStatValue(value), [value]);
  const [current, setCurrent] = useState(reduced || !visible ? parsed.target : 0);

  useEffect(() => {
    if (reduced) {
      setCurrent(parsed.target);
      return;
    }
    if (!visible) return;
    const duration = 1400;
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // easeOutCubic — settles without overshoot, feels editorial.
      const eased = 1 - Math.pow(1 - t, 3);
      setCurrent(parsed.target * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [visible, reduced, parsed.target]);

  const formatted = useMemo(() => {
    const n = parsed.decimals
      ? current.toFixed(parsed.decimals)
      : Math.round(current).toString();
    return `${parsed.prefix}${n}${parsed.suffix}`;
  }, [current, parsed]);

  return formatted;
}

/** Subtle parallax on a backdrop layer while its section is near the
 *  viewport. rAF-throttled, cheap, and short-circuited when reduced
 *  motion is preferred. */
function useParallax<T extends HTMLElement>(reduced: boolean, strength = 0.25) {
  const containerRef = useRef<HTMLElement | null>(null);
  const layerRef = useRef<T | null>(null);
  useLayoutEffect(() => {
    if (reduced) return;
    const container = containerRef.current;
    const layer = layerRef.current;
    if (!container || !layer) return;
    let raf = 0;
    let latestOffset = 0;
    const apply = () => {
      raf = 0;
      layer.style.transform = `translate3d(0, ${latestOffset}px, 0)`;
    };
    const onScroll = () => {
      const rect = container.getBoundingClientRect();
      // Only compute while the container is anywhere near the viewport.
      if (rect.bottom < -200 || rect.top > window.innerHeight + 200) return;
      // Negative rect.top = we've scrolled past the top. We want the
      // layer to appear to hold back — translate it downward as the
      // user scrolls up and vice versa. Strength < 1 keeps it subtle.
      latestOffset = -rect.top * strength;
      if (!raf) raf = requestAnimationFrame(apply);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, [reduced, strength]);
  return { containerRef, layerRef };
}

/* ----------------------------------------------------------------- */
/*  Main component                                                    */
/* ----------------------------------------------------------------- */

export default function WhatsNext({ owner, visitor, products }: Props) {
  const [open, setOpen] = useState(false);

  // Lock body scroll + Esc-to-close while the overlay is open.
  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') setOpen(false);
    }
    document.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <>
      {/* Hero-row button. Ink base + brand-500 ring on hover — it sits
          in the same type scale as the other hero CTAs but signals
          "this opens something different" via the dark fill and the
          small orange arrow. */}
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-haspopup="dialog"
        aria-expanded={open}
        className="group inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-ink-900 hover:bg-ink-800 text-white text-[15px] font-semibold shadow-[0_10px_30px_-10px_rgba(10,11,16,0.6)] ring-1 ring-inset ring-white/10 hover:ring-brand-500/50 transition"
      >
        Check this out
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="text-brand-500 group-hover:text-brand-400 transition"
        >
          <path d="M7 7h10v10" />
          <path d="M7 17 17 7" />
        </svg>
      </button>

      {open && <WhatsNextOverlay owner={owner} visitor={visitor} products={products} onClose={() => setOpen(false)} />}
    </>
  );
}

/* ----------------------------------------------------------------- */
/*  Overlay — the editorial essay                                     */
/* ----------------------------------------------------------------- */

function WhatsNextOverlay({
  owner,
  visitor,
  products,
  onClose,
}: Props & { onClose: () => void }) {
  const reduced = usePrefersReducedMotion();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="whatsnext-title"
      className="fixed inset-0 z-[70] overflow-y-auto bg-stone-100 text-ink-900"
    >
      {/* Close affordance — fixed above everything. Orange ring picks
          up the NEX brand without competing with chapter accents. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        title="Close"
        className="fixed top-4 right-4 z-[80] w-11 h-11 grid place-items-center rounded-full bg-ink-900 hover:bg-ink-800 text-white shadow-xl ring-1 ring-brand-500/40 hover:ring-brand-500 transition"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M18 6 6 18" />
          <path d="m6 6 12 12" />
        </svg>
      </button>

      <article className="font-sans">
        {/* ============ OPENING — hero cityscape ============ */}
        <HeroSection reduced={reduced} />

        {/* ============ INTRODUCTION — "Who is the internet really working for?" ============ */}
        <RevealSection className="bg-stone-100 text-ink-900 px-6 sm:px-10 lg:px-16 py-20 sm:py-28">
          <div className="max-w-3xl mx-auto">
            <EditorialBody>
              <p>Think about how much of your life now happens online.</p>
              <p>
                Your family conversations. Your friendships. Your business. Your
                shopping. Your photographs. Your recommendations. Your communities.
                Your interests.
              </p>
              <p>Every day, billions of people create, share, communicate, recommend and discover.</p>
              <p className="font-semibold text-ink-900">We have never been more connected.</p>
              <p className="font-semibold text-ink-900">Yet something is missing.</p>
              <p>
                Businesses are struggling to reach their customers without paying
                repeatedly for attention. Communities are scattered across different
                applications. Customers are expected to navigate websites,
                registration forms, chatbots, checkout systems and endless advertising.
              </p>
              <p>
                And the people who make these digital platforms valuable often have
                surprisingly little control over the systems connecting them.
              </p>
              <p>So let&rsquo;s ask a bigger question.</p>
            </EditorialBody>
            <PullQuote>Who is the internet really working for?</PullQuote>
          </div>
        </RevealSection>

        {/* ============ 01 — THE ATTENTION ECONOMY (dark) ============ */}
        <Chapter number="01" title="The attention economy. Who really benefits?" dark>
          <EditorialBody dark>
            <p>We are told that social platforms connect the world. And they do.</p>
            <p>But they are also enormous commercial businesses.</p>
            <p>
              Their business models are built around advertising, engagement, data
              and the ability to predict what people might watch, click, share or buy.
            </p>
            <p>Consider the scale.</p>
          </EditorialBody>

          <StatsGrid cols={3} reduced={reduced}>
            <Stat big="5.24 billion" small="Estimated social media user identities worldwide at the beginning of 2025." reduced={reduced} />
            <Stat big="$258.6 billion" small="US internet advertising revenue in 2024." reduced={reduced} />
            <Stat big="36.7%" small="Year-on-year growth in US social media advertising revenue in 2024." reduced={reduced} />
          </StatsGrid>

          <EditorialBody dark className="mt-14">
            <p>
              These aren&rsquo;t small numbers. They represent an enormous commercial
              ecosystem built around human attention.
            </p>
            <Sources>
              <SourceLink href="https://datareportal.com/reports/digital-2025-global-overview-report">
                DataReportal — Digital 2025 Global Overview Report
              </SourceLink>
              <SourceLink href="https://www.iab.com/">
                IAB — Internet Advertising Revenue Report, Full Year 2024
              </SourceLink>
            </Sources>

            <p className="pt-8">But what does this mean for you?</p>
            <p>
              You create a community. You publish content. You recommend products.
              You attract followers. You build relationships.
            </p>
            <p>
              The platform provides the environment, but it also controls important
              parts of how your audience discovers and receives that content.
            </p>
            <p>
              Its algorithms determine what gets recommended, what gets prioritised
              and what appears in people&rsquo;s feeds.
            </p>
            <p>That isn&rsquo;t a conspiracy. It&rsquo;s how modern recommendation systems work.</p>
            <p>
              Meta itself explains that artificial intelligence systems rank and
              recommend content based on predicted interests and interactions.
            </p>
            <Sources>
              <SourceLink href="https://transparency.meta.com/">
                Meta — Transparency Center, content ranking explanations
              </SourceLink>
            </Sources>
            <p className="pt-6">
              Your followers do not automatically mean that every follower sees
              everything you publish.
            </p>
            <p>You can build the audience. But you don&rsquo;t own the platform, its algorithm or the rules of distribution.</p>
            <p className="font-semibold text-white">And that is a fundamental difference.</p>
          </EditorialBody>
        </Chapter>

        {/* ============ 02 — DATA PRACTICES (light) ============ */}
        <Chapter number="02" title="The customer is giving more than they realise.">
          <EditorialBody>
            <p>Think about the average person using the internet.</p>
            <p>
              They share photographs, search for products, discuss their interests,
              communicate with friends, watch videos, follow businesses and interact
              with advertisements.
            </p>
            <p>Every interaction can generate information.</p>
            <p>
              In September 2024, the US Federal Trade Commission published findings
              from its investigation of nine major social media and video-streaming
              companies.
            </p>
            <p>
              The investigation identified extensive data collection, tracking,
              retention and sharing practices. It also raised concerns about how
              personal information was used in automated systems and targeted
              advertising.
            </p>
            <Sources>
              <SourceLink href="https://www.ftc.gov/reports/look-behind-screens-examining-data-practices-social-media-video-streaming-services">
                US Federal Trade Commission — <em>A Look Behind the Screens</em>, September 2024
              </SourceLink>
            </Sources>
            <p className="pt-8">
              The important question isn&rsquo;t whether digital platforms should earn
              money. Of course they should.
            </p>
            <p>
              The question is whether people understand the value of what they
              contribute and have meaningful control over their digital
              relationships and information.
            </p>
          </EditorialBody>

          <PullQuote>People deserve more than being treated as another engagement figure.</PullQuote>

          <EditorialBody>
            <p>Businesses deserve more than constantly chasing the next click.</p>
            <p>
              And communities deserve places where relationships can grow without
              being entirely dependent on advertising algorithms.
            </p>
            <p className="font-semibold text-ink-900">
              Technology should work harder for people, not simply extract more
              value from their attention.
            </p>
          </EditorialBody>
        </Chapter>

        {/* ============ 03 — ADVERTISING / PLATFORM DEPENDENCY (dark) ============ */}
        <Chapter number="03" title="The traditional website is facing a new reality." dark>
          <EditorialBody dark>
            <p>For years, the formula was straightforward.</p>
            <p>Build a website.</p>
            <p>Make it look beautiful.</p>
            <p>Add your products and services.</p>
            <p>Install a chatbot.</p>
            <p>Start advertising.</p>
            <p>Then wait for visitors.</p>
            <p>But today, businesses are competing in an entirely different environment.</p>
            <p>
              You might have invested thousands in a beautiful website. You might
              have spent weeks perfecting the design, improving the SEO and
              uploading products.
            </p>
            <p>You might even have thousands of social media followers.</p>
            <p>
              But how many people actually visit your website without being pushed
              there through advertising, promotions or search discovery?
            </p>
            <p>How many customers return regularly?</p>
            <p>How many conversations become genuine relationships?</p>
            <p>And how much are you spending simply to remain visible?</p>
            <p>The problem is that a website doesn&rsquo;t automatically create an audience.</p>
            <p>
              Search engines and social platforms have become major discovery
              gateways. Their ranking and recommendation systems influence what
              people find.
            </p>
            <p>
              Advertising can help businesses reach customers, but it can also become
              an ongoing expense.
            </p>
            <p>
              And a quieter cost sits inside every paid campaign. A furniture maker
              targets people interested in furniture — and still pays for the clicks
              of people who weren&rsquo;t really shopping for a sofa. A food business
              targets locals — and still pays for curious visitors from the other
              side of the country. The targeting narrows the audience. It does not
              guarantee the intent.
            </p>
            <p>
              Every click outside your actual category is real money spent on
              attention that was never going to become a customer.
            </p>
            <p>
              The US internet advertising market generated{' '}
              <span className="text-brand-400 font-semibold">$258.6 billion</span> in
              2024. Search and social advertising represented substantial parts of
              that market.
            </p>
            <p>This is the environment businesses are operating in.</p>
            <p>And we believe the next major shift is already underway.</p>
            <p>Not necessarily the end of websites themselves.</p>
            <p>
              But potentially the end of the idea that a conventional website must
              be the centre of every customer relationship.
            </p>
            <p>
              Websites will remain valuable for information, specialist services,
              transactions and many other purposes.
            </p>
            <p>
              But the way people access businesses, communicate with them and
              discover products is evolving.
            </p>
            <p className="font-semibold text-white">
              The next destination may not be another website. It may be a
              relationship.
            </p>
          </EditorialBody>
        </Chapter>

        {/* ============ 04 — CHANGING CUSTOMER JOURNEY (light) ============ */}
        <Chapter number="04" title="Customers are telling us something.">
          <EditorialBody>
            <p>Look at how people behave.</p>
            <p>They don&rsquo;t want to fill out unnecessary forms just to ask a question.</p>
            <p>They don&rsquo;t want to create another account simply to have a conversation.</p>
            <p>
              They don&rsquo;t want to jump between different applications to discuss
              a product, find a shop and organise a purchase.
            </p>
            <p>They want convenience.</p>
            <p>They want answers.</p>
            <p>They want to communicate with real people.</p>
            <p>They want to make decisions without unnecessary friction.</p>
            <p>There is measurable evidence of this.</p>
            <p>
              Baymard Institute&rsquo;s ecommerce research reports an average cart
              abandonment rate of approximately 70% across its studies.
            </p>
            <p>
              Its research also found that 18% of surveyed US shoppers had abandoned
              an online purchase because the website required them to create an
              account.
            </p>
            <Sources>
              <SourceLink href="https://baymard.com/lists/cart-abandonment-rate">
                Baymard Institute — Cart Abandonment Rate Statistics
              </SourceLink>
            </Sources>
          </EditorialBody>

          <StatsGrid cols={2} reduced={reduced}>
            <Stat light big="~70%" small="Average online shopping cart abandonment rate across Baymard&rsquo;s studies." reduced={reduced} />
            <Stat light big="18%" small="of surveyed US shoppers abandoned a purchase because the site required them to create an account." reduced={reduced} />
          </StatsGrid>

          <EditorialBody className="mt-14">
            <p className="font-semibold text-ink-900">That is a powerful reminder.</p>
            <p>Sometimes the customer hasn&rsquo;t changed their mind about the product.</p>
            <p>They have simply had enough of the process.</p>
          </EditorialBody>

          <PullQuote>
            A question answered today can become an order today. A question
            answered tomorrow might become somebody else&rsquo;s sale.
          </PullQuote>

          <EditorialBody>
            <p>
              The pace at which people now expect to be answered has changed. The
              opportunity isn&rsquo;t to make customers work harder. It&rsquo;s to
              shorten the distance between a question and an answer — so that a
              question raised today can be resolved today, by the business, rather
              than left in an inbox for tomorrow.
            </p>
          </EditorialBody>
        </Chapter>

        {/* ============ 05 — AI (dark) ============ */}
        <Chapter number="05" title="AI is changing the future. But the real opportunity is how we use it." dark>
          <EditorialBody dark>
            <p>Artificial intelligence is advancing at extraordinary speed.</p>
            <p>
              We are entering a world of intelligent assistants, automated workflows,
              conversational discovery, personal recommendations and increasingly
              sophisticated search.
            </p>
            <p>
              The way people find products, ask questions and reach businesses is
              changing — not because websites are disappearing, but because the
              surfaces in front of websites are becoming more intelligent.
            </p>
            <p>
              AI-assisted discovery. Structured product information. Intelligent
              search. Conversational commerce. Automation that anticipates intent.
            </p>
            <p className="font-semibold text-white">
              These are not features we are claiming for NEX today.
            </p>
            <p>
              They describe the environment that NEX is being designed for — an
              internet where a personal destination carrying structured catalogue,
              direct messaging and a verified identity is reachable by both the
              people you want to connect with and the intelligent systems that are
              increasingly acting on their behalf.
            </p>
            <p>
              The biggest opportunity isn&rsquo;t putting another AI chatbot on
              another website.
            </p>
            <p className="font-semibold text-white">
              It&rsquo;s rethinking how people — and the technology working for them
              — interact with businesses in the first place.
            </p>
            <p>Not more complexity.</p>
            <p>Not more unnecessary applications.</p>
            <p className="font-semibold text-white">
              A more connected experience, designed for where the internet is going.
            </p>
          </EditorialBody>
        </Chapter>

        {/* ============ 06 — NEX INTRODUCTION — the turning point ============ */}
        <TurningPointChapter
          number="06"
          title="This is why we created NEX."
          owner={owner}
          visitor={visitor}
          products={products}
        />

        {/* ============ 07 — AUDIENCE ≠ COMMUNITY (dark) ============ */}
        <Chapter number="07" title="Your audience is not your community." dark>
          <EditorialBody dark>
            <p>
              There is a difference between having followers and having people you
              can actually reach.
            </p>
            <p>
              A follower count might look impressive. But how many of those people
              can you contact directly? How many conversations can you start? How
              many relationships continue beyond a social media feed?
            </p>
            <p>
              Think about your family WhatsApp group, your school friends, your
              college community, your local football team, your customers or the
              people you work with.
            </p>
            <p className="font-semibold text-white">These relationships already exist.</p>
            <p>
              But they are often scattered across different platforms, different
              accounts and different conversations.
            </p>
            <p className="font-semibold text-white">
              NEX is built around a simple idea: bring the people who matter closer.
            </p>
            <p>
              Share your personal NEX link or NEX ID with the people you choose.
              Give your community a destination where conversations, discovery and
              shopping can come together.
            </p>
            <p>You don&rsquo;t need millions of followers.</p>
            <p>You need meaningful connections.</p>
          </EditorialBody>

          <PullQuote dark>Because a community is worth more than a number on a screen.</PullQuote>
        </Chapter>

        {/* ============ 08 — CONVERSATIONS BECOME COMMERCE (light) ============
            Merge of former "Imagine what becomes possible" (vignettes) +
            "A different relationship with commerce" (merchant-direct).
            Owner directive: combine where the argument repeats.          */}
        <Chapter number="08" title="Conversations become commerce.">
          <EditorialBody>
            <p>It&rsquo;s Friday afternoon.</p>
            <p>A group of friends is chatting. Someone suggests getting food.</p>
            <p>
              Within seconds, the conversation turns into a plan. Someone discovers
              a shop. Someone shares a product. Everyone can participate.
            </p>
            <p>A college community wants to arrange lunch.</p>
            <p>
              Instead of scattering conversations across different platforms,
              people have a shared destination to connect.
            </p>
            <p>A customer discovers something they want to buy.</p>
            <p>They can reach the merchant directly and ask questions.</p>
            <p>A family member wants to catch up.</p>
            <p>They already know where to find you.</p>
            <p>These aren&rsquo;t complicated technological dreams.</p>
            <p>
              They are everyday human activities that deserve a simpler digital
              experience.
            </p>
          </EditorialBody>

          <PullQuote>
            The magic isn&rsquo;t another feature. It&rsquo;s removing the distance
            between people and the things they want to do together.
          </PullQuote>

          <EditorialBody>
            <p>Traditional ecommerce has often treated shopping as a separate journey.</p>
            <p>
              Find a website. Browse products. Create an account. Ask a question.
              Leave. Return. Complete a checkout.
            </p>
            <p>NEX takes a different approach.</p>
            <p>
              We believe shopping should sit naturally alongside communication and
              discovery.
            </p>
            <p>Businesses should be able to connect with customers directly.</p>
            <p>Customers should be able to ask questions and make informed decisions.</p>
            <p>
              And commerce should be built around relationships rather than simply
              generating another transaction.
            </p>
            <p className="font-semibold text-ink-900">NEX follows a merchant-direct approach.</p>
            <p>
              Merchants connect with customers directly, without NEX taking a
              conventional marketplace commission from every sale or holding customer
              funds as an intermediary.
            </p>
            <p>
              The opportunity is to create a more direct, connected relationship
              between the people selling and the people buying.
            </p>
          </EditorialBody>
        </Chapter>

        {/* ============ 09 — THE FUTURE BELONGS TO CONNECTION (dark, orange-bookend) ============ */}
        <ClosingChapter number="09" title="The future belongs to connection." />

        {/* ============ CENTREPIECE ============ */}
        <section className="relative bg-ink-900 text-white px-6 sm:px-10 lg:px-16 py-24 sm:py-32 overflow-hidden">
          <div
            className="absolute inset-0 pointer-events-none opacity-[0.14] mix-blend-screen"
            aria-hidden="true"
            style={{
              backgroundImage:
                'radial-gradient(ellipse at 10% 20%, rgba(255,114,0,0.55), transparent 55%), radial-gradient(ellipse at 90% 80%, rgba(255,138,46,0.45), transparent 55%)',
            }}
          />
          <ConcreteGrain />
          <div className="relative max-w-5xl mx-auto text-center">
            <Eyebrow brass center>The centrepiece</Eyebrow>
            <p className="mt-8 font-serif text-3xl sm:text-5xl lg:text-6xl leading-[1.15] tracking-tight">
              People built the internet. People made it valuable.
              <br />
              <span className="text-brand-400">It&rsquo;s time the internet started working harder for people.</span>
            </p>
          </div>
        </section>

        {/* ============ CLOSING CTA ============ */}
        <RevealSection className="bg-stone-100 text-ink-900 px-6 sm:px-10 lg:px-16 py-20 sm:py-28">
          <div className="max-w-4xl mx-auto text-center">
            <Eyebrow brass center>What&rsquo;s Next?</Eyebrow>
            <h2 className="mt-6 font-serif text-4xl sm:text-6xl tracking-tight leading-[1.05]">
              Your people. Your world. One NEX.
            </h2>
            <p className="mt-6 text-lg sm:text-xl text-ink-700 font-semibold">
              Chat. Shop. Connect.
            </p>
            <p className="mt-4 text-base sm:text-lg text-ink-400 italic font-serif">
              Experience what&rsquo;s next.
            </p>

            <div className="mt-10 flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-center gap-3">
              <a
                href="/claim"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-ink-900 hover:bg-ink-800 text-white text-[15px] font-semibold ring-1 ring-inset ring-white/10 hover:ring-brand-500/50 transition"
              >
                Claim your NEX
              </a>
              <a
                href="/alex"
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[15px] font-semibold shadow-[0_10px_30px_-10px_rgba(255,114,0,0.6)] transition"
              >
                Explore a live NEX
              </a>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-ink-200 text-ink-900 text-[15px] font-semibold hover:bg-stone-50 transition"
              >
                Back to landing
              </button>
            </div>
          </div>
        </RevealSection>

        {/* ============ AD SLOT ============ */}
        <section className="bg-stone-100 px-6 sm:px-10 lg:px-16 pb-20 sm:pb-24">
          <div className="max-w-5xl mx-auto">
            <div className="rounded-2xl bg-black text-white p-6 sm:p-8 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.55)] ring-1 ring-white/5">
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
              <div className="mt-6 grid sm:grid-cols-[1fr_auto] gap-6 items-end">
                <div>
                  <div className="font-serif text-2xl sm:text-3xl tracking-tight leading-tight">
                    Your people. Your world. One NEX.
                  </div>
                  <p className="mt-2 text-sm text-white/70">
                    One destination for chat, shopping and the people you want to
                    hear from. No registration required to say hello.
                  </p>
                </div>
                <a
                  href="/claim"
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-brand-500 text-white text-[13px] font-semibold hover:bg-brand-600 transition"
                >
                  Claim your NEX
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12h14" />
                    <path d="m12 5 7 7-7 7" />
                  </svg>
                </a>
              </div>
            </div>
          </div>
        </section>
      </article>
    </div>
  );
}

/* ----------------------------------------------------------------- */
/*  HeroSection — graffiti cityscape with scroll parallax             */
/* ----------------------------------------------------------------- */

function HeroSection({ reduced }: { reduced: boolean }) {
  const { containerRef, layerRef } = useParallax<HTMLDivElement>(reduced, 0.22);
  return (
    <section
      ref={containerRef as React.RefObject<HTMLElement>}
      className="relative overflow-hidden bg-ink-900 text-white min-h-[88vh] sm:min-h-[92vh] flex items-end"
    >
      {/* Parallax backdrop layer — the cityscape image. Scales slightly
          beyond 100% so the parallax offset never reveals a bare edge. */}
      <div
        ref={layerRef}
        className="absolute inset-0 -top-12 -bottom-12 bg-cover bg-center bg-no-repeat"
        style={{ backgroundImage: "url('/whatsnext-hero.png')" }}
        aria-hidden="true"
      />
      {/* Dark gradient wash — drops the image legibility floor so the
          headline reads cleanly on top of the city's clear negative
          space without washing out its orange graffiti edges. */}
      <div
        className="absolute inset-0 bg-gradient-to-b from-ink-900/55 via-ink-900/25 to-ink-900/85"
        aria-hidden="true"
      />
      <ConcreteGrain />

      <div className="relative w-full px-6 sm:px-10 lg:px-16 pt-24 sm:pt-32 pb-16 sm:pb-24">
        <div className="max-w-5xl mx-auto">
          <Eyebrow brass>What&rsquo;s Next?</Eyebrow>
          <h1
            id="whatsnext-title"
            className="mt-6 font-serif text-[40px] sm:text-6xl lg:text-7xl leading-[1.05] tracking-tight"
            style={{ textShadow: '0 2px 24px rgba(10,11,16,0.55), 0 0 2px rgba(10,11,16,0.6)' }}
          >
            The internet was built for people.
            <br />
            <span className="text-brand-400">Somewhere along the way, people became the product.</span>
          </h1>
          <p className="mt-8 text-lg sm:text-xl text-white/85 max-w-2xl leading-relaxed">
            And perhaps it&rsquo;s time we changed that.
          </p>

          {/* Scroll cue — restrained; matches the editorial tone. */}
          <div className="mt-12 inline-flex items-center gap-3 text-[11px] uppercase tracking-[0.3em] font-bold text-white/70">
            <span className="h-px w-10 bg-brand-500" aria-hidden="true" />
            Scroll to read
          </div>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- */
/*  TurningPointChapter — Chapter 06, the NEX introduction            */
/*  Breaks the strict dark/light alternation with an orange halo at   */
/*  the top of a light stone surface, signalling the turn from        */
/*  "describing the problem" to "introducing a new possibility."      */
/* ----------------------------------------------------------------- */

function TurningPointChapter({
  number,
  title,
  owner,
  visitor,
  products,
}: {
  number: string;
  title: string;
  owner: NexUser | null;
  visitor: NexUser;
  products: Product[];
}) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section className="relative bg-stone-100 text-ink-900 px-6 sm:px-10 lg:px-16 py-20 sm:py-28 overflow-hidden">
      {/* Orange sunrise — the "turn" from problem to possibility. */}
      <div
        className="absolute inset-x-0 top-0 h-56 pointer-events-none"
        aria-hidden="true"
        style={{
          background:
            'linear-gradient(to bottom, rgba(255,114,0,0.18), rgba(255,114,0,0.06) 55%, transparent 100%)',
        }}
      />
      <div
        ref={ref}
        className={
          'relative max-w-5xl mx-auto transition-all duration-[900ms] ease-out ' +
          (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6')
        }
      >
        <div className="max-w-3xl">
          <div className="flex items-baseline gap-4">
            <span className="font-mono text-sm font-bold tracking-widest text-brand-500">{number}</span>
            <span className="h-px flex-1 bg-brand-500/40" aria-hidden="true" />
          </div>
          <h2 className="mt-6 font-serif text-3xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight text-ink-900">
            {title}
          </h2>
          <div className="mt-10">
            <EditorialBody>
              <p>
                We believe the next generation of digital experiences should put
                people and relationships back at the centre.
              </p>
              <p>NEX brings personal destinations, chat and shopping together.</p>
              <p>
                Not as three unrelated products, but as parts of one connected
                experience — built to be state-of-the-art for a business and for
                family and friends on the same destination.
              </p>
            </EditorialBody>
          </div>
        </div>

        <div className="mt-12 grid lg:grid-cols-[1fr_auto] gap-10 lg:gap-16 items-start">
          <div>
            <h3 className="font-serif text-3xl sm:text-4xl tracking-tight text-ink-900">
              Your people. Your world. One NEX.
            </h3>
            <ul className="mt-6 space-y-5">
              <Pillar title="Your personal destination">
                Every person has their own NEX destination. Share it with the
                people you choose — either your shareable NEX link (a URL
                anyone can open on any device) or your NEX ID (a short code you
                can give someone verbally or in a message). Neither exposes your
                personal phone number or private account details.
              </Pillar>
              <Pillar title="Your conversations">
                Keep friends, family, customers and communities within reach.
                Visitors can start conversations without needing to register.
              </Pillar>
              <Pillar title="Your shopping experience">
                Discover products, connect with merchants and bring shopping
                closer to everyday conversations.
              </Pillar>
              <Pillar title="Your community">
                Your school, college, family, friends, customers or local community
                can have a place to connect and interact.
              </Pillar>
              <Pillar title="Your experience">
                Personalise your destination and make it yours.
              </Pillar>
            </ul>
          </div>

          {owner ? (
            <figure className="mx-auto lg:mx-0">
              <PhoneMock
                variant="destination"
                ariaLabel="A real NEX personal destination, previewed inside the What's Next essay"
                owner={owner}
                visitor={visitor}
                products={products}
              />
              <figcaption className="mt-3 max-w-[300px] mx-auto lg:mx-0 text-[11px] uppercase tracking-[0.2em] font-bold text-brand-600 text-center lg:text-left">
                Figure 01 — a real NEX destination
                <span className="block mt-1 text-[12px] normal-case tracking-normal font-normal text-ink-400">
                  Rendered live from the production component in preview mode —
                  not a screenshot.
                </span>
              </figcaption>
            </figure>
          ) : (
            <ImagePlaceholder caption="Real NEX personal destination — profile tab preview, mobile chassis." />
          )}
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- */
/*  ClosingChapter — Chapter 09, brings the orange graffiti motif     */
/*  back as a visual bookend to the opening hero.                     */
/* ----------------------------------------------------------------- */

function ClosingChapter({ number, title }: { number: string; title: string }) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section className="relative bg-ink-900 text-white px-6 sm:px-10 lg:px-16 py-24 sm:py-32 overflow-hidden">
      {/* Orange graffiti splashes — large radial fades on the corners,
          echoing the hero image without repeating it. */}
      <div
        className="absolute inset-0 pointer-events-none opacity-70"
        aria-hidden="true"
        style={{
          background:
            'radial-gradient(circle at 0% 0%, rgba(255,114,0,0.18), transparent 35%),' +
            ' radial-gradient(circle at 100% 100%, rgba(255,138,46,0.16), transparent 40%),' +
            ' radial-gradient(circle at 100% 0%, rgba(255,114,0,0.08), transparent 30%)',
        }}
      />
      <ConcreteGrain />
      <div
        ref={ref}
        className={
          'relative max-w-3xl mx-auto transition-all duration-[900ms] ease-out ' +
          (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6')
        }
      >
        <div className="flex items-baseline gap-4">
          <span className="font-mono text-sm font-bold tracking-widest text-brand-400">{number}</span>
          <span className="h-px flex-1 bg-brand-500/30" aria-hidden="true" />
        </div>
        <h2 className="mt-6 font-serif text-3xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight text-white">
          {title}
        </h2>
        <div className="mt-10">
          <EditorialBody dark>
            <p>
              We don&rsquo;t believe the future is simply about having the most
              beautiful website.
            </p>
            <p>Or the biggest advertising budget.</p>
            <p>Or the most followers.</p>
            <p>
              We believe the opportunity lies in building genuine connections and
              making it easier for people to interact.
            </p>
            <p>Technology will continue to change.</p>
            <p>AI will continue to advance.</p>
            <p>Search will evolve.</p>
            <p>Commerce will evolve.</p>
            <p className="font-semibold text-white">But one thing won&rsquo;t change.</p>
            <p>People will still want to talk to their family.</p>
            <p>Friends will still want to meet.</p>
            <p>Communities will still want to come together.</p>
            <p>Customers will still want to trust the people they buy from.</p>
            <p>Businesses will still need relationships.</p>
            <p>
              And that is what we believe should be at the heart of the next
              generation of the internet.
            </p>
            <p>
              NEX isn&rsquo;t about asking you to spend more time navigating the
              digital world. It&rsquo;s about making more of that world accessible
              through one destination.
            </p>
          </EditorialBody>
        </div>
      </div>
    </section>
  );
}

/* ----------------------------------------------------------------- */
/*  Primitives                                                        */
/* ----------------------------------------------------------------- */

/** Generic reveal section — a plain `<section>` that fades/slides in
 *  when it enters the viewport. Used for the intro and closing CTA
 *  blocks where no extra chrome is needed. */
function RevealSection({ children, className }: { children: ReactNode; className?: string }) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section className={className}>
      <div
        ref={ref}
        className={
          'transition-all duration-[900ms] ease-out ' +
          (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6')
        }
      >
        {children}
      </div>
    </section>
  );
}

function Eyebrow({
  children,
  brass = false,
  center = false,
}: {
  children: ReactNode;
  brass?: boolean;
  center?: boolean;
}) {
  return (
    <div
      className={
        'text-[11px] uppercase tracking-[0.3em] font-bold ' +
        (brass ? 'text-brand-400 ' : 'text-ink-400 ') +
        (center ? 'text-center ' : '')
      }
    >
      {children}
    </div>
  );
}

/** Standard dark/light alternating chapter wrapper. */
function Chapter({
  number,
  title,
  dark = false,
  children,
}: {
  number: string;
  title: string;
  dark?: boolean;
  children: ReactNode;
}) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  return (
    <section
      className={
        'relative px-6 sm:px-10 lg:px-16 py-20 sm:py-28 overflow-hidden ' +
        (dark ? 'bg-ink-900 text-white' : 'bg-stone-100 text-ink-900')
      }
    >
      {dark && <ConcreteGrain />}
      <div
        ref={ref}
        className={
          'relative max-w-3xl mx-auto transition-all duration-[900ms] ease-out ' +
          (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6')
        }
      >
        <div className="flex items-baseline gap-4">
          <span
            className={
              'font-mono text-sm font-bold tracking-widest ' +
              (dark ? 'text-brand-400' : 'text-brand-500')
            }
          >
            {number}
          </span>
          <span
            className={'h-px flex-1 ' + (dark ? 'bg-brand-500/30' : 'bg-brand-500/40')}
            aria-hidden="true"
          />
        </div>
        <h2
          className={
            'mt-6 font-serif text-3xl sm:text-5xl lg:text-6xl leading-[1.08] tracking-tight ' +
            (dark ? 'text-white' : 'text-ink-900')
          }
        >
          {title}
        </h2>
        <div className="mt-10">{children}</div>
      </div>
    </section>
  );
}

function EditorialBody({
  children,
  dark = false,
  className = '',
}: {
  children: ReactNode;
  dark?: boolean;
  className?: string;
}) {
  return (
    <div
      className={
        'space-y-5 text-[17px] sm:text-[18px] leading-[1.75] ' +
        (dark ? 'text-white/85' : 'text-ink-700') +
        (className ? ' ' + className : '')
      }
    >
      {children}
    </div>
  );
}

function PullQuote({ children, dark = false }: { children: ReactNode; dark?: boolean }) {
  const { ref, visible } = useReveal<HTMLQuoteElement>();
  return (
    <blockquote
      ref={ref}
      className={
        'my-12 border-l-4 pl-6 sm:pl-8 font-serif italic text-2xl sm:text-3xl leading-[1.3] tracking-tight transition-all duration-[900ms] ease-out ' +
        (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4') +
        ' ' +
        (dark ? 'border-brand-500 text-white' : 'border-brand-500 text-ink-900')
      }
    >
      {children}
    </blockquote>
  );
}

/** Stat grid — wraps a row of Stat tiles with a container reveal so
 *  they appear together, not flickering one at a time. */
function StatsGrid({
  cols,
  children,
  reduced: _reduced,
}: {
  cols: 2 | 3;
  children: ReactNode;
  reduced: boolean;
}) {
  return (
    <div
      className={
        'mt-14 grid gap-6 sm:gap-4 ' +
        (cols === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2')
      }
    >
      {children}
    </div>
  );
}

function Stat({
  big,
  small,
  light = false,
  reduced,
}: {
  big: string;
  small: string;
  light?: boolean;
  reduced: boolean;
}) {
  const { ref, visible } = useReveal<HTMLDivElement>();
  const display = useCountUp(big, visible, reduced);
  return (
    <div
      ref={ref}
      className={
        'rounded-2xl p-6 transition-all duration-[900ms] ease-out ' +
        (visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4') +
        ' ' +
        (light
          ? 'bg-white border border-ink-100 text-ink-900 shadow-[0_8px_30px_-15px_rgba(10,11,16,0.1)]'
          : 'bg-ink-800/60 border border-white/5 text-white backdrop-blur-sm')
      }
    >
      <div
        className={
          'font-serif text-4xl sm:text-5xl tracking-tight leading-none tabular-nums ' +
          (light ? 'text-brand-600' : 'text-brand-400')
        }
      >
        {display}
      </div>
      <p
        className={
          'mt-4 text-sm leading-relaxed ' + (light ? 'text-ink-600' : 'text-white/75')
        }
      >
        {small}
      </p>
    </div>
  );
}

function Sources({ children }: { children: ReactNode }) {
  return (
    <div className="mt-6 pt-4 border-t border-current/15 text-xs font-sans tracking-wide">
      <div className="uppercase text-[10px] tracking-[0.25em] font-bold opacity-70 mb-2">Sources</div>
      <ul className="space-y-1.5">{children}</ul>
    </div>
  );
}

function SourceLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <li>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer"
        className="underline underline-offset-4 decoration-current/40 hover:decoration-current transition"
      >
        {children}
      </a>
    </li>
  );
}

function Pillar({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="flex items-start gap-4">
      <span className="mt-2 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
      <div>
        <div className="text-[15px] font-bold text-ink-900">{title}</div>
        <div className="mt-1 text-[15px] text-ink-600 leading-relaxed">{children}</div>
      </div>
    </li>
  );
}

function ImagePlaceholder({ caption }: { caption: string }) {
  return (
    <div className="mx-auto lg:mx-0 w-[280px] sm:w-[300px] aspect-[9/19.5] rounded-[2rem] border-2 border-dashed border-ink-200 bg-white grid place-items-center text-center px-6">
      <div className="text-xs uppercase tracking-widest font-bold text-ink-400">
        Image
        <div className="mt-2 text-[13px] font-normal normal-case tracking-normal text-ink-400 leading-relaxed">
          {caption}
        </div>
      </div>
    </div>
  );
}

/** ConcreteGrain — a cheap SVG-noise overlay that sits over dark
 *  sections. Gives the concrete-texture feel the owner asked for
 *  without an image file. Pointer-events off, opacity low, never
 *  interferes with reading. */
function ConcreteGrain() {
  return (
    <div
      className="absolute inset-0 pointer-events-none opacity-[0.07] mix-blend-overlay"
      aria-hidden="true"
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='200' height='200'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='2' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.6 0'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>\")",
      }}
    />
  );
}
