'use client';
/**
 * AccountClient — the Settings navigation hub (owner-sealed 2026-12-22,
 * rebuilt as a hub 2026-12-22 per the "Settings should be a proper
 * navigation hub" directive).
 *
 * This file is DELIBERATELY a hub, not a form. Every preference control
 * lives on its own destination; the hub is a mobile-first list of
 * grouped links. Rationale from the owner directive:
 *   "Settings should be a proper navigation hub for the user's NEX
 *    account, not just a page containing a few preference controls."
 *
 * Section layout (owner-sealed):
 *   ACCOUNT               → Account details · Preview my profile · Security & privacy
 *   YOUR NEX              → Chat settings · Notifications · NEX Vault · Status settings
 *   SHOP AND PACKAGES     → My Shop · Packages and upgrades · Billing and subscriptions
 *   HELP AND INFORMATION  → Help & support, How NEX works, legal pages
 *   ACCOUNT ACTIONS       → Delete account (claimed) / Reset guest ID (guest)
 *
 * Deliberate OMISSIONS, per the directive
 *   "For any proposed link without an existing user-facing destination,
 *    do not create a dead link ... Report that specific missing
 *    destination.":
 *   - "Auto translate" — no user-facing surface exists yet in NEX;
 *     omitted and reported in the completion summary.
 *   - "Sign out" — NEX's session model is device-bound HMAC + NEX ID;
 *     there is no sign-out endpoint. Guests see "Reset my NEX Guest
 *     ID"; claimed accounts see "Delete account". Both are the honest
 *     existing primitives; a dedicated /api/signout would be a new
 *     feature.
 *
 * Guests see a reduced surface — identity hero, Claim CTA, Help &
 * Information, and Reset guest ID. Claimed users see the full hub.
 *
 * Every destination this hub points at must exist in the app. The
 * destination pages themselves own their controls (Profile editor,
 * visibility chooser, Status toggle, Shop toggles, Vault overlay, etc.)
 * so the hub can stay focused on navigation.
 */
import Link from 'next/link';
import { useState } from 'react';
import type { NexUser } from '@/lib/types';
import { CTAPillLink, ShieldCheckGlyph } from './ui/CTAPill';
import { SectionCard } from './ui/SectionCard';

interface Props {
  user: NexUser;
  publicOrigin?: string;
}

