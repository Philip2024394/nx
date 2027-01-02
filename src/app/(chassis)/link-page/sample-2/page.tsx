/**
 * NEX Link Page — Sample variant 2 home page.
 *
 * Owner directive 2026-12-30: replicate the Scaffolders Tool Belts
 * mockup. Later turn: wire navigation, add cart badge to the header,
 * and link product cards to the dev-only product routes under this
 * route group.
 *
 * Not reachable from any production surface; `robots: noindex`.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon, type Sample2IconKey } from '@/lib/sample-2/Icons';
import { Sample2PublicHeader } from '@/lib/sample-2/PublicHeader';
import { Sample2ProductsCarousel } from '@/lib/sample-2/ProductsCarousel';
import { Sample2InstallButton } from '@/lib/sample-2/InstallButton';

export const metadata: Metadata = {
  title: 'NEX Link Page · Sample 2 (dev)',
  description:
    'Dev-only sample Link Page #2 — Scaffolders Tool Belts mockup.',
  robots: { index: false, follow: false },
};

const QUICK_ACTIONS: ReadonlyArray<{
  label: string;
  sub: string;
  href: string;
  icon: Sample2IconKey;
}> = [
  { label: 'Chat',    sub: 'with Us',    href: '/link-page/sample-2/chat',      icon: 'chat' },
  { label: 'Shop',    sub: 'Tool Belts', href: '/link-page/sample-2/products',  icon: 'cart' },
  { label: 'Watch',   sub: 'Our Guide',  href: '#guide',                        icon: 'play' },
  { label: 'Request', sub: 'A Quote',    href: '/link-page/sample-2/signin?face=quote', icon: 'mail' },
];

/**
 * Owner directive 2027-01-01 — when the visitor taps a product on the
 * NX City retail feed we send them to THIS page with `?highlight=<slug>`
 * instead of the raw product-detail route. The home carousel reads the
 * slug and (a) starts on the pair that contains the product, (b) pulses
 * a subtle orange heartbeat glow on that card so the visitor can see
 * which item they came in to see.
 *
 * Next.js 15 hands `searchParams` as a Promise to server components.
 */
export default async function LinkPageSample2Page({
  searchParams,
}: {
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = (await searchParams) ?? {};
  const rawHighlight = params.highlight;
  const highlight =
    typeof rawHighlight === 'string' && rawHighlight.length > 0
      ? rawHighlight
      : undefined;

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex max-w-sm flex-col gap-5 px-5 pb-16 pt-14">
        {/* ─── Install-to-home-screen button ──────────────────────────
            `desktop-brand` placement portals the button to the document
            body and fixes it above the "X - RATED BOSS" brand signature
            in the desktop surround. Hidden on mobile where the user is
            already inside the phone frame. Hidden entirely when the PWA
            is already installed or the browser offers no install path. */}
        <Sample2InstallButton placement="desktop-brand" />
        {/* ─── Header ──────────────────────────────────────────────── */}
        <Sample2PublicHeader
          share={{
            title: 'Scaffolders Tool Belts — X-Rated Boss',
            description: 'Built for the professionals. Shop the range.',
          }}
        />

        {/* ─── Hero ────────────────────────────────────────────────── */}
        <section className="relative mt-2">
          <h2 className="relative font-serif text-[46px] font-bold italic leading-[0.95] text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]">
            Scaffolders
          </h2>
          <h2
            className="relative font-serif text-[46px] font-bold italic leading-[0.95] drop-shadow-[0_2px_10px_rgba(0,0,0,0.6)]"
            style={{
              backgroundImage: 'linear-gradient(90deg, #ffb45a 0%, #ff7a1a 55%, #ff5a00 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            Tool Belts
          </h2>
          <p className="relative mt-3 text-[13px] leading-snug text-white/85">
            Built for the Professionals.
          </p>
        </section>

        {/* ─── Primary CTA ─────────────────────────────────────────── */}
        <div>
          <Link
            href="/link-page/sample-2/products"
            prefetch={false}
            className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 transition-transform active:scale-[0.98]"
            style={{
              backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            <span>Explore Collection</span>
            <span className="h-4 w-4"><Sample2Icon k="arrowRight" /></span>
          </Link>
        </div>

        {/* ─── Quick-action chips ──────────────────────────────────── */}
        <ul className="grid grid-cols-4 gap-2">
          {QUICK_ACTIONS.map((a) => (
            <li key={a.href + a.label}>
              <Link
                href={a.href}
                prefetch={false}
                className="flex h-full flex-col items-center gap-1.5 rounded-xl bg-black/55 px-2 py-3 text-center ring-1 ring-inset ring-white/10 transition-colors hover:bg-black/70"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
                  <span className="h-3.5 w-3.5"><Sample2Icon k={a.icon} /></span>
                </span>
                <span className="flex flex-col text-[10.5px] font-medium leading-tight text-white/90">
                  <span>{a.label}</span>
                  <span className="text-white/70">{a.sub}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>

        {/* ─── Section heading ─────────────────────────────────────── */}
        <div className="flex items-center justify-between pt-1">
          <h3 className="flex items-center gap-2 text-[15px] font-semibold text-white">
            <span className="inline-block h-4 w-[3px] rounded-sm bg-gradient-to-b from-[#ffb45a] to-[#ff5a00]" />
            Tool Belt Collection
          </h3>
          <Link
            href="/link-page/sample-2/products"
            prefetch={false}
            className="inline-flex items-center gap-1 text-[12px] font-semibold text-white hover:text-white/80"
          >
            View All
            <span className="h-3 w-3"><Sample2Icon k="arrowRight" /></span>
          </Link>
        </div>

        {/* ─── Product carousel (2-up, auto-advance, arrows pause) ─── */}
        <Sample2ProductsCarousel highlightSlug={highlight} />

        {/* ─── Social CTA ─────────────────────────────────────────── */}
        <div className="flex items-center gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/40 shadow-[0_8px_30px_rgba(255,120,30,0.18)]">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-orange-500/15 text-orange-300 ring-1 ring-inset ring-orange-400/50">
            <span className="h-5 w-5"><Sample2Icon k="crown" /></span>
          </span>
          <div className="min-w-0 flex-1">
            <div className="truncate text-[13px] font-semibold text-white">
              Come Join Us On Our Socials
            </div>
            <div className="truncate text-[11px] text-white/70">
              Be part of something bigger.
            </div>
          </div>
          <Link
            href="/link-page/sample-2/social"
            prefetch={false}
            className="inline-flex shrink-0 items-center gap-1 rounded-full px-3.5 py-2 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_6px_18px_rgba(255,120,30,0.4)]"
            style={{
              backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            Social
            <span className="h-3 w-3"><Sample2Icon k="arrowRight" /></span>
          </Link>
        </div>

        {/* ─── Trust strip ─────────────────────────────────────────── */}
        <div className="flex items-center justify-between rounded-full bg-black/55 px-3 py-2 ring-1 ring-inset ring-white/10 text-[10.5px] text-white/75">
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 text-orange-300"><Sample2Icon k="shield" /></span>
            Secure &amp; Trusted
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 text-orange-300"><Sample2Icon k="bolt" /></span>
            Powered by Nex
          </span>
          <span className="h-3 w-px bg-white/15" />
          <span className="inline-flex items-center gap-1">
            <span className="h-3 w-3 text-orange-300"><Sample2Icon k="globe" /></span>
            Global Access
          </span>
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}
