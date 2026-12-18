import Link from 'next/link';
import { getOrCreateVisitor } from '@/lib/session/session';
import { getUserBySlug, listProductsByShop } from '@/lib/data/store';
import LandingNav from '@/components/landing/LandingNav';
import PhoneMock from '@/components/landing/PhoneMock';
import WhatsNext from '@/components/landing/WhatsNext';

/**
 * Public NEX landing page.
 *
 * Server component — mints the guest visitor cookie on first touch
 * (via getOrCreateVisitor) so every outbound share link (/alex, /inbox)
 * works without a second redirect. See the original note preserved
 * below the import — this behaviour is intentional and must not be
 * removed when the design changes.
 *
 * The page is composed of discrete sections (hero → previews →
 * how it works → chat → shop → destination → personalisation →
 * differentiators → final CTA → footer). Every button and link
 * points at a real route that exists in the app — no placeholders.
 *
 * The body background wallpaper (globals.css) is preserved. Each
 * section uses opaque surface cards so the wallpaper reads as a
 * frame around the content rather than fighting the typography.
 */
export default async function Home() {
  // Minting the guest identity here (if absent) means every NEX visitor
  // leaves the landing page already holding a guest cookie — share
  // links then "just work" without a second redirect.
  const visitor = await getOrCreateVisitor();

  // Load Alex — the seed personal destination — with the SAME queries
  // the live `/[slug]` route uses. The landing's `<PhoneMock>` renders
  // the real `PersonalDestination` component in preview mode against
  // this data, so every screen inside the iPhone chassis is production
  // UI. If the seed account is missing the mocks are omitted rather
  // than falling back to invented data.
  const alex = await getUserBySlug('alex');
  const alexProducts = alex
    ? await listProductsByShop(alex.id, { onlyPublished: true })
    : [];

  return (
    <>
      <LandingNav />

      <main className="relative">
        {/* ============ HERO ============ */}
        <section className="relative pt-28 sm:pt-32 pb-16 sm:pb-24 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-[1.1fr_1fr] gap-12 lg:gap-16 items-center">
            <div className="text-center lg:text-left">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/70 backdrop-blur border border-ink-100 text-[11px] font-medium text-ink-600">
                <span className="w-1.5 h-1.5 rounded-full bg-ok" aria-hidden="true" />
                You&rsquo;re visiting as <span className="font-mono text-ink-900">{visitor.nexId}</span>
                <span className="text-ink-300">·</span>
                <span>guest</span>
              </div>

              <h1 className="hero-shade mt-6 font-black tracking-tight text-ink-900 text-[44px] sm:text-6xl lg:text-7xl leading-[0.95]">
                Your world.
                <br />
                <span className="text-brand-500">One NEX.</span>
              </h1>
              <div className="hero-shade mt-4 text-xl sm:text-2xl font-semibold text-ink-700 tracking-tight">
                Chat. Shop. Connect.
              </div>
              <div className="mt-5 inline-block max-w-xl lg:max-w-none rounded-2xl bg-ink-900/85 backdrop-blur-sm text-white/90 text-[15px] sm:text-base leading-relaxed px-5 py-4 shadow-[0_20px_60px_-30px_rgba(10,11,16,0.55)] space-y-3 text-left">
                <p>Your world moves faster with NEX.</p>
                <p>The secret to great communities is keeping your inner circle just a fingertip away.</p>
                <p>
                  Whether it&rsquo;s turning a conversation into your next food order,
                  getting your school or college together for a bite to eat, catching up
                  with friends or discovering somewhere new — NEX brings people and
                  possibilities together in seconds.
                </p>
                <p>One personal destination. One simple link. Your people, your conversations, your world.</p>
                <p>Experience connection as it should be — seamless, effortless and a step ahead of its time.</p>
                <p className="font-semibold text-white">This is NEX. A whole new way to connect.</p>
              </div>

              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:justify-start justify-center">
                <Link
                  href="/alex"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[15px] font-semibold shadow-[0_10px_30px_-10px_rgba(255,114,0,0.6)] transition"
                >
                  Explore NEX
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </Link>
                <a
                  href="#how"
                  className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white/80 backdrop-blur border border-ink-200 text-ink-900 text-[15px] font-semibold hover:bg-white transition"
                >
                  See how it works
                </a>
                {/* "Check this out" — flips the viewport into the
                    editorial "What's Next?" overlay (see WhatsNext.tsx).
                    Owner directive 2026-12-18. */}
                <WhatsNext owner={alex} visitor={visitor} products={alexProducts} />
              </div>

              <div className="mt-6 text-[12px] text-ink-400">
                Already have a NEX?{' '}
                <Link href="/claim" className="text-ink-900 font-semibold hover:text-brand-600 underline underline-offset-4 decoration-ink-200">
                  Sign in
                </Link>
              </div>
            </div>

            <div className="relative">
              <div className="absolute inset-0 -z-10 blur-3xl opacity-40 bg-gradient-to-br from-brand-400 to-transparent rounded-full" aria-hidden="true" />
              {/*
               * Hero mock boots on the PROFILE / destination tab so the
               * sharable-link card is the first thing visitors see — it
               * carries the hero's core message ("share one link"). The
               * other three sections' mocks each open on a different
               * tab, so no two PhoneMocks demonstrate the same thing.
               * Taps on SHOP / PROFILE / ABOUT / LOCATION switch INSIDE
               * the frame — see PhoneMock.tsx.
               */}
              {alex && (
                <PhoneMock
                  variant="destination"
                  ariaLabel="Interactive preview — Alex's NEX destination card with sharable link"
                  owner={alex}
                  visitor={visitor}
                  products={alexProducts}
                />
              )}
              {/*
               * Explicit, separate "Open live demo" affordance BESIDE
               * the mock — not wrapped around it. Tapping the phone
               * frame itself must never navigate away from the landing
               * page (owner directive 2026-12-18). This link does.
               */}
              <div className="mt-4 text-center">
                <Link
                  href="/alex"
                  className="group inline-flex items-center gap-1.5 text-[13px] font-semibold text-ink-900 hover:text-brand-600 underline underline-offset-4 decoration-ink-200 hover:decoration-brand-500 transition"
                >
                  Open live demo
                  <span className="font-mono text-ink-500 group-hover:text-brand-600 transition">/alex</span>
                  <span aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ============ TRUST STRIP ============ */}
        <section className="px-5 sm:px-8">
          <div className="max-w-6xl mx-auto grid grid-cols-2 md:grid-cols-4 gap-px bg-ink-100 rounded-2xl overflow-hidden border border-ink-100">
            {[
              { k: 'Friends', v: 'Hang out, plan the night, share a laugh' },
              { k: 'Food', v: 'Order from a NEX while you chat' },
              { k: 'Shops', v: 'Browse the maker, message the maker' },
              { k: 'No signup', v: 'Guests reach you without an account' },
            ].map((b) => (
              <div key={b.k} className="bg-white/90 backdrop-blur px-4 py-4 sm:py-5">
                <div className="text-[11px] uppercase tracking-wider text-brand-600 font-bold">{b.k}</div>
                <div className="mt-1 text-[13px] text-ink-700 font-medium leading-snug">{b.v}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ============ HOW IT WORKS ============ */}
        <section id="how" className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto">
            <SectionHeading
              eyebrow="How NEX works"
              title={<>Three steps. One destination.</>}
              lede="Your NEX is a single page that holds your chat, your shop and the way people reach you. Share one link, not five."
            />

            <div className="mt-14 grid md:grid-cols-3 gap-5">
              {[
                {
                  n: '01',
                  t: 'Claim your NEX',
                  d: 'Pick a slug. Your destination lives at a URL people can remember and share.',
                  l: 'Claim yours →',
                  href: '/claim',
                },
                {
                  n: '02',
                  t: 'Share your link',
                  d: 'Drop your NEX link in a bio, a card, an SMS. Anyone can open it on any device.',
                  l: 'See a live NEX →',
                  href: '/alex',
                },
                {
                  n: '03',
                  t: 'People reach you',
                  d: 'Visitors chat, browse your shop and connect — without signing up for anything.',
                  l: 'Open your inbox →',
                  href: '/inbox',
                },
              ].map((s) => (
                <div key={s.n} className="group relative rounded-2xl bg-white/90 backdrop-blur border border-ink-100 p-6 shadow-soft hover:shadow-[0_20px_60px_-30px_rgba(10,11,16,0.35)] hover:-translate-y-0.5 transition">
                  <div className="text-brand-500 font-mono text-xs font-bold tracking-wider">{s.n}</div>
                  <div className="mt-3 text-lg font-bold tracking-tight text-ink-900">{s.t}</div>
                  <div className="mt-2 text-[14px] text-ink-400 leading-relaxed">{s.d}</div>
                  <Link href={s.href} className="mt-5 inline-flex items-center gap-1 text-[13px] font-semibold text-ink-900 hover:text-brand-600 transition">
                    {s.l}
                  </Link>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ NEX CHAT ============ */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-14 lg:gap-20 items-center">
            <div className="order-2 lg:order-1">
              {alex && (
                <PhoneMock
                  variant="chat"
                  ariaLabel="NEX Chat preview — real conversation with a guest visitor"
                  owner={alex}
                  visitor={visitor}
                  products={alexProducts}
                />
              )}
            </div>
            <div className="order-1 lg:order-2">
              <SectionEyebrow>NEX Chat</SectionEyebrow>
              <h2 className="hero-shade mt-3 text-4xl sm:text-5xl font-black tracking-tight text-ink-900 leading-[1.05]">
                Chat with friends.
                <br />
                <span className="text-brand-500">Order food while you&rsquo;re at it.</span>
              </h2>
              <p className="mt-5 text-[15px] text-ink-400 leading-relaxed max-w-lg">
                NEX Chat is for the people in your life — mates planning a night out,
                family across time zones, the restaurant down the road taking your
                order, a maker you want to commission. All in one conversation
                surface, not a contact form. Guests already have an identity, so
                the first message doesn&rsquo;t need an account.
              </p>
              <ul className="mt-6 space-y-3 text-[14px] text-ink-700">
                <FeatureBullet>Hang out, plan, laugh — then switch to shop or order food without leaving the chat</FeatureBullet>
                <FeatureBullet>Guest-first identity — a NEX ID is minted the moment someone arrives</FeatureBullet>
                <FeatureBullet>Online, typing and delivery state right on the conversation rim</FeatureBullet>
                <FeatureBullet>Your inbox follows you across devices once you claim the guest</FeatureBullet>
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/alex" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-ink-900 text-white text-[14px] font-semibold hover:bg-ink-800 transition">
                  Start a chat on /alex
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </Link>
                <Link href="/inbox" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl border border-ink-200 text-ink-900 bg-white/80 backdrop-blur text-[14px] font-semibold hover:bg-white transition">
                  Open your inbox
                </Link>
              </div>
            </div>
          </div>
        </section>

        {/* ============ NEX SHOP ============ */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto grid lg:grid-cols-2 gap-14 lg:gap-20 items-center">
            <div>
              <SectionEyebrow>NEX Shop</SectionEyebrow>
              <h2 className="hero-shade mt-3 text-4xl sm:text-5xl font-black tracking-tight text-ink-900 leading-[1.05]">
                Browse the maker.
                <br />
                <span className="text-brand-500">Order the dinner.</span>
              </h2>
              <p className="mt-5 text-[15px] text-ink-400 leading-relaxed max-w-lg">
                A NEX Shop is not a storefront in a marketplace. It&rsquo;s the
                owner&rsquo;s own destination — a restaurant taking orders, a maker
                showing pieces, a friend sharing what they bake on weekends. You
                see what they offer, and the person behind it is one tap away in
                the same conversation.
              </p>
              <ul className="mt-6 space-y-3 text-[14px] text-ink-700">
                <FeatureBullet>Owner-direct — no intermediary holds your conversation or your relationship</FeatureBullet>
                <FeatureBullet>One destination carries the catalogue, the menu and the inbox</FeatureBullet>
                <FeatureBullet>Ask before you order — a message is always next to the item</FeatureBullet>
              </ul>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/alex" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[14px] font-semibold transition">
                  Browse Alex&rsquo;s shop
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </Link>
              </div>
            </div>
            <div>
              {alex && (
                <PhoneMock
                  variant="shop"
                  ariaLabel="NEX Shop preview — merchant-direct product discovery on a personal destination"
                  owner={alex}
                  visitor={visitor}
                  products={alexProducts}
                />
              )}
            </div>
          </div>
        </section>

        {/* ============ PERSONAL DESTINATION — "One destination. Your choice who connects." ============
            Owner-written copy (2026-12-18). Encodes the NEX principle
            that there are two ways to connect — the shareable NEX link
            and the NEX ID — and that private contact details are not
            automatically exposed to visitors. Privacy wording is
            deliberately bounded: "People you choose to share your NEX
            link or ID with" describes what YOU control, without
            claiming strangers can never discover an ID (NEX discovery
            and permission rules govern that, not marketing copy).
        */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto">
            <div className="rounded-3xl bg-ink-900 text-white overflow-hidden shadow-[0_40px_120px_-40px_rgba(10,11,16,0.6)]">
              <div className="grid lg:grid-cols-[1.1fr_1fr] gap-10 lg:gap-14 p-8 sm:p-12 lg:p-16 items-center">
                <div>
                  <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-[11px] font-medium text-white/80">
                    <span className="w-1.5 h-1.5 rounded-full bg-brand-500" aria-hidden="true" />
                    Your personal destination
                  </div>
                  <h2 className="mt-5 text-4xl sm:text-5xl font-black tracking-tight leading-[1.05]">
                    One destination.
                    <br />
                    <span className="text-brand-500">Your choice who connects.</span>
                  </h2>
                  <p className="mt-5 text-[15px] text-white/70 leading-relaxed max-w-lg">
                    Your NEX brings your chat, shop and personal profile together in one place.
                  </p>
                  <p className="mt-4 text-[15px] text-white/70 leading-relaxed max-w-lg">
                    Share your personal NEX link or NEX ID with the people you want to connect with.
                    They can reach your NEX destination without needing to register.
                  </p>
                  <p className="mt-4 text-[15px] text-white/70 leading-relaxed max-w-lg">
                    Your personal contact number and private account details stay private.
                    You decide who gets your NEX details and who becomes part of your community.
                  </p>

                  {/*
                   * Two "ways to connect" cards — the NEX link and the
                   * NEX ID — plus three operational facts (getting
                   * started, who can find you, where it works). Four
                   * cards arranged in a 2-column grid on wide
                   * viewports. Values stay literal: `nex.app/you` and
                   * `0000` are illustrative placeholders, not promises.
                   */}
                  <div className="mt-8 grid grid-cols-2 gap-3 max-w-md">
                    <Stat label="Your destination" value="nex.app/you" mono />
                    <Stat label="Your NEX ID" value="0000" mono />
                    <Stat label="Getting started" value="guest-first · no signup for visitors" />
                    <Stat label="Who can find you" value="people you share your link or ID with" />
                    <Stat label="Where it works" value="browser · PWA" />
                  </div>

                  <div className="mt-8 text-[13px] font-semibold tracking-wide text-white/90">
                    Your identity. Your privacy. Your community.
                  </div>

                  <div className="mt-6">
                    <Link href="/claim" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white text-ink-900 text-[14px] font-semibold hover:bg-ink-50 transition">
                      Claim your NEX
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                    </Link>
                  </div>
                </div>
                <div>
                  {alex && (
                    <PhoneMock
                      variant="about"
                      ariaLabel="Personal destination preview — ABOUT tab showing who the owner is"
                      owner={alex}
                      visitor={visitor}
                      products={alexProducts}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ============ PERSONALISATION ============ */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto">
            <SectionHeading
              eyebrow="Make it yours"
              title={<>Personalisation that feels like <span className="text-brand-500">you.</span></>}
              lede="Your NEX is a surface, not a template. Choose a theme, pick a preset avatar, set your country, write your about. Every visit lands on your identity — not ours."
            />
            <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                { t: 'Chat themes', d: 'Pick a conversation palette that matches your identity.' },
                { t: 'Preset avatars', d: 'A library of ready-to-wear NEX avatars — or your own.' },
                { t: 'Country & currency', d: 'The right flag and the right prices for your region.' },
                { t: 'About panel', d: 'A few lines, a location pin, your socials. No noise.' },
              ].map((p) => (
                <div key={p.t} className="rounded-2xl bg-white/90 backdrop-blur border border-ink-100 p-5 shadow-soft">
                  <div className="text-[13px] font-bold text-ink-900">{p.t}</div>
                  <div className="mt-1.5 text-[13px] text-ink-400 leading-relaxed">{p.d}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ WHY NEX IS DIFFERENT ============ */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto">
            <SectionHeading
              eyebrow="Why NEX is different"
              title={<>Not another app. <span className="text-brand-500">A destination.</span></>}
              lede="NEX isn't a feed, a marketplace or a messenger. It's a personal destination — a single surface that carries your conversations, your shop and the way the world reaches you."
            />
            <div className="mt-14 grid md:grid-cols-2 gap-5">
              {[
                {
                  t: 'Friends, food and shops on one page',
                  d: 'Chat to mates, order dinner and browse a maker&rsquo;s shop without switching apps. Context never travels.',
                },
                {
                  t: 'Share one link, not five',
                  d: 'Your NEX URL replaces a bio full of platform handles that nobody reads.',
                },
                {
                  t: 'Visitors reach you without an account',
                  d: 'A guest identity is minted on arrival. They can message you before they sign up — because they don&rsquo;t have to.',
                },
                {
                  t: 'Discover people, places and products',
                  d: 'Follow a NEX link the way you&rsquo;d follow a trail — friend, café, maker, back to friend.',
                },
              ].map((b) => (
                <div key={b.t} className="rounded-2xl bg-white/90 backdrop-blur border border-ink-100 p-6 shadow-soft">
                  <div className="flex items-start gap-3">
                    <div className="mt-1 w-2 h-2 rounded-full bg-brand-500" aria-hidden="true" />
                    <div>
                      <div className="text-[15px] font-bold text-ink-900">{b.t}</div>
                      <div className="mt-1.5 text-[14px] text-ink-400 leading-relaxed" dangerouslySetInnerHTML={{ __html: b.d }} />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ FINAL CTA ============ */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-4xl mx-auto text-center">
            <div className="rounded-3xl bg-white/90 backdrop-blur border border-ink-100 p-10 sm:p-14 shadow-[0_40px_120px_-40px_rgba(10,11,16,0.35)]">
              <div className="mx-auto w-14 h-14 rounded-2xl bg-brand-500 text-white grid place-items-center text-2xl font-black shadow-[0_10px_30px_-10px_rgba(255,114,0,0.6)]">
                N
              </div>
              <h2 className="hero-shade mt-6 text-4xl sm:text-5xl font-black tracking-tight text-ink-900 leading-[1.05]">
                Your world. <span className="text-brand-500">One NEX.</span>
              </h2>
              <p className="mt-4 text-[15px] text-ink-400 max-w-xl mx-auto">
                Explore a live destination, open your inbox, or claim your own NEX URL and start sharing.
              </p>
              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center sm:justify-center gap-3">
                <Link href="/alex" className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[15px] font-semibold shadow-[0_10px_30px_-10px_rgba(255,114,0,0.6)] transition">
                  Explore /alex
                </Link>
                <Link href="/claim" className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-ink-900 hover:bg-ink-800 text-white text-[15px] font-semibold transition">
                  Claim your NEX
                </Link>
                <Link href="/inbox" className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white border border-ink-200 text-ink-900 text-[15px] font-semibold hover:bg-ink-50 transition">
                  Your inbox
                </Link>
              </div>
              <div className="mt-6 text-[12px] text-ink-400">
                Visiting as <span className="font-mono text-ink-900">{visitor.nexId}</span> · {visitor.state === 'guest' ? 'guest — no registration needed' : visitor.state}
              </div>
            </div>
          </div>
        </section>

        {/* ============ FOOTER ============ */}
        <footer className="relative pt-14 pb-10 px-5 sm:px-8 border-t border-ink-100/70 bg-white/70 backdrop-blur">
          <div className="max-w-6xl mx-auto grid md:grid-cols-3 gap-8 text-[13px]">
            <div>
              <div className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-brand-500 text-white grid place-items-center text-sm font-black">N</span>
                <span className="font-black tracking-tight text-ink-900">NEX</span>
              </div>
              <p className="mt-3 text-ink-400 leading-relaxed">
                Your personal destination for chat, shopping and connections.
              </p>
            </div>
            <FooterCol title="Product" links={[
              { label: 'Explore a NEX', href: '/alex' },
              { label: 'Your inbox', href: '/inbox' },
              { label: 'How NEX works', href: '#how' },
            ]}/>
            <FooterCol title="Your NEX" links={[
              { label: 'Sign in / claim', href: '/claim' },
              { label: 'Plans', href: '/plans' },
              { label: 'Offers', href: '/offers' },
            ]}/>
          </div>
          {/* Centered Terms · Privacy — always present in the footer area. */}
          <div className="max-w-6xl mx-auto mt-10 flex items-center justify-center gap-2 text-[13px] font-semibold text-ink-700">
            <Link href="/terms" className="hover:text-brand-600 transition">Terms</Link>
            <span aria-hidden="true" className="text-ink-300">·</span>
            <Link href="/privacy" className="hover:text-brand-600 transition">Privacy</Link>
          </div>
          <div className="max-w-6xl mx-auto mt-6 pt-6 border-t border-ink-100/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-ink-400">
            <div>© {new Date().getFullYear()} NEX. All rights reserved.</div>
            <div className="font-mono">
              You: <span className="text-ink-700">{visitor.nexId}</span> · {visitor.state}
            </div>
          </div>
        </footer>
      </main>
    </>
  );
}

/* ---------- small presentational helpers ---------- */

function SectionHeading({
  eyebrow,
  title,
  lede,
}: {
  eyebrow: string;
  title: React.ReactNode;
  lede: string;
}) {
  return (
    <div className="max-w-2xl">
      <SectionEyebrow>{eyebrow}</SectionEyebrow>
      <h2 className="hero-shade mt-3 text-4xl sm:text-5xl font-black tracking-tight text-ink-900 leading-[1.05]">
        {title}
      </h2>
      <p className="mt-5 text-[15px] text-ink-400 leading-relaxed">{lede}</p>
    </div>
  );
}

function SectionEyebrow({ children }: { children: React.ReactNode }) {
  return (
    <div className="text-[11px] uppercase tracking-[0.18em] font-bold text-brand-600">
      {children}
    </div>
  );
}

function FeatureBullet({ children }: { children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
      <span className="leading-relaxed">{children}</span>
    </li>
  );
}

function Stat({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="rounded-xl bg-white/5 border border-white/10 px-3 py-2.5">
      <div className="text-[9px] uppercase tracking-wider text-white/50 font-bold">{label}</div>
      <div className={'mt-0.5 text-[13px] font-semibold text-white ' + (mono ? 'font-mono' : '')}>{value}</div>
    </div>
  );
}

function FooterCol({
  title,
  links,
}: {
  title: string;
  links: Array<{ label: string; href: string }>;
}) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-wider font-bold text-ink-900">{title}</div>
      <ul className="mt-3 space-y-2">
        {links.map((l) => (
          <li key={l.label}>
            <Link href={l.href} className="text-ink-400 hover:text-ink-900 transition">
              {l.label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