export default function AccountClient({ user, publicOrigin }: Props) {
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isGuest = user.state === 'guest';
  const isClaimed = user.state === 'claimed';

  // Help & Information is identical for guests and claimed users; the
  // legal pages are available before any account exists.
  const helpSection = (
    <SectionCard title="Help and information" icon={<SectionHelpGlyph />}>
      <HubLink
        href="/support"
        label="Help and support"
        description="Report a problem or ask a question."
        icon={<HelpBubbleIcon />}
      />
      <HubLink
        href="/how-nex-works"
        label="How NEX works"
        description="A short tour of the NEX ID, shops and chat."
        icon={<PlayCircleIcon />}
      />
      <HubLink
        href="/terms"
        label="Terms and conditions"
        description="Read our terms and conditions."
        icon={<DocIcon />}
      />
      <HubLink
        href="/privacy"
        label="Privacy policy"
        description="How we protect your data."
        icon={<ShieldIcon />}
      />
      <HubLink
        href="/legal/subscription-terms"
        label="Subscription terms"
        description="Subscription terms and policies."
        icon={<RefreshIcon />}
      />
      <HubLink
        href="/legal/cancellation"
        label="Cancellation policy"
        description="How to cancel your subscription."
        icon={<XCircleIcon />}
      />
      <HubLink
        href="/legal/payment-billing"
        label="Payment and billing policy"
        description="Payment and billing information."
        icon={<CardIcon />}
      />
      <HubLink
        href="/legal/refund"
        label="Refund policy"
        description="Read our refund policy."
        icon={<RefundIcon />}
      />
    </SectionCard>
  );

  return (
    <div className="flex flex-col gap-5" data-testid="account-centre">
      {/* Identity hero sits above the hub for both states. */}
      <IdentityHero user={user} />

      {isGuest && (
        <>
          <section className="flex flex-col gap-3">
            <CTAPillLink href="/claim" icon={<ShieldCheckGlyph />}>
              Claim my NEX ID
            </CTAPillLink>
            <p className="text-[11px] text-ink-400 text-center">
              Claim to unlock shop, status, visibility controls and settings.
            </p>
          </section>
          {helpSection}
          <SectionCard title="Account actions" icon={<SectionActionsGlyph />}>
            {/*
              Row label changed from "Reset my NEX Guest ID" to "Reset my
              NEX Account" (owner directive 2026-12-29) — the NEX ID
              itself is retained; only the surrounding account state
              resets. See the DeleteAccountDialog body for the full
              semantic breakdown shown to the user before confirm.
            */}
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              data-testid="hub-reset-guest"
              className="w-full flex items-center gap-3 text-left rounded-xl px-4 py-3 bg-gradient-to-b from-amber-300 via-brand-500 to-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.45),inset_0_1px_0_rgba(255,255,255,0.55),inset_0_-2px_0_rgba(0,0,0,0.12)] hover:from-amber-200 active:translate-y-px transition"
            >
              <RefreshGlyph tone="white" size={28} />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-bold text-white">Reset my NEX Account</span>
                <span className="block text-[11px] italic text-white/85 mt-0.5">
                  Reset your account to a fresh starting state. Your NEX ID stays the same.
                </span>
              </span>
            </button>
          </SectionCard>
        </>
      )}

      {isClaimed && (
        <>
          <SectionCard title="Account" icon={<SectionAccountGlyph />}>
            <HubLink
              href="/me/account"
              label="Account details"
              description="Display name, country, phone, about, socials and avatar."
              icon={<UserIcon />}
              testid="hub-link-account"
            />
            {user.slug && (
              <HubLink
                href={`/${user.slug}`}
                label="Preview my profile"
                description={publicOrigin ? `${publicOrigin.replace(/^https?:\/\//, '')}/${user.slug}` : `/${user.slug}`}
                icon={<EyeIcon />}
                testid="hub-link-preview"
              />
            )}
            <HubLink
              href="/me/security"
              label="Security and privacy"
              description="Who can see your profile, hide-online, display currency."
              icon={<LockIcon />}
              testid="hub-link-security"
            />
          </SectionCard>

          <SectionCard title="Your NEX" icon={<SectionNexGlyph />}>
            <HubLink
              href="/settings/chat"
              label="Chat settings"
              description="Bubble style, dense lists and other chat-only choices."
              icon={<ChatIcon />}
              testid="hub-link-chat"
            />
            <HubLink
              href="/settings/chat"
              label="Notifications"
              description="Alerts, sounds and message previews for this device."
              icon={<BellIcon />}
              testid="hub-link-notifications"
            />
            <HubLink
              href="/me/vault"
              label="NEX Vault"
              description="Private PIN-protected media storage."
              icon={<VaultIcon />}
              testid="hub-link-vault"
            />
            <HubLink
              href="/me/status"
              label="Status settings"
              description="Turn Status on or off. Pauses new posts and hides existing ones."
              icon={<StatusIcon />}
              testid="hub-link-status"
            />
          </SectionCard>

          <SectionCard title="Shop and packages" icon={<SectionShopGlyph />}>
            <HubLink
              href="/me/shop"
              label="My Shop"
              description="Open your shop, upload products and manage your listings."
              hint="Your first 5 published listings are free."
              icon={<StorefrontIcon />}
              testid="hub-link-shop"
            />
            <HubLink
              href="/me/shop/stats"
              label="Shop stats"
              description="Listings, enquiries and activity on your NEX shop this month."
              icon={<ChartIcon />}
              testid="hub-link-shop-stats"
            />
            <HubLink
              href="/plans"
              label="Packages and upgrades"
              description="Shop plan, product allowance and premium capabilities."
              icon={<PackageIcon />}
              testid="hub-link-plans"
            />
            <HubLink
              href="/billing"
              label="Billing and subscriptions"
              description="Review your active subscription and manage payments."
              icon={<CardIcon />}
              testid="hub-link-billing"
            />
          </SectionCard>

          {helpSection}

          <SectionCard title="Account actions" icon={<SectionActionsGlyph />}>
            {/*
              Destructive sibling of HubLink — same tile family (dark
              gradient fill, bright rim, min height, active-press) so it
              sits comfortably next to the orange-rimmed nav rows, but
              the rim/icon/label switch to red so the destructive intent
              stays unmistakable. No icon tile is used because this is
              an action, not a destination.
            */}
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              data-testid="hub-delete-account"
              className={
                'group w-full flex items-center gap-3 rounded-2xl border-2 border-red-500/80 ' +
                'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
                'px-3.5 py-3 text-left transition active:translate-y-px min-h-[56px] ' +
                'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(239,68,68,0.2)] ' +
                'hover:border-red-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(239,68,68,0.35)] ' +
                'focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/40'
              }
            >
              <span
                aria-hidden
                className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-red-500/40 text-red-400 drop-shadow-[0_1px_2px_rgba(239,68,68,0.4)]"
              >
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M3 6h18" />
                  <path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                </svg>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-red-300 leading-tight truncate">Delete account</span>
                <span className="mt-0.5 block text-[11px] text-ink-300 leading-snug truncate">
                  Permanently delete your NEX account. Cannot be undone.
                </span>
              </span>
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 text-red-500 drop-shadow-[0_1px_2px_rgba(239,68,68,0.4)]"
              >
                <path d="M9 18l6-6-6-6" />
              </svg>
            </button>
          </SectionCard>
        </>
      )}

      {deleteOpen && (
        <DeleteAccountDialog
          mode={isGuest ? 'guest' : 'claimed'}
          onClose={() => setDeleteOpen(false)}
        />
      )}
    </div>
  );
}

