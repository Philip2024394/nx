/**
 * /support — Help & Customer Support.
 *
 * Owner directive 2026-12-22: Free accounts keep access to the Help
 * pages and may submit account-access, security and privacy reports.
 * Paid accounts may submit against every category. Paid Business
 * accounts route through the same lane with priority-handling copy.
 *
 * This page is a server component so it can render the caller's NEX ID
 * directly from the session without a client fetch. The form is a
 * dedicated client component (see SupportForm.tsx) — it receives the
 * NEX ID as a read-only prop so there is no impersonation surface.
 *
 * Guests see the Help content AND a prominent "Claim your NEX ID"
 * callout where the form would otherwise be — they can read and learn
 * without being blocked, and the form only appears once they have an
 * identity we can route back to.
 *
 * Chrome owner directive 2026-12-30: use PageShell identity+wallpaper
 * so the page matches /me and the rest of the Help-and-Information
 * destinations. Internal cards use the SectionCard vocabulary.
 */
import Link from 'next/link';
import PageShell from '@/components/PageShell';
import { getOrCreateVisitor } from '@/lib/session/session';
import { resolveEntitlement } from '@/lib/billing/entitlement';
import {
  SUPPORT_CATEGORIES,
  responseTargetFor,
  supportTierForPlanId,
} from '@/lib/support/categories';
import SupportForm from './SupportForm';
import { SectionCard } from '@/components/ui/SectionCard';
import { CTAPillLink, ShieldCheckGlyph } from '@/components/ui/CTAPill';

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

  const stateLabel = me.state === 'claimed'
    ? 'Claimed'
    : me.state === 'guest'
      ? 'NEX Guest'
      : 'Deleted';

  const location = me.location && me.location.enabled
    ? [me.location.city, me.location.region].filter(Boolean).join(', ') || null
    : null;

  // Tier pill colour matches the brand palette — paid_business gets
  // the orange-rimmed cream treatment, paid stays neutral cream, free
  // uses an amber tone (still inside the brand family).
  const tierPill =
    tier === 'paid_business'
      ? 'border-brand-500/80 bg-stone-50 text-brand-700'
      : tier === 'paid'
        ? 'border-brand-500/60 bg-stone-50 text-ink-700'
        : 'border-amber-400/80 bg-amber-50 text-amber-800';

  return (
    <PageShell
      title="Help & Support"
      subtitle={isClaimed ? 'Your NEX support hub' : 'Help pages are free for everyone'}
      identity={{
        profileImage: me.profileImage,
        displayName: me.displayName,
        stateLabel,
        location,
      }}
      wallpaperSrc="/nex-wallpaper-phone.png?v=2"
    >
      <div className="space-y-4">
        {/* ─── Tier notice ─────────────────────────────────────────── */}
        <section
          data-testid="support-tier-notice"
          className={`rounded-2xl border-2 ${tierPill} px-4 py-3 text-sm shadow-[0_2px_10px_rgba(255,114,0,0.18)]`}
        >
          <p className="font-bold">
            {tier === 'paid_business'
              ? 'Paid Business — priority handling'
              : tier === 'paid'
                ? 'Paid plan — full support'
                : 'Free account — Help pages + eligible reports'}
          </p>
          <p className="mt-1 text-xs opacity-90">{responseCopy}</p>
          {tier === 'free' && (
            <p className="mt-2 text-xs">
              Account access, security and privacy concerns remain open to every
              account. Billing, shop, packages and chat support require a paid plan.{' '}
              <Link href="/plans" className="underline font-semibold">See plans →</Link>
            </p>
          )}
        </section>

        {/* ─── Help categories ─────────────────────────────────────── */}
        <SectionCard title="How can we help?" icon={<SectionHelpGlyph />}>
          <ul className="flex flex-col gap-1.5" data-testid="support-category-list">
            {SUPPORT_CATEGORIES.map((c) => {
              const callerMaySubmit = tier !== 'free' || c.freeMaySubmit;
              return (
                <li
                  key={c.id}
                  data-testid={`support-category-${c.id}`}
                  className={`rounded-xl border px-3.5 py-3 ${
                    callerMaySubmit
                      ? 'border-brand-500/40 bg-white'
                      : 'border-ink-200 bg-ink-50/70'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-800">{c.label}</p>
                      <p className="mt-0.5 text-xs text-ink-500">{c.description}</p>
                    </div>
                    {!callerMaySubmit && (
                      <span className="shrink-0 rounded-full border border-brand-500/60 bg-stone-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-brand-600">
                        Paid
                      </span>
                    )}
                  </div>
                  {c.helpHref && (
                    <p className="mt-2 text-xs">
                      <Link href={c.helpHref} className="text-brand-600 font-semibold underline">
                        Open help pages →
                      </Link>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </SectionCard>

        {/* ─── Safety notice — visible to EVERYONE ─────────────────── */}
        <div data-testid="support-safety-notice">
          <SectionCard title="We never ask for" icon={<SectionSafetyGlyph />}>
            <ul className="list-disc pl-5 space-y-0.5 text-xs text-ink-700 px-1">
              <li>Your password or PIN</li>
              <li>Full card numbers, CVC codes or OTPs</li>
              <li>Access to your device or remote screen sharing</li>
            </ul>
            <p className="mt-1 text-xs text-ink-600 px-1">
              Anyone asking for those on behalf of &ldquo;NEX Support&rdquo; is impersonating us —
              please report it from the{' '}
              <Link href="/me/security" className="underline">Security</Link> page.
            </p>
          </SectionCard>
        </div>

        {/* ─── Contact form OR claim CTA ──────────────────────────── */}
        {isClaimed ? (
          <SupportForm
            nexId={me.id}
            slug={me.slug ?? null}
            tier={tier}
          />
        ) : (
          <div data-testid="support-claim-cta">
            <SectionCard title="Claim a NEX ID to contact support" icon={<SectionClaimGlyph />}>
              <p className="text-xs text-ink-600 px-1">
                We route every request against a NEX ID so we can reply to the
                correct account. It takes under a minute and stays free.
              </p>
              <CTAPillLink
                href="/claim?returnTo=/support"
                icon={<ShieldCheckGlyph />}
                className="mt-1"
                compact
              >
                Claim your NEX ID →
              </CTAPillLink>
            </SectionCard>
          </div>
        )}

        {/* ─── Shortcuts ──────────────────────────────────────────── */}
        <SectionCard title="Related pages" icon={<SectionLinksGlyph />}>
          <p className="text-xs text-ink-600 leading-relaxed px-1">
            <Link href="/billing" className="underline">Billing</Link> ·{' '}
            <Link href="/plans" className="underline">Plans</Link> ·{' '}
            <Link href="/legal/subscription-terms" className="underline">Subscription Terms</Link> ·{' '}
            <Link href="/legal/cancellation" className="underline">Cancellation</Link> ·{' '}
            <Link href="/legal/refund" className="underline">Refunds</Link> ·{' '}
            <Link href="/legal/payment-billing" className="underline">Payment Info</Link>
          </p>
        </SectionCard>
      </div>
    </PageShell>
  );
}

function SectionHelpGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

function SectionSafetyGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function SectionClaimGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}

function SectionLinksGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M10 14a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-1 1" />
      <path d="M14 10a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l1-1" />
    </svg>
  );
}
