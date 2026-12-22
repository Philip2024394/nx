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
import { UserAvatar } from '@/lib/avatars';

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
    <SectionCard title="Help and information">
      <HubLink
        href="/support"
        label="Help and support"
        description="Report a problem or ask a question."
        icon={<LifeBuoyIcon />}
      />
      <HubLink
        href="/how-nex-works"
        label="How NEX works"
        description="A short tour of the NEX ID, shops and chat."
        icon={<InfoIcon />}
      />
      <HubLink
        href="/terms"
        label="Terms and conditions"
        icon={<DocIcon />}
      />
      <HubLink
        href="/privacy"
        label="Privacy policy"
        icon={<DocIcon />}
      />
      <HubLink
        href="/legal/subscription-terms"
        label="Subscription terms"
        icon={<DocIcon />}
      />
      <HubLink
        href="/legal/cancellation"
        label="Cancellation policy"
        icon={<DocIcon />}
      />
      <HubLink
        href="/legal/payment-billing"
        label="Payment and billing policy"
        icon={<DocIcon />}
      />
      <HubLink
        href="/legal/refund"
        label="Refund policy"
        icon={<DocIcon />}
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
            <Link
              href="/claim"
              className="rounded-xl bg-brand-500 text-white text-center py-3 font-semibold shadow-[0_4px_12px_rgba(255,114,0,0.35)] hover:bg-brand-600"
            >
              Claim my NEX ID
            </Link>
            <p className="text-[11px] text-ink-400 text-center">
              Claim to unlock shop, status, visibility controls and settings.
            </p>
          </section>
          {helpSection}
          <SectionCard title="Account actions">
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              data-testid="hub-reset-guest"
              className="w-full text-left rounded-xl border border-ink-200 bg-white px-3 py-3 hover:bg-ink-50"
            >
              <div className="text-sm font-semibold text-ink-900">Reset my NEX Guest ID</div>
              <div className="text-[11px] text-ink-500 mt-0.5">
                Start a fresh guest session on this device. Cannot be undone.
              </div>
            </button>
          </SectionCard>
        </>
      )}

      {isClaimed && (
        <>
          <SectionCard title="Account">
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

          <SectionCard title="Your NEX">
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

          <SectionCard title="Shop and packages">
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

          <SectionCard title="Account actions">
            <button
              type="button"
              onClick={() => setDeleteOpen(true)}
              data-testid="hub-delete-account"
              className="w-full text-left rounded-xl border border-ink-200 bg-white px-3 py-3 hover:bg-ink-50"
            >
              <div className="text-sm font-semibold text-off">Delete account</div>
              <div className="text-[11px] text-ink-500 mt-0.5">
                Permanently delete your NEX account. Cannot be undone.
              </div>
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

// ---------------------------------------------------------------------------
// SectionCard — grouped bordered card with heading + full-width rows.
// ---------------------------------------------------------------------------
function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section
      className="rounded-xl border border-ink-100 bg-white p-3"
      data-testid={`section-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`}
    >
      <h2 className="px-1 pb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-400">
        {title}
      </h2>
      <div className="flex flex-col gap-1.5">{children}</div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// HubLink — full-row clickable navigation link with icon, label,
// optional description, and a trailing chevron. Entire row is the hit
// target (44px minimum) to meet the mobile-first directive.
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
      className="group flex items-center gap-3 rounded-xl border border-ink-100 bg-white px-3 py-3 hover:bg-ink-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 min-h-[56px]"
    >
      {icon && (
        <span className="shrink-0 grid place-items-center w-10 h-10 rounded-lg bg-brand-500/10 text-brand-600">
          {icon}
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink-900 truncate">{label}</span>
        {description && (
          <span className="block text-[11px] text-ink-500 truncate">{description}</span>
        )}
        {hint && (
          <span className="block text-[11px] font-medium text-brand-600 truncate">{hint}</span>
        )}
      </span>
      <span aria-hidden className="shrink-0 text-ink-300 group-hover:text-ink-500">→</span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Identity hero — avatar + display name + NEX ID + handle + state pill.
// Read-only in the hub; editing lives on /me/account.
// ---------------------------------------------------------------------------
function IdentityHero({ user }: { user: NexUser }) {
  const statePill = user.state === 'claimed' ? 'Claimed' : user.state === 'guest' ? 'NEX Guest' : 'Deleted';
  const pillTone = user.state === 'claimed'
    ? 'bg-brand-500/10 text-brand-600 border-brand-500/20'
    : 'bg-ink-100 text-ink-700 border-ink-200';

  return (
    <section className="rounded-2xl border border-ink-100 p-4 flex items-center gap-4" data-testid="section-identity">
      <div className="relative shrink-0">
        <UserAvatar
          profileImage={user.profileImage}
          displayName={user.displayName}
          size={64}
        />
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 flex-wrap">
          <span className="font-semibold text-ink-700 truncate">{user.displayName || 'NEX Guest'}</span>
          <span className={`text-[10px] font-semibold uppercase tracking-wide border rounded-full px-2 py-0.5 ${pillTone}`}>
            {statePill}
          </span>
        </div>
        <div className="font-mono text-xs text-ink-400 mt-1 truncate">{user.nexId}</div>
        {user.slug && (
          <div className="text-xs text-ink-400 mt-0.5 truncate">{user.slug}</div>
        )}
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

  const heading = mode === 'claimed' ? 'Delete your NEX account?' : 'Reset your NEX Guest ID?';
  const body = mode === 'claimed'
    ? 'Are you sure you want to permanently delete your account? This action cannot be undone. Your NEX account and identity will be deleted. Other people may still see past conversations with you — your name will appear as "Deleted account" in those conversations. Deleted accounts cannot be restored.'
    : 'Are you sure you want to reset your NEX Guest ID? This action cannot be undone. Your current NEX Guest ID cannot be recovered. Any people you have chatted with will see "Deleted account" in their history.';
  const confirmLabel = mode === 'claimed' ? 'Delete' : 'Reset';

  async function confirmDelete() {
    setError(null);
    setPending(true);
    try {
      const r = await fetch('/api/account', {
        method: 'DELETE',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ confirm: true }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'delete_failed');
        return;
      }
      window.location.href = '/';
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
        <h2 className="text-base font-bold text-ink-700">{heading}</h2>
        <p className="mt-2 text-sm text-ink-700 leading-relaxed">{body}</p>
        <p className="mt-2 text-[11px] text-ink-400">
          Note: operational backups and legally retained records may have separate retention periods and are not individually reached by this action.
        </p>
        {error && <div className="mt-2 text-xs text-off">Could not complete: {error}</div>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isPending}
            className="rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-40"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={confirmDelete}
            disabled={isPending}
            className="rounded-xl bg-off text-white py-2.5 text-sm font-semibold hover:opacity-90 disabled:opacity-40"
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