// SectionCard moved to `./ui/SectionCard` 2026-12-29 (dogfood refactor).

// ---------------------------------------------------------------------------
// HubLink — full-row clickable navigation link with icon, label,
// optional description, and a trailing chevron. Entire row is the hit
// target (44px minimum) to meet the mobile-first directive.
//
// Owner directive 2026-12-29 (flow pass): Settings rows now wear the
// NEX Directory tile language — black gradient fill, orange brand-500
// rim, orange glow shadow, black icon tile with orange ring + orange
// glyph, orange chevron. Same primitive as NexWelcome / NexDirectory so
// the hub reads as part of the same visual system.
// ---------------------------------------------------------------------------
function HubLink({
  href,
  label,
  description,
  hint,
  icon,
  testid,
}: {
  href: string;
  label: string;
  description?: string;
  hint?: string;
  icon?: React.ReactNode;
  testid?: string;
}) {
  return (
    <Link
      href={href}
      data-testid={testid}
      className={
        'group w-full flex items-center gap-3 rounded-2xl border-2 border-brand-500/80 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
        'px-3.5 py-3 text-left transition active:translate-y-px min-h-[56px] ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
        'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)] ' +
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40'
      }
    >
      {icon && (
        <span
          aria-hidden
          className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
        >
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-white leading-tight truncate">{label}</span>
        {description && (
          <span className="mt-0.5 block text-[11px] text-ink-300 leading-snug truncate">{description}</span>
        )}
        {hint && (
          <span className="mt-0.5 block text-[11px] font-medium text-brand-400 truncate">{hint}</span>
        )}
      </span>
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        className="shrink-0 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
      >
        <path d="M9 18l6-6-6-6" />
      </svg>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Identity hero — avatar + display name + NEX ID + handle + state pill.
// Read-only in the hub; editing lives on /me/account.
// ---------------------------------------------------------------------------
function IdentityHero({ user }: { user: NexUser }) {
  // Owner directive 2026-12-30 — the Settings hero no longer renders
  // an avatar OR a state pill. The chassis-level PageShell already
  // shows the avatar in the sticky header; the silver "NEX Guest"
  // pill duplicated information that is already carried by the
  // caption underneath the ID, so it was removed. The banner now
  // mirrors the /claim page's "You are currently / NX-ID /
  // <caption>" block exactly.
  const caption = user.state === 'guest'
    ? 'NEX Guest — automatic, no registration'
    : user.state === 'claimed'
      ? user.slug
        ? `Claimed — nexapp.id/${user.slug}`
        : 'Claimed — your NEX identity is yours.'
      : 'This identity has been deleted.';

  return (
    <section
      className="relative overflow-hidden rounded-2xl border-2 border-brand-500 p-4 bg-gradient-to-br from-black via-ink-900 to-black shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_6px_18px_rgba(0,0,0,0.25)]"
      data-testid="section-identity"
    >
      {/* Decorative gloss — matches the /claim banner reference. */}
      <span
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 70% at 25% 0%, rgba(255,255,255,0.10), transparent 60%),' +
            'radial-gradient(90% 60% at 95% 110%, rgba(255,255,255,0.06), transparent 60%)',
        }}
      />
      <div className="relative">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-400">You are currently</div>
        {/*
          Visible NEX ID — always rendered with the NX- prefix (owner
          directive 2026-12-29). Storage still uses NG- for unclaimed
          guests (see src/lib/ids.ts + types.ts); this is a display-only
          transform. Claimed vs guest is carried by the caption line
          below (and by the sticky header's hamburger destination), not
          by a duplicated pill.
        */}
        <div className="mt-1 font-mono text-xl font-bold tracking-wide text-white">
          {user.nexId ? user.nexId.replace(/^NG-/, 'NX-') : ''}
        </div>
        <div className="mt-1 text-xs text-ink-300">{caption}</div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Deletion / guest-reset confirmation. Unchanged behaviour from the
// previous AccountClient; the dialog is still owned by the hub so it
// can be invoked from the ACCOUNT ACTIONS section without routing
// away from Settings.
// ---------------------------------------------------------------------------
function DeleteAccountDialog({
  mode,
  onClose,
}: {
  mode: 'claimed' | 'guest';
  onClose: () => void;
}) {
  const [isPending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const heading = mode === 'claimed' ? 'Delete your NEX account?' : 'Reset your NEX account?';
  const confirmLabel = mode === 'claimed' ? 'Delete' : 'Reset my account';

  async function confirmDelete() {
    setError(null);
    setPending(true);
    try {
      // Guest "reset" preserves the NEX ID — separate endpoint from
      // the destructive claimed-account delete.
      const endpoint = mode === 'guest' ? '/api/account/reset' : '/api/account';
      const method = mode === 'guest' ? 'POST' : 'DELETE';
      const r = await fetch(endpoint, {
        method,
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirm: true }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? (mode === 'guest' ? 'reset_failed' : 'delete_failed'));
        return;
      }
      // After reset the same sid still identifies the same guest, so
      // we just reload Settings to show the fresh state. After delete
      // the cookie is cleared so going home re-mints a guest.
      window.location.href = mode === 'guest' ? '/me' : '/';
    } finally {
      setPending(false);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={heading}
      className="fixed inset-0 z-50 grid place-items-center bg-black/40 px-4"
      onClick={(e) => { if (e.target === e.currentTarget && !isPending) onClose(); }}
    >
      <div className="max-w-sm w-full bg-white rounded-2xl shadow-soft p-5">
        {/*
          Guest-mode (reset) uses the glossy refresh glyph as its header
          visual and the green=confirm / red=cancel button scheme (owner
          directive 2026-12-29). Claimed-mode (delete) keeps the
          destructive-red confirm and neutral cancel it had before —
          delete is irreversible and should not look identical to reset.
        */}
        {mode === 'guest' && (
          <div className="flex items-center justify-center mb-3">
            <RefreshGlyph tone="gradient" size={56} />
          </div>
        )}
        <h2 className="text-base font-bold text-ink-700">{heading}</h2>
        {mode === 'guest' ? (
          <div className="mt-2 text-sm text-ink-700 leading-relaxed space-y-2">
            <p>Are you sure you want to reset your NEX account?</p>
            <p>
              Your NEX ID will remain the same, but your account will be reset to a
              fresh starting state. Your existing account data, settings and chat
              history may be permanently deleted or reset as described below.
            </p>
            <p>
              People you have previously chatted with may still see existing messages
              in their chat history.
            </p>
            <p className="font-bold">This action cannot be undone.</p>
          </div>
        ) : (
          <p className="mt-2 text-sm text-ink-700 leading-relaxed">
            Are you sure you want to permanently delete your account? This action cannot be undone.
            Your NEX account and identity will be deleted. Other people may still see past
            conversations with you — your name will appear as &quot;Deleted account&quot; in those
            conversations. Deleted accounts cannot be restored.
          </p>
        )}
        <p className="mt-2 text-[11px] text-ink-400">
          Note: Operational backups and legally retained records may be subject to separate retention periods and are not individually deleted by this action.
        </p>
        {error && <div className="mt-2 text-xs text-off">Could not complete: {error}</div>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className={
              mode === 'guest'
                ? 'rounded-xl bg-off text-white py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-40'
                : 'rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40'
            }
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={isPending}
            className={
              mode === 'guest'
                ? 'rounded-xl bg-ok text-white py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-40'
                : 'rounded-xl bg-off text-white py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-40'
            }
          >
            {isPending ? 'Working…' : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Inline SVG icons for each hub row. Kept simple and uniform — 20x20,
// stroke-based, brand-tinted inside the square badge.
// ---------------------------------------------------------------------------
// ShieldCheckIcon replaced by ShieldCheckGlyph exported from
// `./ui/CTAPill` 2026-12-29 (dogfood refactor).

/**
 * RefreshGlyph — two glossy circular refresh arrows used on the
 * "Reset my NEX Account" row (tone="white", sits on the orange CTA)
 * and in the Reset-confirmation dialog header (tone="gradient", sits
 * on the white modal). Design matches the reference image the owner
 * supplied 2026-12-29 (glossy orange refresh arrows).
 *
 * Kept local to this file because the reset flow is the only consumer;
 * promote to `ui/*` if a second surface needs it.
 */
function RefreshGlyph({ tone, size = 22 }: { tone: 'white' | 'gradient'; size?: number }) {
  const id = `nex-refresh-${tone}`;
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_1px_1px_rgba(0,0,0,0.15)]"
    >
      {tone === 'gradient' && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#ffb14d" />
            <stop offset="50%" stopColor="#ff7a00" />
            <stop offset="100%" stopColor="#e66300" />
          </linearGradient>
        </defs>
      )}
      {/* Upper arc, clockwise from left: arrow head points down-right. */}
      <path
        d="M4.2 11.2a7.8 7.8 0 0 1 13.1-4l1.6-1.6V10h-4.2l1.6-1.6a5.8 5.8 0 0 0-9.8 2.8h-2.3z"
        fill={tone === 'gradient' ? `url(#${id})` : 'currentColor'}
      />
      {/* Lower arc, counter-clockwise: arrow head points up-left. */}
      <path
        d="M19.8 12.8a7.8 7.8 0 0 1-13.1 4L5.1 18.4V14h4.2l-1.6 1.6a5.8 5.8 0 0 0 9.8-2.8h2.3z"
        fill={tone === 'gradient' ? `url(#${id})` : 'currentColor'}
      />
    </svg>
  );
}
// ---------------------------------------------------------------------------
// Section header glyphs — small 12px icons rendered inside the orange
// rounded pill that precedes each SectionCard title. Kept separate from
// the larger HubLink row icons so the section badge can stay crisp at
// 12x12.
// ---------------------------------------------------------------------------
function SectionAccountGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}
function SectionNexGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M13 2 4 14h7l-1 8 9-12h-7l1-8z" />
    </svg>
  );
}
function SectionShopGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9l1-5h16l1 5" />
      <path d="M4 9v11h16V9" />
    </svg>
  );
}
function SectionHelpGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9a2.5 2.5 0 0 1 5 .5c0 1.75-2.5 2-2.5 3.5" />
      <path d="M12 17h.01" />
    </svg>
  );
}
function SectionActionsGlyph() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
    </svg>
  );
}
function HelpBubbleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2-3 4" />
      <path d="M12 17h.01" />
    </svg>
  );
}
function PlayCircleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M10 8.5l6 3.5-6 3.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}
function ShieldIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3 4 6v6c0 4.5 3.2 8.5 8 10 4.8-1.5 8-5.5 8-10V6l-8-3z" />
      <path d="M8.5 12.2 11 14.7l4.5-5" />
    </svg>
  );
}
function RefreshIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 12a9 9 0 1 1-3-6.7" />
      <path d="M21 4v5h-5" />
    </svg>
  );
}
function XCircleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M9 9l6 6M15 9l-6 6" />
    </svg>
  );
}
function RefundIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M7 4h10l-1 3H8L7 4z" />
      <path d="M6 7h12v12a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V7z" />
      <path d="M9 14h4a2 2 0 0 0 0-4h-1" />
      <path d="M11 8l-2 2 2 2" />
    </svg>
  );
}
function UserIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="8" r="4" />
      <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
    </svg>
  );
}
function EyeIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7S1 12 1 12z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
function LockIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="4" y="11" width="16" height="10" rx="2" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </svg>
  );
}
function ChatIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
    </svg>
  );
}
function BellIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
      <path d="M13.73 21a2 2 0 0 1-3.46 0" />
    </svg>
  );
}
function VaultIcon() {
  // Lock-on-folder — same glyph used in the hamburger "NEX Vault" row.
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
      <rect x="10" y="12" width="4" height="4" rx="0.5" />
      <path d="M12 9v3" />
    </svg>
  );
}
function StatusIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 6v6l4 2" />
    </svg>
  );
}
function StorefrontIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 9l1-5h16l1 5" />
      <path d="M4 9v11h16V9" />
      <path d="M9 20v-6h6v6" />
    </svg>
  );
}
function PackageIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 7l9-4 9 4-9 4-9-4z" />
      <path d="M3 7v10l9 4V11" />
      <path d="M21 7v10l-9 4" />
    </svg>
  );
}
function ChartIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3 3v18h18" />
      <path d="M7 15l4-4 3 3 5-6" />
    </svg>
  );
}
function CardIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="5" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
    </svg>
  );
}
function LifeBuoyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="3" />
      <path d="M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" />
    </svg>
  );
}
function InfoIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="9" />
      <path d="M12 8v.01M11 12h1v4h1" />
    </svg>
  );
}
function DocIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9z" />
      <path d="M14 3v6h6" />
    </svg>
  );
}
