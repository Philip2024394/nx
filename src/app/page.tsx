import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getOrCreateVisitor } from '@/lib/session/session';
import { CTAPillLink, ShieldCheckGlyph } from '@/components/ui/CTAPill';
import { getSignedInSession } from '@/lib/session/signed-in';
import { getUserBySlug, listProductsByShop } from '@/lib/data/store';
import { listHqManagedUsers } from '@/lib/hq/accounts/store';
import type { AddToCallContact } from '@/components/call-centre/AddToCallModal';
import LandingNav from '@/components/landing/LandingNav';
import MobileSplash from '@/components/landing/MobileSplash';
import PhoneFrame from '@/components/PhoneFrame';
import { Sample2InstallButton } from '@/lib/sample-2/InstallButton';
import PhoneMock from '@/components/landing/PhoneMock';
import type { ScriptedMessage } from '@/lib/preview-mode';
import type { ContactRow } from '@/components/ContactsDrawer';
import WhatsNext from '@/components/landing/WhatsNext';
import { listDoorKnockerPackages } from '@/lib/door-knocker/pricing';
import { loadMenuPackages, loadMenuInbox } from '@/lib/menu/actions';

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
  // ---- Owner directive 2026-12-19: mobile splash + direct app entry.
  //
  // (1) Resolve the signed-in session server-side BEFORE any client
  //     JS runs. If the visitor is credential-authenticated, redirect
  //     straight into their NEX destination (Chat opens by default
  //     per PersonalDestination's `initialTab`). No splash.
  //
  //     Today `getSignedInSession()` always returns null — credential
  //     auth is not yet implemented (see src/lib/session/signed-in.ts
  //     for the full honest explanation). The redirect path is wired
  //     so that the moment that function returns a real session, the
  //     bypass works without any caller changes.
  //
  //     This is a server-side check. We never trust a client-supplied
  //     "signed in" flag — the directive calls this out explicitly
  //     (§7, security and routing).
  //
  // (2) The signed-in redirect lands on the user's own NEX slug when
  //     available, otherwise on `/alex` as a fallback demo. A real
  //     credential-auth implementation can override this by returning
  //     a richer session object (last-visited destination, etc.).
  const session = await getSignedInSession();
  if (session) {
    const target = session.slug ? `/${session.slug}` : '/alex';
    redirect(target);
  }

  // Minting the guest identity here (if absent) means every NEX visitor
  // leaves the landing page already holding a guest cookie — share
  // links then "just work" without a second redirect.
  const visitor = await getOrCreateVisitor();

  // Pre-resolve Packages + Inbox server-side for the preview chassis.
  //
  // Owner directive 2026-12-22 turns the preview-chassis Packages and
  // Inbox placeholders into the real NEX windows, while the owner-sealed
  // 2026-12-18 preview-mode doctrine forbids runtime network calls from
  // the preview chassis. Resolving the server actions here on the server
  // component and threading the results through <PhoneMock> →
  // <PersonalDestination> → <MenuPage> → <MenuPageLiveBody> as seed props
  // satisfies both: the data lands in the server-rendered HTML and the
  // live-body skips its useEffect fetch when seeded.
  //
  // Both actions are visitor-scoped via `getOrCreateVisitor()`, so the
  // Inbox always shows the arriving guest's OWN conversations (typically
  // empty on first touch — honest, not invented) and Packages always
  // shows the guest's own entitlement/market snapshot.
  const packagesSnapshot = await loadMenuPackages();
  const inboxSnapshot = await loadMenuInbox();

  // HQ-managed operational accounts — used as the Call Centre dev contact
  // pool so the Add-to-call modal has real seeded names to pick from.
  // Honest scope: these are NOT the visitor's own contacts (no visitor
  // address-book is wired yet); they're the HQ-seeded directory accounts
  // that already power the rest of the dev build.
  const hqAccounts = await listHqManagedUsers();
  const callCentreContacts: AddToCallContact[] = hqAccounts.map((u) => ({
    id: u.id,
    displayName: u.displayName,
    nexHandle: u.slug ?? u.nexId ?? null,
    imageUrl: u.profileImage ?? null,
  }));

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

  // Clare is the hero's destination owner (owner directive 2026-12-20).
  // We fetch her real seeded record and her real published products so
  // every tab inside the hero's PhoneMock (Shop / About / Location /
  // Profile) hydrates against Clare's data — not Alex's with a display
  // override. `/alex` remains the canonical "Open live demo" link.
  const clare = await getUserBySlug('clare');
  const clareProducts = clare
    ? await listProductsByShop(clare.id, { onlyPublished: true })
    : [];

  /*
   * Hero chat script — owner-authored friends-and-family conversation
   * (2026-12-19). Rendered INSIDE the real NEX chat UI by seeding the
   * preview-mode ChatView's initial messages state. The real `Message`
   * schema is unchanged — these rows share the same shape the server
   * returns, so the existing BubbleShell + MessageBubble renderers
   * paint the hero bubbles identically to any live conversation.
   *
   * `senderUserId` points at either the visitor (→ right-aligned
   * "mine" bubble, labelled "You") or the destination owner (→ left-
   * aligned incoming bubble, labelled with `owner.displayName`). To
   * make the hero read as "Clare → You" the owner-side `senderUserId`
   * points at the real Clare record fetched above.
   */
  const heroChatBaseIso = Date.now() - 2 * 60 * 1000; // ~2 min ago
  const heroChatScript: ScriptedMessage[] = clare
    ? [
        // Earlier, scroll-only context so the container clearly has
        // "more above" when the visitor first lands — demonstrates
        // that the chat container scrolls up/down inside the standard
        // size (owner directive 2026-12-19).
        {
          id: 'hero-m0a',
          senderUserId: visitor.id,
          body: 'Morning! \u2600\uFE0F',
          createdAt: new Date(heroChatBaseIso - 11 * 60 * 1000).toISOString(),
        },
        {
          id: 'hero-m0b',
          senderUserId: clare.id,
          body: 'Morning you \uD83D\uDE0A How was the run yesterday?',
          createdAt: new Date(heroChatBaseIso - 10 * 60 * 1000).toISOString(),
        },
        {
          id: 'hero-m0c',
          senderUserId: visitor.id,
          body: 'Good! A bit soggy though haha. Finished the loop by the canal.',
          createdAt: new Date(heroChatBaseIso - 9 * 60 * 1000).toISOString(),
        },
        {
          id: 'hero-m0d',
          senderUserId: clare.id,
          body: 'Nice one. I keep meaning to join you \uD83D\uDE05',
          createdAt: new Date(heroChatBaseIso - 8 * 60 * 1000).toISOString(),
        },
        {
          id: 'hero-m0e',
          senderUserId: visitor.id,
          body: 'Saturday? I\u2019ll bring coffee after \u2615',
          createdAt: new Date(heroChatBaseIso - 7 * 60 * 1000).toISOString(),
        },
        {
          id: 'hero-m0f',
          senderUserId: clare.id,
          body: 'Deal \uD83E\uDD1D',
          createdAt: new Date(heroChatBaseIso - 6 * 60 * 1000).toISOString(),
        },
        // Owner-authored opening pair — the content specifically asked
        // for. Lives at the BOTTOM so it\u2019s what\u2019s visible without
        // scrolling, with the rest reachable by scrolling up.
        {
          id: 'hero-m1',
          senderUserId: clare.id,
          body: 'Hey! You up for a bite to eat later? Or maybe a little shopping at the mall? I need a new outfit for next week \uD83D\uDE02',
          createdAt: new Date(heroChatBaseIso - 90_000).toISOString(),
        },
        {
          id: 'hero-m2',
          senderUserId: visitor.id,
          body: 'Love to! \u2764\uFE0F But Mum\u2019s just popped over. Maybe later?',
          createdAt: new Date(heroChatBaseIso - 60_000).toISOString(),
        },
        {
          id: 'hero-m3',
          senderUserId: clare.id,
          body: 'No worries! Have a look at the NEX Shop though \u2014 you can find some lovely outfits and order food nearby too. \uD83D\uDE0D',
          createdAt: new Date(heroChatBaseIso - 30_000).toISOString(),
        },
        {
          id: 'hero-m4',
          senderUserId: visitor.id,
          body: 'Oh nice! Send me the link \uD83D\uDC40',
          createdAt: new Date(heroChatBaseIso).toISOString(),
        },
      ]
    : [];

  /*
   * Mock contact list for the Personal Destination section's PhoneMock.
   * Shown only inside the preview chassis so landing visitors can
   * "feel what it's like with contacts" (owner directive 2026-12-19).
   * Not persisted anywhere; the whole array lives in server-rendered
   * markup and is handed to the ContactsDrawer via `demoContacts`.
   * Names/IDs are illustrative — no real user is referenced.
   *
   * `userId` carries a `demo-` prefix so a future engineer can grep for
   * it and confirm these rows never reached a production code path.
   * `acceptedAt` uses offsets from "now" so the recency sort feels
   * natural rather than frozen in time.
   */
  const now = Date.now();
  const since = (mins: number) => new Date(now - mins * 60 * 1000).toISOString();
  const personalDestinationDemoContacts: ContactRow[] = [
    {
      userId: 'demo-contact-clare',
      nexId: 'NX-104827',
      slug: null,
      displayName: 'Clare Davies',
      state: 'claimed',
      // Preset avatars from `/public/avatar-presets/` give the preview
      // contacts real faces instead of initials — owner directive
      // 2026-12-19. These are the same presets a claimed user can pick
      // during claim, so the mock list reads like real NEX community.
      profileImage: '/avatar-presets/av1.png',
      acceptedAt: since(45),
      // Online, two unread, no shop — "friend who messaged you".
      isOnline: true,
      unreadCount: 2,
    },
    {
      userId: 'demo-contact-marco',
      nexId: 'NX-291043',
      slug: 'marco',
      displayName: 'Marco Rossi',
      state: 'claimed',
      profileImage: '/avatar-presets/av2.png',
      acceptedAt: since(180),
      // Online shop-owner with unread — shows both the green rim AND
      // the cart icon, demonstrating the two row affordances together.
      isOnline: true,
      unreadCount: 5,
      hasShop: true,
      shopSlug: 'marco',
    },
    {
      userId: 'demo-contact-aisha',
      nexId: 'NX-367218',
      slug: 'aisha',
      displayName: 'Aisha Patel',
      state: 'claimed',
      profileImage: '/avatar-presets/av3.png',
      acceptedAt: since(60 * 24),
      // Offline shop-owner — cart visible, no rim, no unread. Shows a
      // visitor they can jump straight to a shop even when the owner
      // is away.
      isOnline: false,
      hasShop: true,
      shopSlug: 'aisha',
    },
    {
      userId: 'demo-contact-jin',
      nexId: 'NX-458190',
      slug: null,
      displayName: 'Jin Park',
      state: 'claimed',
      profileImage: '/avatar-presets/av4.png',
      acceptedAt: since(60 * 24 * 2),
      // Offline, no shop — baseline resting state.
      isOnline: false,
    },
    {
      userId: 'demo-contact-sophie',
      nexId: 'NG-612355',
      slug: null,
      displayName: 'Sophie Laurent',
      state: 'guest',
      profileImage: '/avatar-presets/av5.png',
      acceptedAt: since(60 * 24 * 3),
      // Offline guest with one unread — demonstrates the pill on a
      // guest row (no shop, no rim, dark-red count only).
      isOnline: false,
      unreadCount: 1,
    },
  ];

  /*
   * Hero destination owner: Clare's real seeded record (owner directive
   * 2026-12-20). Every tab inside the hero PhoneMock (Shop / About /
   * Location / Profile) hydrates against her real data — displayName,
   * profileImage, about copy, location, socials and her two products
   * all flow from `getUserBySlug('clare')` + `listProductsByShop`.
   */
  const heroOwner = clare;

  return (
    <>
      {/*
        NEX HOME — single canonical entry (owner directive 2026-12-31,
        supersedes the 2026-12-19 mobile-only clause).

        The new NEX Chat home now ships to EVERY viewport. On narrow
        screens it fills the device edge-to-edge; on tablet/desktop
        (sm+) the home is wrapped in a real iPhone bezel just like the
        internal (chassis) screens, so navigating from `/` into any
        signed-in surface no longer "jumps to another desktop screen".
        The outer <main> stays transparent and body-level — the
        globals.css cinematic skyline + drifting cloud layers paint
        through to fill the gutters around the phone.

        `lockDesktopAspect` + `desktopWidthClass="sm:w-[420px]"` pin
        the bezel to a static 9:19.5 panel (~420×910 px); the inner
        scroll wrapper lets MobileSplash's chat list scroll inside the
        panel without resizing the bezel. `transparentInner` drops the
        default white frosted wash so the splash wallpaper shows
        through. `hideLeftButtons` hides the sign-out / help chrome
        on the public home — those are internal-only.

        The signed-in auto-redirect fires before this renders (see top
        of this function), so this is reached only by unsigned
        visitors.
      */}
      <main className="relative min-h-screen sm:flex sm:min-h-screen sm:items-center sm:justify-center">
        <div className="relative w-full sm:w-auto sm:-my-10 sm:scale-[0.88] sm:origin-center">
          <PhoneFrame
            transparentInner
            hideLeftButtons
            lockDesktopAspect
            desktopWidthClass="sm:w-[420px]"
          >
            <div className="relative flex w-full flex-col sm:absolute sm:inset-0 sm:overflow-y-auto">
              <MobileSplash
                callContacts={callCentreContacts}
                visitorName={visitor.displayName ?? 'You'}
                visitorImage={visitor.profileImage ?? null}
              />
            </div>
          </PhoneFrame>
        </div>

        {/* Desktop/tablet-only bottom-LEFT "Download to screen" install
            badge-button. Same treatment as the (chassis) layout — owner
            directive 2027-01-02: the home page was missing the install
            affordance and the bottom-right brand signature that every
            other NX screen shows, because `/` has its own wrapper
            instead of the (chassis) layout. Portaled to document.body
            via `placement="desktop-brand"` so the fixed positioning
            escapes the `sm:scale-[0.88]` transform. Hidden on mobile. */}
        <Sample2InstallButton
          brandMark="N"
          brandLabel="nexapp.id"
          subtitle="Download to screen"
          placement="desktop-brand"
          disableWiggle
        />

        {/* Desktop/tablet-only brand signature, bottom-right of the
            surround. Mirrors the (chassis) layout pattern — the "N"
            monogram and "nexapp.id" wordmark sit on the same horizontal
            row at `bottom-8`, aligned with the install button on the
            opposite corner. Hidden on mobile (`hidden sm:flex`) where
            the phone content fills the screen edge-to-edge. */}
        <div
          aria-hidden="true"
          className="pointer-events-none fixed bottom-8 right-8 z-20 hidden items-center gap-3 drop-shadow-[0_6px_20px_rgba(0,0,0,0.7)] sm:flex"
        >
          <span
            className="flex h-12 w-12 items-center justify-center rounded-2xl text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_8px_22px_rgba(255,120,30,0.45)]"
            style={{
              backgroundImage: 'linear-gradient(135deg, #ff8a2a 0%, #ff5a00 100%)',
              fontFamily: 'serif',
              fontStyle: 'italic',
              fontWeight: 900,
              fontSize: 26,
              letterSpacing: '-0.02em',
            }}
          >
            N
          </span>
          <span
            className="whitespace-nowrap bg-gradient-to-b from-[#ffb45a] to-[#ff5a00] bg-clip-text text-[36px] font-black italic leading-none text-transparent"
            style={{ letterSpacing: '-0.015em' }}
          >
            nexapp.id
          </span>
        </div>
      </main>

      {/*
        LEGACY DESKTOP MARKETING — fully hidden (owner directive
        2026-12-31). The previous multi-page landing is preserved
        in-source as an archival reference; `hidden` means it never
        renders. Nothing below this point ships to users.
      */}
      <div className="hidden">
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
              <div className="relative mt-5 inline-block max-w-xl lg:max-w-none rounded-2xl bg-ink-900/85 backdrop-blur-sm text-white/90 text-[15px] sm:text-base leading-relaxed px-5 py-4 md:pr-[150px] lg:pr-[180px] shadow-[0_20px_60px_-30px_rgba(10,11,16,0.55)] space-y-3 text-left">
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
                <h2 className="whitespace-nowrap text-sm sm:text-lg md:text-xl lg:text-2xl font-bold text-brand-500 tracking-tight">This is NEX. A whole new way to connect.</h2>
                {/* Decorative streetwear character in the lower-right corner
                    of the dark hero card. Hidden on narrow screens where
                    there isn't room; the `md:pr-[150px]` gutter on the
                    parent reserves space for the figure at md+ so copy
                    doesn't flow underneath it. Transparent PNG, fully
                    aria-hidden since it carries no information. */}
                <img
                  src="/whatsnext-skater-coding.png"
                  alt=""
                  aria-hidden="true"
                  className="hidden md:block absolute bottom-0 right-2 w-[130px] lg:w-[160px] pointer-events-none select-none drop-shadow-[0_10px_20px_rgba(0,0,0,0.45)]"
                />
              </div>

              <div className="mt-8 flex flex-col sm:flex-row items-stretch sm:items-center gap-3 sm:justify-start justify-center">
                <CTAPillLink href="/alex">
                  Explore NEX
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </CTAPillLink>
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
               * Hero mock shows a SCRIPTED friends-and-family chat
               * (owner directive 2026-12-19) rendered INSIDE the REAL
               * NEX chat UI. The outer screen / chat container / tab
               * bar / header / composer all match every other page —
               * only the message bodies are supplied up front via
               * `scriptedMessages`, which seeds the real ChatView's
               * initial state in preview mode.
               *
               * No change to the Message schema, chat behaviour,
               * database, migrations, or authentication — see the
               * `PreviewModeProvider` + ChatView useEffect in
               * `PersonalDestination.tsx`.
               *
               * `heroOwner` is Clare's real seeded record — every tab
               * inside the chassis (Shop / About / Location / Profile)
               * hydrates against her real data, not an Alex alias.
               */}
              {heroOwner && (
                <PhoneMock
                  variant="chat"
                  ariaLabel="Interactive preview — a friendly NEX chat between Clare and you"
                  owner={heroOwner}
                  visitor={visitor}
                  products={clareProducts}
                  scriptedMessages={heroChatScript}
                  packagesSnapshot={packagesSnapshot}
                  inboxSnapshot={inboxSnapshot}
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

            {/*
             * Shop-activation CTA under the How-it-works heading.
             * Deliberately a plain pill above the three step cards:
             * not a hero redesign, not a fourth step, just a direct
             * entry into /packages for owners who already know they
             * want to activate. Owner-approved 2026-12-19.
             */}
            <div className="mt-6">
              <CTAPillLink href="/packages">
                Activate your shop
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
              </CTAPillLink>
            </div>

            <div className="mt-14 grid md:grid-cols-3 gap-5">
              {[
                {
                  n: '01',
                  t: 'Claim your NEX',
                  d: 'Pick a slug. Your destination lives at a URL people can remember and share.',
                  l: 'Claim yours →',
                  href: '/claim',
                  img: '/how-step-01-claim.png',
                },
                {
                  n: '02',
                  t: 'Share your link',
                  d: 'Drop your NEX link in a bio, a card, an SMS. Anyone can open it on any device.',
                  l: 'See a live NEX →',
                  href: '/alex',
                  img: '/how-step-02-share.png',
                },
                {
                  n: '03',
                  t: 'People reach you',
                  d: 'Visitors chat, browse your shop and connect — without signing up for anything.',
                  /* Step 3 CTA used to be "Open your inbox" but a landing
                     visitor doesn't have an inbox yet — owner directive
                     2026-12-19. Pointing to /claim instead makes the end
                     of the funnel land on the conversion action. */
                  l: 'Claim your NEX →',
                  href: '/claim',
                  img: '/how-step-03-connect.png',
                },
              ].map((s) => (
                <div key={s.n} className="group relative rounded-2xl overflow-hidden aspect-[9/16] bg-ink-100 shadow-soft hover:shadow-[0_20px_60px_-30px_rgba(10,11,16,0.35)] hover:-translate-y-0.5 transition">
                  {/*
                   * The poster image is the complete step card — step
                   * number, headline and body copy are baked into the
                   * artwork (owner-approved tall posters 2026-12-19,
                   * supersedes the landscape + gradient overlay). The
                   * HTML overlay that used to render s.n / s.t / s.d
                   * is intentionally removed so we don't double-print
                   * the same words on top of their painted versions.
                   */}
                  {/*
                   * Accessibility: the poster IS an image-of-text, so
                   * the alt attribute carries the full semantic content
                   * (WCAG 1.1.1 — images of text must expose the text).
                   * This keeps the headline + body searchable and read
                   * aloud by assistive tech without a duplicate sr-only
                   * span fighting the alt for the same words.
                   */}
                  <img
                    src={s.img}
                    alt={`Step ${s.n}. ${s.t}. ${s.d}`}
                    className="absolute inset-0 w-full h-full object-cover select-none"
                    loading="lazy"
                    decoding="async"
                  />
                  {/* CTA button pinned to the lower-right of the banner.
                      Owner directive 2026-12-19. Orange brand pill with
                      heavy shadow for separation from the photo. */}
                  <CTAPillLink href={s.href} className="absolute bottom-4 right-4" compact>
                    {s.l}
                  </CTAPillLink>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ============ NEX CREATORS DIRECTORY ENTRY ============
            Lightweight tile so the directory has a canonical "Creators"
            route to send people to (and so /creator's Back button has
            a real destination). Deliberately lighter padding than its
            heavy neighbours — reads as a bridging tile, not a full
            marketing section. Owner-approved option "c" 2026-12-26. */}
        <section className="relative py-12 sm:py-16 px-5 sm:px-8">
          <div className="max-w-3xl mx-auto">
            <Link
              href="/creator"
              className="group block rounded-2xl border border-ink-100 bg-white p-6 sm:p-8 shadow-soft hover:shadow-[0_20px_60px_-30px_rgba(10,11,16,0.35)] hover:-translate-y-0.5 transition"
            >
              <div className="flex items-start justify-between gap-6">
                <div className="flex-1 min-w-0">
                  <div className="text-[11px] uppercase tracking-wider text-brand-600 font-bold">
                    NEX Creators
                  </div>
                  <h2 className="mt-2 text-xl sm:text-2xl font-bold text-ink-900 leading-tight">
                    Hire creators for professional work
                  </h2>
                  <p className="mt-2 text-sm text-ink-600 leading-snug">
                    Commission styling, video, photography and more. Browse creator feeds, hire an advertised gig, or send a custom brief for anything else they can do.
                  </p>
                </div>
                <span className="flex-none inline-flex items-center justify-center gap-2 rounded-full px-5 py-2 text-white font-semibold text-sm bg-gradient-to-b from-amber-300 via-brand-500 to-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.45),inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(0,0,0,0.12)] group-hover:from-amber-200 transition">
                  Open Creators
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </span>
              </div>
            </Link>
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
                  /*
                   * Seed the chat view with the same owner-authored
                   * "bite to eat / little shopping / order food nearby"
                   * conversation the hero uses — without this prop the
                   * real ChatView falls through to the empty first-
                   * arrival thread and the mock reads as a blank screen
                   * next to a headline that talks about chat bubbles.
                   * Owner is Alex here (not the hero's "Clare" alias),
                   * so the visitor sees a different correspondent name
                   * than the hero, reinforcing that NEX Chat is a real
                   * surface that works with any owner.
                   */
                  scriptedMessages={heroChatScript}
                  packagesSnapshot={packagesSnapshot}
                  inboxSnapshot={inboxSnapshot}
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
              <BodyCard>
                <p>
                  NEX Chat is for the people in your life — mates planning a night out,
                  family across time zones, the restaurant down the road taking your
                  order, a maker you want to commission. All in one conversation
                  surface, not a contact form. Guests already have an identity, so
                  the first message doesn&rsquo;t need an account.
                </p>
                <ul className="space-y-3 text-[14px]">
                  <FeatureBullet>Hang out, plan, laugh — then switch to shop or order food without leaving the chat</FeatureBullet>
                  <FeatureBullet>Guest-first identity — a NEX ID is minted the moment someone arrives</FeatureBullet>
                  <FeatureBullet>Online, typing and delivery state right on the conversation rim</FeatureBullet>
                  <FeatureBullet>Your inbox follows you across devices once you claim the guest</FeatureBullet>
                </ul>
                <img
                  src="/feature-chat-order-food.png"
                  alt="NEX Chat — friends planning a lunch order in a group conversation"
                  className="mt-6 w-full h-auto rounded-2xl"
                />
              </BodyCard>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/alex" className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-ink-900 text-white text-[14px] font-semibold hover:bg-ink-800 transition">
                  Start a chat on /alex
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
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
                Find the local business.
                <br />
                <span className="text-brand-500">Discover the world.</span>
              </h2>
              <BodyCard>
                <p>
                  A NEX Shop isn&rsquo;t a storefront buried inside a marketplace.
                  It&rsquo;s the owner&rsquo;s own destination — a restaurant taking
                  orders, a maker showcasing their work, a local business serving its
                  community, or a creator sharing something with the world.
                </p>
                <p>
                  Discover businesses nearby or explore makers and shops anywhere in
                  the world. Wherever you find them, the experience stays the same:
                  see what they offer, connect directly with the owner, and continue
                  the conversation inside NEX.
                </p>
                <ul className="space-y-3 text-[14px]">
                  <FeatureBullet>Discover without borders — find local businesses or explore shops anywhere in the world</FeatureBullet>
                  <FeatureBullet>Owner-direct — no intermediary owns your conversation or your relationship</FeatureBullet>
                  <FeatureBullet>One destination — the catalogue, menu, products and inbox arrive together</FeatureBullet>
                  <FeatureBullet>Ask before you order — a message is always next to the item</FeatureBullet>
                </ul>
              </BodyCard>
              <div className="mt-8 flex flex-wrap gap-3">
                <CTAPillLink href="/alex">
                  Browse Alex&rsquo;s shop
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                </CTAPillLink>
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
                  packagesSnapshot={packagesSnapshot}
                  inboxSnapshot={inboxSnapshot}
                />
              )}
            </div>
          </div>
        </section>

        {/* ============ DOOR KNOCKER ============
            NEX-run introduction service for shop owners (Door Knocker V1,
            owner-authorised 2026-12-19, public-facing batch). Section
            sits after NEX SHOP so it reads as a continuation of the
            shop-owner value proposition. Purchase is disabled on this
            build — this section is promotional only; conversion happens
            on /packages and /checkout/door-knocker (both of which carry
            the same disabled-purchase posture). */}
        <section className="relative py-20 sm:py-28 px-5 sm:px-8">
          <div className="max-w-6xl mx-auto">
            {/* Tinted container (owner direction 2026-12-22): the Door
                Knocker lede + 3 image tiles sit inside a single dark
                tinted-black container tinged with brand orange, matching
                the rest of the NEX section cards. Posters inside render
                at natural full height/width — no aspect-ratio crop, no
                letterboxing — so the supplied artwork fills each tile. */}
            <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-ink-900 via-ink-900 to-[rgba(255,114,0,0.18)] p-6 sm:p-10 shadow-[0_30px_80px_-40px_rgba(10,11,16,0.55)]">
              <div className="max-w-2xl">
                <div className="text-[11px] uppercase tracking-[0.18em] font-bold text-brand-500">
                  Door Knocker
                </div>
                <h2 className="mt-3 text-4xl sm:text-5xl font-black tracking-tight text-white leading-[1.05]">
                  Open doors for your shop.{' '}
                  <span className="text-brand-500">NEX does the knocking.</span>
                </h2>
                <p className="mt-5 text-[15px] text-white/80 leading-relaxed">
                  Door Knocker is a NEX-run introduction service. Pick a
                  package — Starter 100 doors, Professional 200, Elite
                  300 — and we knock. Every door that opens is a direct
                  chat line into your NEX destination. We promise the
                  door opens; we don&apos;t promise every person wants
                  to chat. The ones who do get your full shop.
                </p>
              </div>

              <div className="mt-10 grid md:grid-cols-3 gap-5">
                {listDoorKnockerPackages().map((pkg) => {
                  const posterSrc = `/door-knocker/${pkg.id}-poster.png`;
                  return (
                    <article
                      key={pkg.id}
                      className="group flex flex-col overflow-hidden rounded-2xl bg-white/5 ring-1 ring-white/10 shadow-soft transition hover:-translate-y-0.5 hover:shadow-[0_18px_50px_-18px_rgba(0,0,0,0.45)]"
                    >
                      <Link
                        href={`/checkout/door-knocker?package=${pkg.id}`}
                        aria-label={`View ${pkg.name} Door Knocker package details and purchase`}
                        className="block w-full"
                      >
                        <img
                          src={posterSrc}
                          alt={pkg.imageAlt}
                          className="block w-full h-auto select-none"
                          loading="lazy"
                          decoding="async"
                        />
                      </Link>
                      <div className="p-4">
                        <CTAPillLink
                          href={`/checkout/door-knocker?package=${pkg.id}`}
                          className="w-full"
                        >
                          View details &amp; purchase
                          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                        </CTAPillLink>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            <div className="mt-8 rounded-2xl bg-ink-900 text-white p-6 sm:p-7 shadow-[0_30px_80px_-40px_rgba(10,11,16,0.55)]">
              <div className="grid sm:grid-cols-[1.4fr_1fr] gap-5 sm:gap-8 items-start">
                <div>
                  <h3 className="text-xl sm:text-2xl font-black tracking-tight">
                    Why Door Knocker
                  </h3>
                  <ul className="mt-4 space-y-2.5 text-[14px] text-white/80 leading-relaxed">
                    <li className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" />
                      <span>NEX runs the introductions and the administration on your behalf — your shop stays focused on serving the people who arrive.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" />
                      <span>Your NEX destination is the landing point. Every conversation we start lives in the inbox you already use.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" />
                      <span>Completion within <strong>72 hours</strong> of the campaign brief being formally accepted, once payment is in place.</span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" />
                      <span>Available in every market the platform supports. Pick your country at the campaign brief step.</span>
                    </li>
                  </ul>
                  <p className="mt-4 text-[11px] text-white/55 leading-relaxed max-w-md">
                    Door Knocker is an introduction service. We don&rsquo;t promise
                    guaranteed responses, leads, sales or conversions — outcomes
                    depend on your shop, your products and the market.
                  </p>
                </div>
                <div className="flex flex-col gap-3 sm:items-end">
                  <CTAPillLink href="/door-knocker">
                    View Door Knocker packages
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                  </CTAPillLink>
                  <Link
                    href="/checkout/door-knocker"
                    className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white text-[14px] font-semibold transition"
                  >
                    Configure a campaign
                  </Link>
                  <div className="text-[11px] text-white/55 text-right max-w-xs sm:text-right">
                    Purchase is disabled on this build. No charge is taken; no campaign is created.
                  </div>
                </div>
              </div>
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
                  <h2 className="mt-5 text-3xl sm:text-4xl font-black tracking-tight leading-[1.05] whitespace-nowrap">
                    A destination. <span className="text-brand-500">Your choice who connects.</span>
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
                   * viewports. Values stay literal: `nex.com/you` and
                   * `0000` are illustrative placeholders, not promises.
                   */}
                  <div className="mt-8 grid grid-cols-2 gap-3 max-w-md">
                    <Stat label="Your destination" value="nex.com/you" mono claimable />
                    <Stat label="Your NEX ID" value="0000" mono claimable />
                    <Stat label="Getting started" value="guest-first · no signup for visitors" />
                    <Stat label="Who can find you" value="people you share your link or ID with" />
                    <Stat label="Where it works" value="browser · PWA" />
                  </div>

                  <div className="mt-8 text-[13px] font-semibold tracking-wide text-white/90">
                    Your identity. Your privacy. Your community.
                  </div>

                  <div className="mt-6">
                    <CTAPillLink href="/claim" icon={<ShieldCheckGlyph />}>
                      Claim your NEX
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>
                    </CTAPillLink>
                  </div>
                </div>
                <div>
                  {alex && (
                    <PhoneMock
                      /* Profile tab sits behind the Contacts drawer so
                         there's a real owner-identity surface visible if
                         the visitor closes the drawer. The drawer boots
                         open on first render (preview only) so the
                         visitor lands straight on the contacts page —
                         owner directive 2026-12-19: "show some mock
                         contacts on the contacts page so user can feel
                         what it's like with contacts". */
                      variant="destination"
                      ariaLabel="Personal destination preview — contacts page showing a populated contact list"
                      owner={alex}
                      visitor={visitor}
                      products={alexProducts}
                      contactsOpenInitially
                      demoContacts={personalDestinationDemoContacts}
                      packagesSnapshot={packagesSnapshot}
                      inboxSnapshot={inboxSnapshot}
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
              eyebrow="Built around you"
              title={<>The features <span className="text-brand-500">that actually matter.</span></>}
              lede="Everyday NEX, not window dressing. Translate as you chat, pin favourites to your home screen, share to social in one tap, and keep your NEX ID for the people you actually trust."
            />
            {/* items-start stops the grid from stretching every card to
                the tallest row — the four posters differ by a few px in
                height (761 / 756 / 748 / 743), and without items-start
                the three shorter cards showed the container's bg-ink-100
                fill below the image. With items-start each card is only
                as tall as its poster — no white footer. */}
            <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
              {[
                {
                  t: 'Auto-translate',
                  d: 'Chat across languages. Messages translate on the fly, so you write once and they read in theirs.',
                  img: '/feature-auto-translate.png',
                },
                {
                  t: 'Pin to home screen',
                  d: 'Keep the NEX destinations you love one tap away — add them to your phone like an app.',
                  img: '/feature-pin-home.png',
                },
                {
                  t: 'Share in one tap',
                  d: 'Push a product straight to Instagram, TikTok or WhatsApp. Every link brings people back to your NEX.',
                  img: '/feature-share-tap.png',
                },
                {
                  t: 'NEX ID is friends-only',
                  d: 'Share the link with the world. Share the ID only with the people you actually want in your circle.',
                  img: '/feature-nex-id-friends.png',
                },
              ].map((p) => (
                /*
                 * Feature card = poster only. Owner directive 2026-12-19:
                 * the title + body copy are already baked into the poster
                 * artwork, so rendering them again as HTML text underneath
                 * double-prints the same words. Matches the How-it-works
                 * step posters above.
                 *
                 * Accessibility: because the poster IS an image-of-text,
                 * the alt attribute carries the full semantic content
                 * (WCAG 1.1.1). This keeps the headline + body searchable
                 * and read aloud by assistive tech without a duplicate
                 * sr-only span fighting the alt for the same words.
                 */
                /*
                 * Container has NO forced aspect ratio — the posters are
                 * roughly 2:3 and `aspect-[3/4] + object-cover` was
                 * cropping top/bottom off every card. The image is shown
                 * at its natural aspect: `h-auto w-full` lets it fill
                 * the grid column width and set its own height, so the
                 * whole poster (including bottom-edge copy baked into
                 * the artwork) is visible. All four posters are near-
                 * identical ratios so the cards still line up visually.
                 */
                <div key={p.t} className="rounded-2xl overflow-hidden shadow-soft bg-ink-100">
                  <img
                    src={p.img}
                    alt={`${p.t}. ${p.d}`}
                    className="block w-full h-auto select-none"
                    loading="lazy"
                    decoding="async"
                  />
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
            {/*
             * Final-CTA = owner-supplied "NEX — Your World, One
             * Destination" artwork as the whole surface (headline,
             * subtitle and N-logo are baked into the image).
             * Container is a 16:9 frame (matches the 1672×941 source).
             * Veil removed — image shows at full contrast. The CTA
             * buttons + visitor line are pinned to the lower-right
             * corner so they sit over the image's quieter area without
             * covering the painted text (owner directive 2026-12-19).
             */}
            <div
              className="relative overflow-hidden rounded-3xl border border-ink-100 shadow-[0_40px_120px_-40px_rgba(10,11,16,0.35)] bg-cover bg-center bg-no-repeat aspect-[1672/941]"
              style={{ backgroundImage: "image-set(url('/final-cta-bg.webp') type('image/webp'), url('/final-cta-bg.png') type('image/png'))" }}
            >
              <div className="absolute bottom-6 right-6 sm:bottom-8 sm:right-8 flex flex-col items-end gap-3">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <CTAPillLink href="/alex">
                    Explore /alex
                  </CTAPillLink>
                  <CTAPillLink href="/claim" icon={<ShieldCheckGlyph />}>
                    Claim your NEX
                  </CTAPillLink>
                </div>
                <div className="text-[12px] text-white bg-ink-900/70 backdrop-blur-sm rounded-md px-2.5 py-1 shadow-sm">
                  Visiting as <span className="font-mono">{visitor.nexId}</span> · {visitor.state === 'guest' ? 'guest — no registration needed' : visitor.state}
                </div>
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
              { label: 'Packages', href: '/packages' },
              { label: 'Offers', href: '/offers' },
            ]}/>
          </div>
          <div className="max-w-6xl mx-auto mt-10 pt-6 border-t border-ink-100/70 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-ink-400">
            <div>© {new Date().getFullYear()} NEX. All rights reserved.</div>
            <div className="font-mono">
              You: <span className="text-ink-700">{visitor.nexId}</span> · {visitor.state}
            </div>
          </div>
        </footer>
      </main>
      </div>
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

/*
 * Dark tinted container used around NEX section body copy + bullet
 * lists so the paragraphs read against the orange graffiti wallpaper
 * the way the hero's dark card does. Owner directive 2026-12-19:
 * "the text must be on container tinted black — same for all text
 * paragraphes". Matches the hero card's chrome (same rounded-2xl,
 * same bg-ink-900/85, same backdrop-blur-sm, same drop shadow) so
 * the dark cards read as a shared design element down the page.
 */
function BodyCard({ children }: { children: React.ReactNode }) {
  return (
    <div className="mt-5 max-w-lg rounded-2xl bg-ink-900/85 backdrop-blur-sm text-white/90 text-[15px] leading-relaxed px-5 py-4 space-y-4 shadow-[0_20px_60px_-30px_rgba(10,11,16,0.55)]">
      {children}
    </div>
  );
}

/*
 * NEX stat card — used in the Personal Destination section to list the
 * literal "ways to connect" (nex.com/you, NEX ID, where it works etc.).
 *
 * Owner directive 2026-12-19: these cards must feel colourful and
 * exciting with orange headers, and the two "first come, first served"
 * entries (URL + NEX ID) should visually hint at live verification so
 * visitors feel the urgency of claiming a slug before someone else does.
 *
 * Variants:
 *   claimable=false  — understated info chip (unchanged intent, warmer
 *                      border + orange label as per the "more colourful"
 *                      directive).
 *   claimable=true   — brand-orange border + glow, pulsing green
 *                      "Available" pill, and a slow orange sweep across
 *                      the card that reads as a live availability scan.
 *                      Pure visual demo — no real reachability check.
 */
function Stat({
  label,
  value,
  mono = false,
  claimable = false,
}: {
  label: string;
  value: string;
  mono?: boolean;
  claimable?: boolean;
}) {
  return (
    <div
      className={
        'relative rounded-xl overflow-hidden px-3 py-2.5 ' +
        (claimable
          ? 'bg-ink-800/80 border border-brand-500/50 shadow-[0_0_28px_-10px_rgba(255,114,0,0.55)]'
          : 'bg-white/5 border border-brand-500/20')
      }
    >
      {claimable && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-gradient-to-r from-transparent via-brand-500/25 to-transparent animate-stat-sweep"
        />
      )}
      <div className="relative flex items-center justify-between gap-2">
        <div className="text-[10px] uppercase tracking-wider font-bold text-brand-500">
          {label}
        </div>
        {claimable && (
          <div className="flex items-center gap-1 text-[9px] font-bold text-ok uppercase tracking-wider">
            <span className="relative flex h-1.5 w-1.5" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full rounded-full bg-ok opacity-75 animate-ping" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-ok" />
            </span>
            Available
          </div>
        )}
      </div>
      <div
        className={
          'relative mt-0.5 font-semibold text-white ' +
          (claimable ? 'text-[15px]' : 'text-[13px]') +
          (mono ? ' font-mono' : '')
        }
      >
        {value}
      </div>
      {claimable && (
        <div className="relative mt-1 text-[10px] font-mono text-white/55">
          first come · first served
        </div>
      )}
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
