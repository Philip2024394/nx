/**
 * /support — Help & Support (rebuilt 2027-01-01).
 *
 * Owner directive 2027-01-01 (third request — final):
 *   1. New UI matches the rest of the NX app — stormy wallpaper + dark
 *      scrim + orange brand accents, same visual language as the
 *      Settings hub (SettingsClient) and Chat Settings page. No more
 *      cream/white SectionCards.
 *   2. No "Claim your NEX ID" CTA. The support page is primarily FAQ
 *      about the app, features and payments; guests see the same help
 *      topics as claimed users. The contact form remains but is only
 *      offered to claimed users (the API still requires an identity).
 *   3. Identity header is merged into a single row (avatar + NEX ID +
 *      Online pill + back icon) exactly like the rebuilt Settings page,
 *      so the rows and contact form clear the fixed global footer
 *      without padding acrobatics.
 *
 * Server-component as before so the caller's tier and NEX ID resolve
 * from the session cookie without a client fetch. The contact form
 * stays a dedicated client component.
 */
import Link from 'next/link';
import { getOrCreateVisitor } from '@/lib/session/session';
import { resolveEntitlement } from '@/lib/billing/entitlement';
import {
  SUPPORT_CATEGORIES,
  responseTargetFor,
  supportTierForPlanId,
  type SupportCategoryId,
} from '@/lib/support/categories';
import SupportForm from './SupportForm';

// The page reads the session cookie and the entitlement, so it must be
// rendered per-request. Static caching would leak one caller's tier to
// another or stale a free→paid transition.
export const dynamic = 'force-dynamic';

