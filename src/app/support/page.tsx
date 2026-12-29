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

  return (
    <PageShell
      title="Help & Support"
      subtitle={isClaimed ? 'Your NEX support hub' : 'Help pages are free for everyone'}
    >
      <div className="space-y-5">
        {/* ─── Tier notice ─────────────────────────────────────────── */}
        <section
          data-testid="support-tier-notice"
          className={`rounded-xl border px-4 py-3 text-sm ${
            tier === 'paid_business'
              ? 'border-brand-200 bg-brand-50 text-brand-700'
              : tier === 'paid'
                ? 'border-ink-200 bg-ink-50 text-ink-700'
                : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          <p className="font-semibold">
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
              <Link href="/plans" className="underline font-medium">See plans →</Link>
            </p>
          )}
        </section>

        {/* ─── Help categories ─────────────────────────────────────── */}
        <section aria-labelledby="help-categories-heading" className="space-y-3">
          <h2 id="help-categories-heading" className="text-base font-bold text-ink-800">
            How can we help?
          </h2>
          <ul className="grid grid-cols-1 gap-2" data-testid="support-category-list">
            {SUPPORT_CATEGORIES.map((c) => {
              const callerMaySubmit = tier !== 'free' || c.freeMaySubmit;
              return (
                <li
                  key={c.id}
                  data-testid={`support-category-${c.id}`}
                  className={`rounded-xl border px-4 py-3 ${
                    callerMaySubmit
                      ? 'border-ink-200 bg-white'
                      : 'border-ink-100 bg-ink-50/50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink-800">{c.label}</p>
                      <p className="mt-0.5 text-xs text-ink-500">{c.description}</p>
                    </div>
                    {!callerMaySubmit && (
                      <span className="shrink-0 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">
                        Paid
                      </span>
                    )}
                  </div>
                  {c.helpHref && (
                    <p className="mt-2 text-xs">
                      <Link href={c.helpHref} className="text-brand-500 font-semibold underline">
                        Open help pages →
                      </Link>
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        </section>

        {/* ─── Safety notice — visible to EVERYONE ─────────────────── */}
        <div data-testid="support-safety-notice">
          <SectionCard title="We never ask for" icon={<SectionSafetyGlyph />}>
            <ul className="list-disc pl-5 space-y-0.5 text-xs text-ink-600 px-1">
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
              <p className="text-xs text-ink-500 px-1">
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
          <p className="text-xs text-ink-500 leading-relaxed px-1">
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