export default async function SupportPage() {
  const me = await getOrCreateVisitor();
  const isClaimed = me.state === 'claimed';
  const entitlement = isClaimed ? await resolveEntitlement(me) : null;
  const tier = entitlement ? supportTierForPlanId(entitlement.plan.id) : 'free';
  const responseCopy = responseTargetFor(tier);

  const displayName = me.displayName || 'NEX Guest';
  const publicNexId = me.nexId;

  return (
    <div
      // Wallpaper-to-footer-edge rule — see SettingsClient for the
      // sealed 2027-01-01 rationale. `min-h-screen sm:min-h-full` so
      // the wallpaper paints to the footer phone edge on both mobile
      // (viewport-anchored) and desktop (PhoneFrame panel).
      className="relative min-h-screen w-full text-white sm:min-h-full"
      style={{
        // Stormy wallpaper + dark scrim painted as ONE stacked
        // background-image on the root element so the image follows the
        // FULL content height (to the footer edge). Shared with
        // /settings, /settings/chat and /nex-directory per owner
        // directive 2026-12-31.
        backgroundImage:
          "linear-gradient(to bottom, rgba(0,0,0,0.45), rgba(0,0,0,0.45) 50%, rgba(0,0,0,0.75)), url('/nex-wallpaper-stormy.png')",
        backgroundSize: 'cover, cover',
        backgroundPosition: 'center, center',
        backgroundRepeat: 'no-repeat, no-repeat',
      }}
    >
      <div className="relative mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5 pb-28">
        {/* ─── Identity header (matches Settings) ──────────────────── */}
        <header className="flex items-center gap-3">
          <Link
            href="/me/account"
            aria-label="Edit your profile"
            className="relative shrink-0"
          >
            <span className="block h-12 w-12 overflow-hidden rounded-full bg-black/60 ring-2 ring-orange-400/70 ring-offset-2 ring-offset-black/40">
              {me.profileImage ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={me.profileImage}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                <span className="grid h-full w-full place-items-center text-[16px] font-bold text-white/85">
                  {initialsFor(displayName)}
                </span>
              )}
            </span>
            <span
              aria-hidden="true"
              className="absolute right-0 top-0 block h-3 w-3 rounded-full bg-emerald-400 ring-2 ring-black/80"
            />
          </Link>
          <Link
            href="/me/account"
            aria-label="Edit your profile"
            className="min-w-0 flex-1 leading-tight"
          >
            <div className="truncate text-[15px] font-bold text-white">
              {displayName}
            </div>
            <div className="mt-0.5 truncate text-[11px] text-white/60">
              {publicNexId}
            </div>
            <div className="mt-1 inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-1.5 py-[1px] text-[9.5px] font-semibold text-emerald-300 ring-1 ring-inset ring-emerald-400/40">
              <span
                aria-hidden="true"
                className="h-1.5 w-1.5 rounded-full bg-emerald-400"
              />
              Online
            </div>
          </Link>
          <Link
            // The Settings landing page lives at `/me` (the Profile tab
            // in the global footer also routes there). Previously this
            // linked to `/settings`, which has no page.tsx and so fell
            // through to `(chassis)/[slug]/not-found.tsx` — the "The
            // link may have been changed or removed. Go home" screen
            // reported by the owner 2027-01-02.
            href="/me"
            aria-label="Back to settings"
            className="grid h-9 w-9 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
          >
            <BackIcon />
          </Link>
        </header>

        {/* ─── Title block ─────────────────────────────────────────── */}
        <div>
          <h1 className="m-0 text-[22px] font-extrabold tracking-tight text-white">
            Help &amp; Support
          </h1>
          <p className="mt-1 text-[12px] text-white/70">
            FAQs about the app, features and payments
          </p>
        </div>

        {/* ─── Tier notice ─────────────────────────────────────────── */}
        <section
          data-testid="support-tier-notice"
          className="rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/30"
        >
          <p className="text-[13px] font-bold text-white">
            {tier === 'paid_business'
              ? 'Paid Business — priority handling'
              : tier === 'paid'
                ? 'Paid plan — full support'
                : 'Free account — help topics open to everyone'}
          </p>
          <p className="mt-1 text-[11px] text-white/70">{responseCopy}</p>
          {tier === 'free' && (
            <p className="mt-2 text-[11px] text-white/70">
              Account, security and privacy reports stay open to every
              account. Billing, shop, packages and chat contact require a
              paid plan.{' '}
              <Link
                href="/plans"
                className="font-semibold text-orange-300 underline hover:text-orange-200"
              >
                See plans →
              </Link>
            </p>
          )}
        </section>

        {/* ─── Browse help topics — FAQ category rows ──────────────── */}
        <section className="flex flex-col gap-2" data-testid="support-category-list">
          <h2 className="px-1 text-[11px] font-semibold uppercase tracking-wide text-orange-300/90">
            Browse help topics
          </h2>
          {SUPPORT_CATEGORIES.map((c) => (
            <Link
              key={c.id}
              href={c.helpHref ?? '#'}
              data-testid={`support-category-${c.id}`}
              className="group flex items-center gap-3 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
            >
              <span
                aria-hidden="true"
                className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
              >
                <CategoryGlyph id={c.id} />
              </span>
              <div className="min-w-0 flex-1 leading-tight">
                <div className="truncate text-[14px] font-bold text-white">
                  {c.label}
                </div>
                <div className="mt-0.5 truncate text-[11px] text-white/60">
                  {c.description}
                </div>
              </div>
              {tier === 'free' && !c.freeMaySubmit && (
                <span className="shrink-0 rounded-full bg-orange-500/15 px-2 py-0.5 text-[9.5px] font-bold uppercase tracking-wide text-orange-300 ring-1 ring-inset ring-orange-400/40">
                  Paid
                </span>
              )}
              <span className="shrink-0 text-orange-300 transition-transform group-hover:translate-x-0.5">
                <ChevronRight />
              </span>
            </Link>
          ))}
        </section>

        {/* ─── Safety notice — visible to everyone ─────────────────── */}
        <section
          data-testid="support-safety-notice"
          className="rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/30"
        >
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="grid h-7 w-7 place-items-center rounded-lg bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
            >
              <SafetyGlyph />
            </span>
            <h2 className="m-0 text-[13px] font-bold text-white">
              We never ask for
            </h2>
          </div>
          <ul className="mt-2 list-disc space-y-0.5 pl-5 text-[11.5px] text-white/75">
            <li>Your password or PIN</li>
            <li>Full card numbers, CVC codes or OTPs</li>
            <li>Access to your device or remote screen sharing</li>
          </ul>
          <p className="mt-2 text-[11px] text-white/60">
            Anyone asking for those on behalf of &ldquo;NEX Support&rdquo;
            is impersonating us — please report it from the{' '}
            <Link
              href="/me/security"
              className="text-orange-300 underline hover:text-orange-200"
            >
              Security
            </Link>{' '}
            page.
          </p>
        </section>

        {/* ─── Contact form (claimed only — no claim CTA per owner
             directive 2027-01-01) ───────────────────────────────────── */}
        {isClaimed && (
          <section className="rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/30">
            <div className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="grid h-7 w-7 place-items-center rounded-lg bg-orange-500/20 text-orange-300 ring-1 ring-inset ring-orange-400/40"
              >
                <MailGlyph />
              </span>
              <h2 className="m-0 text-[13px] font-bold text-white">
                Contact support
              </h2>
            </div>
            <p className="mt-1 text-[11px] text-white/70">
              Your NEX ID and tier are attached automatically.
            </p>
            <div className="mt-3">
              <SupportForm
                nexId={me.id}
                slug={me.slug ?? null}
                tier={tier}
              />
            </div>
          </section>
        )}

        {/* ─── Related pages ───────────────────────────────────────── */}
        <section className="rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/30">
          <h2 className="m-0 text-[13px] font-bold text-white">
            Related pages
          </h2>
          <p className="mt-2 text-[11px] leading-relaxed text-white/70">
            <Link href="/billing" className="text-orange-300 underline hover:text-orange-200">
              Billing
            </Link>{' '}
            ·{' '}
            <Link href="/plans" className="text-orange-300 underline hover:text-orange-200">
              Plans
            </Link>{' '}
            ·{' '}
            <Link
              href="/legal/subscription-terms"
              className="text-orange-300 underline hover:text-orange-200"
            >
              Subscription Terms
            </Link>{' '}
            ·{' '}
            <Link
              href="/legal/cancellation"
              className="text-orange-300 underline hover:text-orange-200"
            >
              Cancellation
            </Link>{' '}
            ·{' '}
            <Link
              href="/legal/refund"
              className="text-orange-300 underline hover:text-orange-200"
            >
              Refunds
            </Link>{' '}
            ·{' '}
            <Link
              href="/legal/payment-billing"
              className="text-orange-300 underline hover:text-orange-200"
            >
              Payment Info
            </Link>
          </p>
        </section>
      </div>
    </div>
  );
}

/* ──────────────────────────────────────────────────────────────────── *
 * Helpers                                                              *
 * ──────────────────────────────────────────────────────────────────── */

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return (parts[0]![0]! + parts[parts.length - 1]![0]!).toUpperCase();
}

function CategoryGlyph({ id }: { id: SupportCategoryId }) {
  switch (id) {
    case 'account':
      return <UserGlyph />;
    case 'security_privacy':
      return <ShieldGlyph />;
    case 'billing':
      return <CardGlyph />;
    case 'refund':
      return <RefundGlyph />;
    case 'shop':
      return <BagGlyph />;
    case 'packages':
      return <BoxGlyph />;
    case 'chat':
      return <ChatGlyph />;
    case 'other':
    default:
      return <HelpGlyph />;
  }
}

function UserGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}

function ShieldGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function CardGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M3 10h18" />
      <path d="M7 15h3" />
    </svg>
  );
}

function RefundGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 12a9 9 0 1 0 3-6.7" />
      <path d="M3 4v5h5" />
    </svg>
  );
}

function BagGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M6 7h12l-1 13H7L6 7z" />
      <path d="M9 7a3 3 0 0 1 6 0" />
    </svg>
  );
}

function BoxGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7l9-4 9 4v10l-9 4-9-4V7z" />
      <path d="M3 7l9 4 9-4" />
      <path d="M12 11v10" />
    </svg>
  );
}

function ChatGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a8 8 0 1 1-3.4-6.6L21 4l-1.5 3.6A7.9 7.9 0 0 1 21 12z" />
    </svg>
  );
}

function HelpGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function SafetyGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <line x1="12" y1="8" x2="12" y2="12" />
      <line x1="12" y1="16" x2="12.01" y2="16" />
    </svg>
  );
}

function MailGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M3 7l9 6 9-6" />
    </svg>
  );
}

function BackIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M15 18l-6-6 6-6" />
    </svg>
  );
}

function ChevronRight() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
