'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import type { NexUser, Product, ProductVariant, QuoteRequest, SavedQuoteDetails } from '@/lib/types';
import Avatar from './Avatar';
import { flagEmoji } from '@/lib/flags';
import CallCentre, { CallCentreTriggerButton } from './CallCentre';
import { useTranslatorActive, TranslatorPanel } from './TranslatorDropdown';
import AddToHomeScreenModal, { type InviteContact } from './AddToHomeScreenModal';
import ContactsDrawer from './ContactsDrawer';
import ContactsUnreadDot from './ContactsUnreadDot';
import ChatShopDiscovery from './ChatShopDiscovery';
import { createDeviceStore, type DeliveryState, type DeviceMessageRecord } from '@/lib/device/idb';
import { createDeviceMessages, unionDeviceAndServer, type ServerMessageEcho } from '@/lib/device/messages';
import { isAbsorbableLegacyServerMessage } from '@/lib/device/retention';
import { PreviewModeProvider, usePreviewMode, type ScriptedMessage } from '@/lib/preview-mode';
import type { ContactRow } from './ContactsDrawer';

type Tab = 'chat' | 'shop' | 'profile' | 'about' | 'location' | 'translator';

/**
 * Mocked NEX Status frames for the demo owner "alex".
 *
 * This is a FLOW mock, not a wired feature: no persistence, no server
 * route, no per-viewer tracking. It renders a Stories-style stepper
 * so the owner can see the proposed flow (ring-on-avatar → tap →
 * segmented progress → auto-advance → tap-advance → close).
 *
 * Only shown when the visited profile is Alex's seed account
 * (`slug === 'alex'`). Every other profile's avatar renders without
 * the ring and the viewer never mounts.
 */
type StatusFrame = {
  id: string;
  text: string;
  bgClass: string;
  postedAgo: string;
  expiresIn: string;
};
// Proposed NEX Status rules (not yet implemented — see mock comment
// above): up to FIVE active status frames per owner, each with a
// SEVEN-DAY expiry enforced on the record. The mock below stays
// within those bounds (3 of 5 frames shown) and labels expiry in
// day units to match the proposed rule.
const ALEX_MOCK_STATUSES: StatusFrame[] = [
  {
    id: 's1',
    text: 'New pieces live in the shop today — come have a look →',
    bgClass: 'bg-gradient-to-br from-brand-500 to-brand-600',
    postedAgo: '2h ago',
    expiresIn: 'expires in 7d',
  },
  {
    id: 's2',
    text: 'Finishing a walnut sideboard this morning. Quietly satisfying work. ☕',
    bgClass: 'bg-gradient-to-br from-slate-700 to-slate-900',
    postedAgo: '1d ago',
    expiresIn: 'expires in 6d',
  },
  {
    id: 's3',
    text: 'Studio open Saturday 10 – 5. Swing by for a brew if you are in Bristol.',
    bgClass: 'bg-gradient-to-br from-emerald-600 to-emerald-800',
    postedAgo: '3d ago',
    expiresIn: 'expires in 4d',
  },
];

/**
 * Resolve an ISO 3166-1 alpha-2 country code (e.g. 'GB', 'ID') to a
 * human-readable English country name. Uses the standard Intl API so
 * no library is required. Falls back to the raw code if the browser
 * does not support Intl.DisplayNames or the code is not recognised.
 *
 * Deliberately English-only here — the header is a small UI label and
 * swapping to a user-locale lookup would introduce SSR/CSR drift that
 * isn't worth the complexity for a 11-pixel caption.
 */
function countryName(iso2: string): string {
  if (!iso2) return '';
  try {
    const dn = new Intl.DisplayNames(['en'], { type: 'region' });
    return dn.of(iso2.toUpperCase()) ?? iso2;
  } catch {
    return iso2;
  }
}

interface Props {
  owner: NexUser;
  visitor: NexUser;
  products: Product[];
  /**
   * When `true` the destination renders read-only:
   *
   *  - no outgoing fetches of any kind (conversation, presence, basket)
   *  - no IndexedDB reads or writes
   *  - no POST / PATCH / DELETE from any action handler (send, add to
   *    basket, update quantity, submit quote, accept/reject invite)
   *
   * Used by the public landing page's `<PhoneMock>` so marketing
   * visitors see the real NEX UI without their taps leaking into
   * Alex's production data. See `src/lib/preview-mode.tsx`.
   *
   * Default: `false`. The `/[slug]` route never sets this — it keeps
   * the live, writable destination exactly as it was.
   */
  preview?: boolean;
  /**
   * Starting tab. Only consumed on first render; subsequent nav taps
   * use the component's own `useState`. Allows the landing page to
   * open different preview instances on CHAT / SHOP / PROFILE / ABOUT
   * / LOCATION so each one demonstrates a different surface.
   *
   * Default: `'chat'` — matching the live destination.
   */
  initialTab?: Tab;
  /**
   * Pre-seeded chat messages for the preview surface. Only consumed
   * when `preview === true` — the live `/[slug]` route never sets this
   * and its behaviour is unchanged. Forwarded to the ChatView via the
   * PreviewMode context so the existing BubbleShell + MessageBubble
   * renderers paint the same markup as the live chat.
   */
  scriptedMessages?: ScriptedMessage[];
  /**
   * Pre-seeded contacts rendered in the ContactsDrawer when it opens
   * in preview mode. Lets the landing-page Personal Destination section
   * show a populated contacts page instead of the empty-state, so
   * visitors "feel what it's like with contacts". Never consumed on the
   * live `/[slug]` route — real contacts come from `/api/contacts`.
   */
  demoContacts?: ContactRow[];
  /**
   * Boots the ContactsDrawer open on first render. Only honoured in
   * preview mode — a visitor landing on `/[slug]` always starts on the
   * chat view with the drawer closed. Used by the landing-page Personal
   * Destination section so the preview phone *is* the contacts page.
   */
  contactsOpenInitially?: boolean;
}

/**
 * Personal destination — the shared header + 4 navigation icons + tab body.
 * The chat tab is the default. SHOP / PROFILE / ABOUT / LOCATION switch the
 * body only; the header and the owner's identity stay fixed.
 */
export default function PersonalDestination({
  owner,
  visitor,
  products,
  preview = false,
  initialTab = 'chat',
  scriptedMessages,
  demoContacts,
  contactsOpenInitially = false,
}: Props) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [currency, setCurrency] = useState<string>(owner.currencyPref);
  const [menuOpen, setMenuOpen] = useState(false);
  /*
   * Presence lives at the top level so the header's Avatar can render
   * an "online" rim without caring which tab is active. ChatView reads
   * + updates this via the ownerPresence / setOwnerPresence props
   * below. In preview mode with scripted messages it's seeded to
   * 'online'; on the live route the ChatView's presence effect sets
   * it after contacting the server.
   *
   * Hidden when `owner.hideOnline` is true — the Avatar simply skips
   * the rim in that case, matching the prior "rim-unknown" default.
   */
  const [ownerPresence, setOwnerPresence] = useState<'online' | 'offline' | 'unknown'>('unknown');
  // Incremented every time the SHOP nav icon is clicked; passed to ShopView
  // so a tap on SHOP while cart/detail/form is open reliably returns to the
  // product list.
  const [shopResetKey, setShopResetKey] = useState(0);
  const [, setTranslatorActive] = useTranslatorActive();
  const [translatorToast, setTranslatorToast] = useState(false);
  // Home-screen shortcut modal — opened from BurgerMenu for this owner.
  const [hsInvite, setHsInvite] = useState<InviteContact | null>(null);
  // Contacts drawer — floating 3-dot button on the chat view opens it.
  // In preview mode the landing page can boot the drawer open to show
  // visitors a populated contacts page (see `contactsOpenInitially`).
  const [contactsOpen, setContactsOpen] = useState(preview && contactsOpenInitially);
  // Status viewer — opens the Stories-style stepper over the whole page.
  // Only populated when viewing Alex's demo profile.
  const statusFrames = owner.slug === 'alex' ? ALEX_MOCK_STATUSES : [];
  const [statusViewerOpen, setStatusViewerOpen] = useState(false);
  /*
   * Preview-only menu-page overlay. In the landing hero mock, burger-menu
   * links that normally navigate to /me, /inbox, /claim would take the
   * visitor OFF the landing page entirely — breaking the "everything
   * stays inside the chassis" rule. In preview mode we intercept those
   * clicks and open a chassis-contained mock-page view instead (rendered
   * near the end of this component). Null on the live route — real page
   * navigation still works on /[slug].
   */
  const [previewMenuPage, setPreviewMenuPage] = useState<'account' | 'inbox' | 'claim' | null>(null);
  /*
   * Preview-only replacement for browser alert()/confirm(). Native dialogs
   * escape the iPhone chassis (they are rendered by the OS, not the DOM).
   * On the live route these state setters are never called — components
   * still call `alert(...)` directly and the user sees the normal OS
   * dialog. In preview we show a chassis-contained info card instead.
   * `title` is the bold heading; `body` the explanatory copy (\n is
   * preserved via whitespace-pre-wrap).
   */
  const [previewAlert, setPreviewAlert] = useState<{ title: string; body: string } | null>(null);

  // Mirror InboxClient: when the checkout stub bounces back with
  // ?translator=on, flip the local flag, flash a confirmation toast,
  // then strip the param so a refresh doesn't re-fire it.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('translator') === 'on') {
      setTranslatorActive(true);
      setTranslatorToast(true);
      sp.delete('translator');
      const clean = window.location.pathname + (sp.toString() ? `?${sp}` : '');
      window.history.replaceState({}, '', clean);
      const t = setTimeout(() => setTranslatorToast(false), 3200);
      return () => clearTimeout(t);
    }
  }, [setTranslatorActive]);

  return (
    <PreviewModeProvider preview={preview} scriptedMessages={scriptedMessages}>
    <div
      className={
        preview
          // Preview: fill the parent (an iPhone chassis). The parent
          // already sets aspect ratio + overflow:hidden, so a plain
          // `h-full w-full flex flex-col` is enough. No viewport
          // measurements, no responsive breakpoints — the chassis
          // IS the viewport inside the mock.
          ? 'h-full w-full flex flex-col overflow-hidden relative'
          // Live destination: the original responsive shell.
          : 'min-h-screen max-w-md mx-auto flex flex-col md:min-h-[calc(100vh-3rem)] md:my-6 md:rounded-2xl md:overflow-hidden md:shadow-2xl'
      }
    >
      {/* HEADER — transparent so the body wallpaper reaches the very top of
          the app; header controls carry their own opaque pills/buttons so
          they remain legible against the image. The shop discovery arrow
          lives INSIDE the chat container (see ChatView) rather than above
          the header, per owner directive. */}
      <header className="sticky top-0 z-10">
        {/*
         * Top padding in preview is bumped from py-2.5 to pt-8 so the
         * row sits CLEAR of the iPhone / Android chassis earpiece
         * (dynamic island). The island in PhoneMock is `absolute top-2
         * h-[22px]` → it occupies the top ~30 px of the chassis, so
         * `pt-8` (32 px) guarantees the avatar + displayName + menu
         * button never fall under it. The live `/[slug]` route keeps
         * its original py-2.5 — there's no device chrome to clear.
         */}
        <div className={`flex items-center gap-3 px-3 ${preview ? 'pt-8 pb-2.5' : 'py-2.5'}`}>
          {statusFrames.length > 0 ? (
            // Square frame around the status badge — matches the house
            // rule that avatars are rounded-rectangles, never circles.
            // The gradient ring and white backdrop use the same
            // rounded-xl / rounded-lg pair as the inner Avatar's default.
            <button
              type="button"
              onClick={() => setStatusViewerOpen(true)}
              aria-label={`View ${owner.displayName}'s status`}
              className="relative rounded-xl p-[2px] bg-gradient-to-tr from-brand-500 via-brand-600 to-pink-500 hover:brightness-110 active:scale-[0.97] transition"
            >
              <span className="block rounded-lg p-[2px] bg-white">
                <Avatar name={owner.displayName} src={owner.profileImage} size={40} />
              </span>
              <span
                aria-hidden="true"
                className="absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] grid place-items-center px-1 rounded-full bg-brand-500 text-white text-[10px] font-semibold ring-2 ring-white"
              >
                {statusFrames.length}
              </span>
            </button>
          ) : (
            // Online rim — replaces the previous container rim (owner
            // directive 2026-12-19). When the owner is reachable right
            // now we draw a green ring with a gentle heartbeat pulse
            // around the Avatar. Suppressed when `owner.hideOnline` is
            // true so the setting still fully hides presence.
            <span
              className={
                'relative inline-block rounded-xl ' +
                (!owner.hideOnline && ownerPresence === 'online'
                  ? 'p-[2px] bg-emerald-500 rim-pulse'
                  : '')
              }
            >
              <Avatar name={owner.displayName} src={owner.profileImage} size={44} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-ink-900">
              <span className="font-semibold truncate">{owner.displayName}</span>
            </div>
            {owner.country && (
              // Country line — map pin + resolved country name. Only
              // rendered when owner.country is populated; falls back
              // silently to the raw ISO code if Intl.DisplayNames is
              // not available (older browsers).
              <div className="flex items-center gap-1 text-[11px] text-ink-500 mt-0.5">
                <svg
                  width="11" height="11" viewBox="0 0 24 24"
                  fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" strokeLinejoin="round"
                  aria-hidden="true"
                  className="flex-none"
                >
                  <path d="M12 21s-7-6.5-7-12a7 7 0 1 1 14 0c0 5.5-7 12-7 12z" />
                  <circle cx="12" cy="9" r="2.5" />
                </svg>
                <span className="truncate">{countryName(owner.country)}</span>
              </div>
            )}
          </div>
          <CurrencyFlagButton value={currency} onChange={setCurrency} />
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
            className="p-2 rounded-md bg-black text-white hover:bg-ink-800"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        </div>
        {menuOpen && (
          <BurgerMenu
            owner={owner}
            visitor={visitor}
            onClose={() => setMenuOpen(false)}
            onOpenTranslator={() => {
              setTab('translator');
              setMenuOpen(false);
            }}
            onAddToHomeScreen={() => {
              setHsInvite({
                userId: owner.id,
                slug: owner.slug,
                displayName: owner.displayName,
                profileImage: owner.profileImage,
              });
              setMenuOpen(false);
            }}
            onOpenPreviewPage={(which) => {
              setPreviewMenuPage(which);
              setMenuOpen(false);
            }}
            onPreviewAlert={(title, body) => {
              setPreviewAlert({ title, body });
              setMenuOpen(false);
            }}
          />
        )}

        {/* 4 PRIMARY NAV ICONS (above the chat container) */}
        <nav className="grid grid-cols-4">
          <NavIcon
            label="SHOP"
            active={tab === 'shop'}
            onClick={() => {
              setTab('shop');
              setShopResetKey((k) => k + 1);
            }}
            icon="shop"
          />
          <NavIcon label="PROFILE" active={tab === 'profile'} onClick={() => setTab('profile')} icon="profile" />
          <NavIcon label="ABOUT" active={tab === 'about'} onClick={() => setTab('about')} icon="about" />
          <NavIcon label="LOCATION" active={tab === 'location'} onClick={() => setTab('location')} icon="location" />
        </nav>
        {/*
         * Legal footer strip — rendered under the nav container (not in the
         * dropdown, per owner directive 2026-12-18). Links out to the
         * standalone /terms and /privacy pages. Kept deliberately thin so
         * it does not compete with the primary navigation.
         *
         * Preview suppression (owner directive 2026-12-19): hidden on
         * the landing-page hero mock so the home screen reads as a
         * conversation surface, not a page with a legal footer. The
         * strip remains on the live `/[slug]` route — unchanged.
         */}
        {!preview && (
          <div className="px-4 pb-2 pt-0.5 text-center text-[11px] text-ink-400">
            <a href="/terms" className="hover:text-ink-700 hover:underline">Terms</a>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <a href="/privacy" className="hover:text-ink-700 hover:underline">Privacy</a>
          </div>
        )}
      </header>

      {/* BODY */}
      {/* `min-h-0` is REQUIRED on this flex-column child so that
          downstream `flex-1` children (ChatView, chat container) honour
          the chassis bounds. Without it, column flex-1 items default
          to `min-height:auto`, overflow the chassis and the input
          footer gets clipped by the iPhone frame. */}
      <section className="flex-1 min-h-0 flex flex-col">
        {tab === 'chat' && <ChatView owner={owner} visitor={visitor} onOpenContacts={() => setContactsOpen(true)} ownerPresence={ownerPresence} setOwnerPresence={setOwnerPresence} />}
        {tab === 'shop' && <ShopView products={products} currency={currency} owner={owner} visitor={visitor} resetKey={shopResetKey} />}
        {tab === 'profile' && <ProfileView owner={owner} />}
        {tab === 'about' && <AboutView owner={owner} />}
        {tab === 'location' && <LocationView owner={owner} />}
        {tab === 'translator' && (
          <TranslatorView onClose={() => setTab('chat')} returnTo={`/${owner.slug}`} />
        )}
      </section>

      {translatorToast && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-50 rounded-full bg-ok text-white text-xs px-3 py-1.5 shadow-lg">
          Translator is active on this device
        </div>
      )}

      {/* Persistent "chat" switch so visitors can jump back to the conversation.
          `fixed` positions relative to the viewport, so body-level safe-area
          padding does NOT reach it — we add the home-indicator inset here
          explicitly so the button never sits under the iOS home bar. */}
      {tab !== 'chat' && (
        <button
          // Preview: position the "back to chat" affordance relative
          // to the iPhone chassis instead of the viewport, otherwise
          // a landing visitor would see the button pinned to their
          // real browser corner, miles from the mock.
          className={
            (preview
              ? 'absolute right-4 bottom-4'
              : 'fixed right-4') +
            ' bg-brand-500 text-white rounded-full px-4 py-3 shadow-soft font-medium z-20 hover:bg-brand-600 active:scale-[0.97] transition'
          }
          style={preview ? undefined : { bottom: 'calc(1rem + env(safe-area-inset-bottom))' }}
          onClick={() => setTab('chat')}
        >
          Chat
        </button>
      )}

      <ContactsDrawer
        open={contactsOpen}
        onClose={() => setContactsOpen(false)}
        demoContacts={preview ? demoContacts : undefined}
      />

      {/* Preview-mode mock page overlay — covers the chassis interior
          when the visitor taps Account settings / Your inbox / Claim my
          NEX ID in the burger menu. Chassis-contained (absolute inset-0),
          so navigation never escapes the iPhone frame. */}
      {preview && previewMenuPage && (
        <PreviewMenuPage which={previewMenuPage} onClose={() => setPreviewMenuPage(null)} />
      )}

      {/* Preview-mode chassis-contained alert — replaces browser alert()
          dialogs that would otherwise be rendered by the OS outside the
          iPhone frame. Anchored to the PersonalDestination preview root
          (`relative overflow-hidden`), so `absolute inset-0` is clipped
          to the chassis. Never rendered on the live route. */}
      {preview && previewAlert && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewAlert.title}
          className="absolute inset-0 z-50 grid place-items-center bg-black/50 px-4"
          onClick={(e) => { if (e.target === e.currentTarget) setPreviewAlert(null); }}
        >
          <div className="max-w-[240px] w-full bg-white rounded-2xl shadow-xl p-4">
            <h2 className="text-sm font-bold text-ink-900">{previewAlert.title}</h2>
            <p className="mt-2 text-xs text-ink-700 whitespace-pre-wrap leading-relaxed break-words">{previewAlert.body}</p>
            <button
              type="button"
              onClick={() => setPreviewAlert(null)}
              className="mt-4 w-full rounded-xl bg-ink-900 text-white text-xs font-semibold px-3 py-2 hover:bg-ink-800 active:scale-[0.98] transition"
            >
              OK
            </button>
          </div>
        </div>
      )}

      <AddToHomeScreenModal contact={hsInvite} onClose={() => setHsInvite(null)} />

      {statusViewerOpen && statusFrames.length > 0 && (
        <StatusViewer
          owner={owner}
          frames={statusFrames}
          onClose={() => setStatusViewerOpen(false)}
        />
      )}
    </div>
    </PreviewModeProvider>
  );
}

// ---------------------------------------------------------------------------
// NEX Status — mocked Stories-style stepper.
//
// This is a flow mock only. Real implementation would add:
//   - a persisted frame store (likely device-local + opt-in server echo)
//   - per-viewer "seen" tracking with the same honesty rules as message
//     delivery state (saved / accepted / seen; never claim seen until
//     the viewer's client actually opened the frame)
//   - SEVEN-DAY expiry enforced on the record, not just the label
//   - a cap of FIVE active frames per owner (oldest-wins eviction when
//     a new frame would push the active count above the limit)
//   - owner-side composer (text, photo, background colour)
//
// Deliberate scope-limits for the mock:
//   - no persistence — refreshing the page re-shows the same frames
//   - no network calls
//   - no owner composer (view-only)
//   - progress ring auto-advances but never persists "seen" state
// ---------------------------------------------------------------------------
function StatusViewer({
  owner,
  frames,
  onClose,
}: {
  owner: NexUser;
  frames: StatusFrame[];
  onClose: () => void;
}) {
  // Chassis containment: on the live route this viewer is a true
  // full-viewport overlay (OS-style stories). In preview we need it
  // clipped to the iPhone frame, otherwise it paints over the entire
  // landing page.
  const { preview } = usePreviewMode();
  const [idx, setIdx] = useState(0);
  const FRAME_MS = 3200;
  const TICK_MS = 50;
  const [progress, setProgress] = useState(0);

  // Advance progress every TICK_MS and move to the next frame when full.
  // Closes the viewer after the last frame to mirror the Stories pattern.
  useEffect(() => {
    setProgress(0);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const pct = Math.min(1, (Date.now() - start) / FRAME_MS);
      setProgress(pct);
      if (pct >= 1) {
        window.clearInterval(timer);
        if (idx < frames.length - 1) setIdx((i) => i + 1);
        else onClose();
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [idx, frames.length, onClose]);

  // Keyboard flow — Esc closes, arrows step. Nice for desktop verification
  // without taking away from the tap-first design.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(frames.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [frames.length, onClose]);

  const frame = frames[idx]!;

  // Tap-left goes back, tap-right advances. Centre of the frame has no
  // handler so long-press gestures (future feature) stay reachable.
  function onLeftTap() {
    if (idx > 0) setIdx(idx - 1);
  }
  function onRightTap() {
    if (idx < frames.length - 1) setIdx(idx + 1);
    else onClose();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${owner.displayName}'s status`}
      className={`${preview ? 'absolute' : 'fixed'} inset-0 z-50 bg-black/95 flex flex-col`}
      style={{
        // Full-bleed overlay with safe-area padding so the progress bar
        // never hides behind the notch and the footer never hides behind
        // the home indicator in standalone PWA mode.
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* Segmented progress bar — one segment per frame. The active segment
          fills based on the auto-advance timer; prior segments are full,
          later segments are empty. */}
      <div className="px-3 pt-3 flex gap-1.5">
        {frames.map((f, i) => (
          <div key={f.id} className="flex-1 h-0.5 bg-white/25 rounded overflow-hidden">
            <div
              className="h-full bg-white"
              style={{
                width: i < idx ? '100%' : i === idx ? `${Math.round(progress * 100)}%` : '0%',
              }}
            />
          </div>
        ))}
      </div>

      {/* Header — avatar, name, "mock" tag, posted-ago, close. */}
      <div className="px-4 pt-3 pb-2 flex items-center gap-3 text-white">
        <Avatar name={owner.displayName} src={owner.profileImage} size={32} />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-semibold truncate flex items-center gap-2">
            <span className="truncate">{owner.displayName}</span>
            <span className="text-[9px] uppercase tracking-wide bg-white/20 border border-white/30 rounded-full px-1.5 py-0.5">
              mock
            </span>
          </div>
          <div className="text-[11px] text-white/70">
            {frame.postedAgo} · {frame.expiresIn}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close status"
          className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/10"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </div>

      {/* Frame body — centred text on a coloured gradient. Tap zones split
          the frame left/right for prev/next. */}
      <div className="flex-1 relative">
        <div className={`absolute inset-0 ${frame.bgClass} flex items-center justify-center px-8 text-center`}>
          <p className="text-white text-xl font-semibold leading-snug whitespace-pre-wrap max-w-sm">
            {frame.text}
          </p>
        </div>
        <button
          type="button"
          onClick={onLeftTap}
          aria-label="Previous"
          className="absolute inset-y-0 left-0 w-1/3 focus:outline-none"
        />
        <button
          type="button"
          onClick={onRightTap}
          aria-label="Next"
          className="absolute inset-y-0 right-0 w-1/3 focus:outline-none"
        />
      </div>

      {/* Footer — flow hint. In the real feature this will become a reply
          composer for the viewer and a "viewed by N" strip for the owner. */}
      <div className="px-5 py-4 text-center text-white/70 text-xs">
        {idx + 1} of {frames.length} · tap the right edge for next · press Esc to close
      </div>
    </div>
  );
}

function NavIcon({
  label,
  icon,
  active,
  onClick,
}: {
  label: string;
  icon: 'shop' | 'profile' | 'about' | 'location';
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 py-3 group"
      aria-current={active ? 'page' : undefined}
    >
      <span
        className={`w-12 h-12 grid place-items-center rounded-full text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition
          ${active ? 'bg-brand-600 ring-2 ring-brand-500/40 ring-offset-2 ring-offset-white' : 'bg-brand-500 group-hover:bg-brand-600'}`}
      >
        <IconGlyph kind={icon} />
      </span>
      <span className={`text-[11px] font-semibold tracking-wide transition ${active ? 'text-brand-500' : 'text-ink-700'}`}>
        {label}
      </span>
    </button>
  );
}

function IconGlyph({ kind }: { kind: 'shop' | 'profile' | 'about' | 'location' }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (kind === 'shop') return (<svg {...common}><path d="M3 9l1-5h16l1 5" /><path d="M5 9v11h14V9" /><path d="M9 14h6" /></svg>);
  if (kind === 'profile') return (<svg {...common}><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" /></svg>);
  if (kind === 'about') return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M12 8v.01M11 12h1v5h1" /></svg>);
  return (<svg {...common}><path d="M12 22s7-7.5 7-13a7 7 0 10-14 0c0 5.5 7 13 7 13z" /><circle cx="12" cy="9" r="2.5" /></svg>);
}

// ---------------------------------------------------------------------------
// Chat view — the central conversation container.
// ---------------------------------------------------------------------------
function ChatView({
  owner,
  visitor,
  onOpenContacts,
  ownerPresence: _ownerPresence,
  setOwnerPresence,
}: {
  owner: NexUser;
  visitor: NexUser;
  onOpenContacts: () => void;
  /** Presence hoisted to PersonalDestination so the header Avatar can show an online rim. */
  ownerPresence: 'online' | 'offline' | 'unknown';
  setOwnerPresence: (p: 'online' | 'offline' | 'unknown') => void;
}) {
  // Preview mode — when true, every network fetch and every IndexedDB
  // read/write in this view is short-circuited. The UI still renders
  // identically to production so the landing-page preview shows the
  // real chat surface; only the side-effects are suppressed.
  //
  // `scriptedMessages` is optional. When present AND preview is true,
  // the ChatView seeds its initial messages state from this array
  // instead of rendering an empty "first arrival" thread. No schema
  // change — the scripted rows share the same shape the server /
  // device layer returns, just loaded from props rather than fetched.
  const { preview, scriptedMessages } = usePreviewMode();
  // Chat message as the UI knows it. Extended with delivery state so
  // each bubble can label itself honestly — "Saved on this device",
  // "Sending…", "Delivered", "Failed", "Offline". `serverMessageId` is
  // only present once the transitional mediator has accepted the
  // message; its presence does NOT upgrade state — the state field is
  // the single source of truth.
  type ChatMessage = {
    id: string;
    mine: boolean;
    body: string;
    createdAt: string;
    readAt?: string;
    senderUserId: string;
    deliveryState?: DeliveryState;
    serverMessageId?: string;
  };
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [status, setStatus] = useState<'pending' | 'accepted' | 'declined' | 'blocked' | null>(null);
  const [text, setText] = useState('');
  const [isPending, startTransition] = useTransition();
  // Presence is hoisted — see `setOwnerPresence` prop. Local alias kept
  // only so existing call sites below read naturally.
  const setPresence = setOwnerPresence;
  const [callCentreOpen, setCallCentreOpen] = useState(false);
  // Last-send error for inline feedback. Cleared when the composer is edited
  // or a subsequent send succeeds. Short-lived; not persisted.
  const [sendError, setSendError] = useState<string | null>(null);
  // Honest banner when the device-local layer is unavailable (private
  // browsing, quota exceeded, corrupted store). We NEVER silently fall
  // back to "server only" without telling the user — that would mean
  // their free-personal messages are sitting on NEX servers with no
  // device copy.
  const [idbStatus, setIdbStatus] = useState<'ok' | 'unavailable' | 'error'>('ok');

  // Preview-only: when scripted messages are supplied via the
  // PreviewMode context, seed them into the live `messages` state and
  // flip the conversation `status` to 'accepted' so the real chat
  // renders them with the same BubbleShell + MessageBubble markup it
  // uses for real conversations. Runs once per mount; the two load
  // effects below early-return in preview mode so nothing clobbers
  // this seed.
  useEffect(() => {
    if (!preview) return;
    if (!scriptedMessages || scriptedMessages.length === 0) return;
    setMessages(scriptedMessages.map((m) => ({
      id: m.id,
      mine: m.senderUserId === visitor.id,
      body: m.body,
      createdAt: m.createdAt,
      senderUserId: m.senderUserId,
    })));
    setStatus('accepted');
    setPresence('online');
    // Dependencies deliberately minimal — this is a one-shot seed and
    // scriptedMessages is a stable reference supplied by the landing
    // page server component.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Device-messages repo. Lazily initialised on first client render so
  // SSR never touches `indexedDB`. The ref holds either a repo or null
  // (null = IDB unavailable this session — surface via idbStatus).
  const deviceRepoRef = useRef<ReturnType<typeof createDeviceMessages> | null>(null);
  // Stable per-pair conversation key used on the device. The server's
  // conversation id is a separate identifier (lives in `conversationId`
  // state); the device does not need it to key its own records.
  const deviceConvId = `pair:${visitor.id}:${owner.id}`;

  const viewingOwnDestination = visitor.id === owner.id;

  // Lazily create the device repo once per mount. Any failure here
  // (private browsing, SecurityError, old browser) sets idbStatus so
  // the UI can surface an honest banner instead of pretending
  // everything is persisted.
  //
  // Preview guard: in preview mode the landing page must not touch the
  // visitor's IndexedDB — a visitor arriving at `/` has not opted in
  // to a NEX destination yet. We skip init entirely (repo stays null,
  // idbStatus stays 'ok' as the default state).
  useEffect(() => {
    if (preview) return;
    try {
      const store = createDeviceStore();
      deviceRepoRef.current = createDeviceMessages(store);
      setIdbStatus('ok');
    } catch {
      deviceRepoRef.current = null;
      setIdbStatus('unavailable');
    }
  }, [preview]);

  // Load existing conversation state + presence.
  //
  // Order:
  //   1. Read device-local messages FIRST (so refresh renders the
  //      sender's own history even if the network is down).
  //   2. Fetch the server (transitional mediator) in parallel.
  //   3. Absorb any legacy server rows into the device repo so the
  //      user owns them (one-shot — see retention.ts).
  //   4. Union device + server for the final UI list.
  useEffect(() => {
    // Preview guard: in preview mode we never contact the server and
    // never read device-local records. The landing visitor sees the
    // chat view's empty / first-arrival state exactly as it would
    // render for a real new visitor whose device has no history yet.
    if (preview) return;
    if (viewingOwnDestination) return;
    let cancelled = false;
    (async () => {
      // Step 1 — device-local.
      let deviceRows: DeviceMessageRecord[] = [];
      const repo = deviceRepoRef.current;
      if (repo) {
        try {
          deviceRows = await repo.listByConversation(deviceConvId);
        } catch {
          if (!cancelled) setIdbStatus('error');
        }
      }

      // Step 2 — server (transitional).
      let serverConversation: { id: string; status: string } | null = null;
      let serverRows: ServerMessageEcho[] = [];
      try {
        const r = await fetch(`/api/conversations/for-owner/${owner.id}`, { credentials: 'include' });
        if (r.ok) {
          const data = await r.json() as {
            conversation: { id: string; status: string } | null;
            messages: { id: string; senderUserId: string; body: string; createdAt: string; readAt?: string }[];
          };
          serverConversation = data.conversation;
          serverRows = data.messages.map((m) => ({
            id: m.id, conversationId: deviceConvId,
            senderUserId: m.senderUserId, body: m.body,
            createdAt: m.createdAt, readAt: m.readAt ?? null,
          }));
        }
      } catch { /* network offline — device rows still render */ }

      // Step 3 — absorb unseen legacy server rows into device.
      if (repo) {
        const haveServerId = new Set(deviceRows.map((d) => d.serverMessageId).filter(Boolean) as string[]);
        for (const sr of serverRows) {
          if (haveServerId.has(sr.id)) continue;
          if (!isAbsorbableLegacyServerMessage(sr)) continue;
          try {
            await repo.saveFromServer({
              serverMessageId: sr.id,
              conversationId: deviceConvId,
              senderUserId: sr.senderUserId,
              body: sr.body,
              createdAt: sr.createdAt,
            });
          } catch { /* best-effort; keep rendering from union */ }
        }
        try {
          deviceRows = await repo.listByConversation(deviceConvId);
        } catch { /* fall back to pre-absorb list */ }
      }

      if (cancelled) return;

      // Step 4 — union.
      const unified = unionDeviceAndServer(deviceRows, serverRows);
      setMessages(unified.map((m) => ({
        id: m.id,
        mine: m.senderUserId === visitor.id,
        body: m.body,
        createdAt: m.createdAt,
        readAt: m.readAt ?? undefined,
        senderUserId: m.senderUserId,
        deliveryState: m.deliveryState,
        serverMessageId: m.source === 'server' ? m.id : undefined,
      })));

      if (serverConversation) {
        setConversationId(serverConversation.id);
        setStatus(serverConversation.status as 'pending' | 'accepted' | 'declined' | 'blocked');
      }

      const p = await fetch(`/api/presence/${owner.id}`, { credentials: 'include' });
      if (p.ok) {
        const pd = await p.json() as { state: 'online' | 'offline' | 'unknown' };
        if (!cancelled) setPresence(pd.state);
      }
    })();
    return () => { cancelled = true; };
  }, [owner.id, visitor.id, viewingOwnDestination, deviceConvId, preview]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const canSend = text.trim().length > 0 && !isPending && status !== 'blocked' && status !== 'declined' && !viewingOwnDestination;

  function send(bodyOverride?: string) {
    const body = (bodyOverride ?? text).trim();
    if (!body) return;
    if (!bodyOverride && (!canSend)) return;
    setSendError(null);

    // Preview guard: in preview mode we still clear the composer so
    // the visitor sees the input reset — but no message is ever saved
    // to the device, no POST /api/messages fires, and no optimistic
    // bubble is appended. The landing visitor's tap on "Send" is a
    // visual demo only.
    if (preview) {
      if (!bodyOverride) setText('');
      return;
    }

    // 1. Save on device FIRST. This is the owner directive: free
    //    personal content must be device-local before any transport
    //    attempt. The optimistic UI append comes from the saved
    //    record so a refresh (even offline) brings the message back.
    const createdAt = new Date().toISOString();
    const repo = deviceRepoRef.current;
    let localId: string | null = null;
    const appendOptimistic = (id: string, state: DeliveryState) => {
      setMessages((prev) => [...prev, {
        id, mine: true, body, createdAt, senderUserId: visitor.id, deliveryState: state,
      }]);
    };

    const beginTransport = () => {
      // Clear the composer only after we have at least persisted
      // locally (or chosen to continue in volatile mode). A failed
      // transport does NOT re-populate the composer — the saved
      // record still holds the body on the device.
      if (!bodyOverride) setText('');
      startTransition(async () => {
        if (localId && repo) {
          try { await repo.markSending(localId); } catch { /* best effort */ }
          setMessages((prev) => prev.map((m) => m.id === localId ? { ...m, deliveryState: 'sending' } : m));
        }
        const controller = new AbortController();
        // 15s hard cap: a hung request must not block subsequent sends.
        const timeoutId = setTimeout(() => controller.abort(), 15_000);
        try {
          const r = await fetch('/api/messages', {
            method: 'POST',
            headers: { 'content-type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ ownerUserId: owner.id, body }),
            signal: controller.signal,
          });
          if (!r.ok) {
            if (r.status === 429) {
              setSendError('Sending too fast — try again in a moment.');
            } else if (r.status === 413) {
              let code = '';
              try { code = ((await r.json()) as { error?: string }).error ?? ''; } catch { /* ignore */ }
              setSendError(
                code === 'attachment_not_supported_on_server'
                  ? 'Attachments are not supported on the server yet. Only text messages send through.'
                  : 'Message is too long to send.',
              );
            } else if (r.status === 403) {
              setSendError('This message is not allowed by the storage policy.');
            } else {
              setSendError('Message failed to send. Tap Send to retry.');
            }
            if (localId && repo) {
              try { await repo.markFailed(localId, `http_${r.status}`); } catch { /* best effort */ }
            }
            if (localId) {
              setMessages((prev) => prev.map((m) => m.id === localId ? { ...m, deliveryState: 'failed' } : m));
            }
            return;
          }
          const data = await r.json() as {
            conversation: { id: string; status: string };
            message: { id: string; senderUserId: string; body: string; createdAt: string; readAt?: string };
          };
          setConversationId(data.conversation.id);
          setStatus(data.conversation.status as 'pending' | 'accepted' | 'declined' | 'blocked');
          if (localId && repo) {
            // HTTP 2xx from the transitional mediator proves server
            // acceptance only. Recipient-side delivery is unknown
            // until the recipient's client actually reads the row.
            try { await repo.markAccepted(localId, data.message.id); } catch { /* best effort */ }
          }
          // Reconcile optimistic row with the server-assigned id and
          // the HONEST acceptance state (never 'delivered' here).
          if (localId) {
            setMessages((prev) => prev.map((m) => m.id === localId
              ? { ...m, deliveryState: 'accepted', serverMessageId: data.message.id, readAt: data.message.readAt }
              : m));
          }
        } catch (err) {
          const reason = (err instanceof DOMException && err.name === 'AbortError') ? 'timeout' : 'network';
          if (reason === 'timeout') {
            setSendError('Message timed out. Check your connection and tap Send to retry.');
          } else {
            setSendError('You appear to be offline. The message is saved on this device and will stay here until you retry.');
          }
          if (localId && repo) {
            try { await repo.markOffline(localId, reason); } catch { /* best effort */ }
          }
          if (localId) {
            setMessages((prev) => prev.map((m) => m.id === localId ? { ...m, deliveryState: 'offline' } : m));
          }
        } finally {
          clearTimeout(timeoutId);
        }
      });
    };

    (async () => {
      if (repo) {
        try {
          const { record } = await repo.saveOutgoing({
            conversationId: deviceConvId, senderUserId: visitor.id, body, createdAt,
          });
          localId = record.id;
          appendOptimistic(record.id, 'saved');
        } catch {
          // Device save failed — surface this without pretending the
          // message is persisted. The UI shows a volatile row that
          // will disappear on refresh; the user is warned via the
          // idbStatus banner that nothing is being saved here.
          setIdbStatus('error');
          const volatileId = `vol_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
          localId = null; // explicitly: no device record to mark
          appendOptimistic(volatileId, 'offline');
        }
      } else {
        // IDB unavailable (private browsing / old browser). Keep the
        // row in-memory this session only; the banner has already
        // been shown.
        const volatileId = `vol_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
        appendOptimistic(volatileId, 'offline');
      }
      beginTransport();
    })();
  }

  function sendCapturedPhoto(dataUrl: string) {
    // Preview guard: the call-centre overlay's capture callback never
    // produces a message in preview — `send()` itself also guards,
    // this is just an explicit early return for clarity.
    if (preview) return;
    // Caption lets the renderer detect an inline-image message.
    send(`[📷 photo]\n${dataUrl}`);
  }

  // Attachment upload — reads the picked file as a data URL and sends it
  // inline with a [📎 attachment] header so MessageBubble can render a
  // download card. 2 MB cap keeps the JSON store from ballooning.
  const ATTACHMENT_MAX_BYTES = 2 * 1024 * 1024;
  function onPickAttachment(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    // Reset the input so re-selecting the same file still fires onChange.
    ev.target.value = '';
    if (!file) return;
    // Preview guard: no file is ever read, encoded or sent. The input
    // is cleared above so the visitor sees the normal "picker closed"
    // state, nothing more.
    if (preview) return;
    if (file.size > ATTACHMENT_MAX_BYTES) {
      alert(`File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Max 2 MB.`);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!dataUrl) return;
      // Header line encodes name + mime so the bubble can label + download.
      // Pipe is a safe delimiter — filenames can't legally contain "|" on
      // most OSes, and we JSON-stringify to escape any that slip through.
      const header = JSON.stringify({ name: file.name, type: file.type || 'application/octet-stream', size: file.size });
      send(`[📎 attachment]\n${header}\n${dataUrl}`);
    };
    reader.readAsDataURL(file);
  }


  if (viewingOwnDestination) {
    return (
      <div className="p-6 text-sm text-ink-400">
        This is your own NEX destination. Share your link with people and messages will appear in your{' '}
        <a href="/inbox" className="text-brand-500 underline">inbox</a>.
      </div>
    );
  }

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 p-3">
      <div className={`relative flex flex-col rounded-xl2 bg-ink-50 overflow-hidden ring-1 ring-ink-200/60 ${preview ? 'flex-1 min-h-0' : 'flex-1 min-h-[55vh]'}`}>
        {/*
         * Chat container background layer.
         *
         * Dedicated absolute-positioned wrapper (not an unwrapped <img>)
         * so the layer is guaranteed the container's full height / width
         * regardless of flex-item intrinsic sizing. Inline styles bypass
         * Tailwind so this cannot be shadowed by compile / purge issues.
         * `inset: 0` + the parent's `relative overflow-hidden` guarantee
         * the image is clipped to the rounded corners of the chat
         * container. `pointerEvents: none` lets bubbles / input receive
         * clicks; `zIndex: 0` keeps the layer behind the scroll area and
         * input footer (both marked `relative`, so they create their own
         * stacking contexts on top).
         */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 0,
            backgroundImage: "url('/chat-container-bg.png')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        {/* Shop discovery arrow — sits at the top of the chat container,
            above the message scroll area. No surrounding "container bar":
            just a small centred chevron over the chat wallpaper. When
            expanded, the panel paints its own backdrop so inputs stay
            legible. The scroll area below yields space for the expanded
            panel because both children are flex children of the column. */}
        <div style={{ position: 'relative', zIndex: 1 }}>
          <ChatShopDiscovery defaultCountry={visitor.country} />
        </div>
        <div ref={scrollRef} style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto chat-scroll p-4 flex flex-col gap-2">
          {messages.length === 0 && (
            <div className="text-center text-xs text-ink-400 mt-4 max-w-xs mx-auto space-y-1">
              <div className="text-sm text-ink-700 font-medium">
                Chat with {owner.displayName} in your own language.
              </div>
              <div>
                Talk to any NEX seller or buyer without a language gap — your first message creates a request.
              </div>
            </div>
          )}
          {messages.map((m, i) => {
            const prev = i > 0 ? messages[i - 1] : undefined;
            const next = i < messages.length - 1 ? messages[i + 1] : undefined;
            const showDate = !prev || !isSameDay(prev.createdAt, m.createdAt);
            const sameAsPrev = !!prev && prev.senderUserId === m.senderUserId && !showDate;
            const sameAsNext = !!next && next.senderUserId === m.senderUserId && isSameDay(next.createdAt, m.createdAt);
            const isFirstOfGroup = !sameAsPrev;
            const isLastOfGroup = !sameAsNext;
            return (
              <div key={m.id} className="contents">
                {showDate && !preview && <DateSeparator iso={m.createdAt} />}
                <BubbleShell
                  mine={m.mine}
                  createdAt={m.createdAt}
                  readAt={m.readAt}
                  isFirstOfGroup={isFirstOfGroup}
                  isLastOfGroup={isLastOfGroup}
                  showSender={!m.mine && isFirstOfGroup}
                  senderName={owner.displayName}
                  deliveryState={m.deliveryState}
                >
                  <MessageBubble mine={m.mine} body={m.body} isLastOfGroup={isLastOfGroup} />
                </BubbleShell>
              </div>
            );
          })}
          {status === 'pending' && messages.length > 0 && (
            <div className="self-center text-[11px] text-ink-400 mt-2">Waiting for {owner.displayName} to accept the request…</div>
          )}
          {status === 'declined' && <div className="self-center text-[11px] text-off">Your request was declined.</div>}
          {status === 'blocked' && <div className="self-center text-[11px] text-off">You cannot message this person.</div>}
        </div>
        {idbStatus !== 'ok' && (
          <div
            role="status"
            aria-live="polite"
            style={{ position: 'relative', zIndex: 1 }}
            className="px-3 py-1 text-[11px] text-center border-t border-black/5 bg-yellow-50/80 text-ink-700"
          >
            {idbStatus === 'unavailable'
              ? 'Device storage is unavailable in this browser session — messages you send here will not be saved after you leave this page.'
              : 'Saving to this device failed — messages you send here may not survive a refresh.'}
          </div>
        )}
        {sendError && (
          <div
            role="status"
            aria-live="polite"
            style={{ position: 'relative', zIndex: 1 }}
            className="px-3 py-1 text-[11px] text-off text-center border-t border-black/5 bg-red-50/60"
          >
            {sendError}
          </div>
        )}
        <div style={{ position: 'relative', zIndex: 1 }} className="p-2 border-t border-black/10 rounded-b-xl2 flex items-center gap-1.5">
          <CallCentreTriggerButton onClick={() => setCallCentreOpen(true)} />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach file"
            title="Attach file"
            className="shrink-0 w-10 h-10 grid place-items-center rounded-full bg-white border border-ink-200 hover:bg-ink-50 text-ink-700 transition"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M21.44 11.05l-9.19 9.19a5.5 5.5 0 01-7.78-7.78l9.19-9.19a3.5 3.5 0 014.95 4.95L9.5 17.33a1.5 1.5 0 01-2.12-2.12L15.07 7.5" />
            </svg>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            onChange={onPickAttachment}
            className="hidden"
            aria-hidden="true"
          />
          <input
            value={text}
            onChange={(e) => { setText(e.target.value); if (sendError) setSendError(null); }}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={`Message ${owner.displayName}…`}
            className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-ink-200 outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 bg-white transition"
          />
          <button
            onClick={() => send()}
            disabled={!canSend}
            className="shrink-0 px-3 py-2 rounded-xl bg-brand-500 text-white font-medium hover:bg-brand-600 active:scale-[0.97] transition disabled:opacity-40 disabled:hover:bg-brand-500"
          >
            Send
          </button>
        </div>
        {/* Dancing-dots contacts trigger — no button shell, just three bold
            dots that take turns rising. Sits inside the chat container,
            above the send button, so it's reachable without reaching the
            floating-FAB corner. */}
        <button
          type="button"
          onClick={onOpenContacts}
          aria-label="Open contacts"
          title="Contacts"
          style={{ position: 'absolute', right: '0.75rem', bottom: '3.5rem', zIndex: 2 }}
          className="relative p-1.5 bg-transparent border-0 outline-none focus:outline-none flex flex-col items-center gap-[3px] cursor-pointer"
        >
          <span className="w-1.5 h-1.5 rounded-full bg-ink-900 dot-dance" style={{ animationDelay: '0s' }} />
          <span className="w-1.5 h-1.5 rounded-full bg-ink-900 dot-dance" style={{ animationDelay: '0.2s' }} />
          <span className="w-1.5 h-1.5 rounded-full bg-ink-900 dot-dance" style={{ animationDelay: '0.4s' }} />
          <ContactsUnreadDot />
        </button>
        <CallCentre
          open={callCentreOpen}
          onClose={() => setCallCentreOpen(false)}
          onCapture={sendCapturedPhoto}
          peerName={owner.displayName}
        />
      </div>
      {/*
       * Visitor-identity footer. Hidden in preview (landing page) — the
       * marketing mock should not advertise the visitor's NEX ID / Guest
       * state / claim link inside the chassis. The live `/[slug]` route
       * keeps it, so claimed/guest visitors still see their identity.
       */}
      {!preview && (
      <div className="text-[11px] text-ink-400 text-center">
        You are <span className="font-mono">{visitor.nexId}</span> · {visitor.state === 'guest' ? 'NEX Guest' : visitor.displayName}
        {visitor.state === 'guest' && (
          <>
            {' · '}
            <a href="/claim" className="text-brand-500 underline">Claim my NEX ID</a>
          </>
        )}
      </div>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Bubble primitives — timestamp formatting, read-tick SVG, date separator,
// and the grouping/footer shell. Shared with InboxClient so both chat
// surfaces render the same WhatsApp/iMessage-style metadata.
// ---------------------------------------------------------------------------

export function formatBubbleTime(iso: string): string {
  try {
    const d = new Date(iso);
    const h = d.getHours();
    const m = d.getMinutes();
    const hh = ((h + 11) % 12) + 1;
    const mm = m < 10 ? `0${m}` : `${m}`;
    const ap = h < 12 ? 'AM' : 'PM';
    return `${hh}:${mm} ${ap}`;
  } catch { return ''; }
}

export function isSameDay(aIso: string, bIso: string): boolean {
  const a = new Date(aIso);
  const b = new Date(bIso);
  return a.getFullYear() === b.getFullYear()
    && a.getMonth() === b.getMonth()
    && a.getDate() === b.getDate();
}

function formatDateChip(iso: string): string {
  const d = new Date(iso);
  const now = new Date();
  if (isSameDay(iso, now.toISOString())) return 'Today';
  const yest = new Date(now);
  yest.setDate(now.getDate() - 1);
  if (isSameDay(iso, yest.toISOString())) return 'Yesterday';
  const weekAgo = new Date(now);
  weekAgo.setDate(now.getDate() - 7);
  if (d > weekAgo) return d.toLocaleDateString(undefined, { weekday: 'long' });
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: d.getFullYear() === now.getFullYear() ? undefined : 'numeric' });
}

export function DateSeparator({ iso }: { iso: string }) {
  // Night / day indicator — moon icon between 18:00 and 06:00 local time,
  // sun icon otherwise. Based on the message timestamp, not the current
  // wall clock, so historical chips stay meaningful.
  const hour = new Date(iso).getHours();
  const isNight = hour < 6 || hour >= 18;
  return (
    <div className="self-start sticky top-0 z-10 -ml-2 -mt-2 inline-flex items-center gap-1 px-2 py-0.5 rounded-br-md rounded-tl-md bg-white/85 backdrop-blur-sm text-[10px] font-semibold uppercase tracking-wide text-ink-500 shadow-sm">
      {isNight ? (
        // Moon
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      ) : (
        // Sun
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
      )}
      {formatDateChip(iso)}
    </div>
  );
}

/**
 * Two-tick read receipt, WhatsApp style:
 *   - sent only (no readAt): gray double-tick
 *   - read (readAt present): blue double-tick
 * We don't track delivered-vs-sent separately — the server-persisted message
 * is treated as "delivered" (both ticks visible from the start).
 */
function ReadTicks({ read, onBrand }: { read: boolean; onBrand: boolean }) {
  const color = read ? '#60A5FA' : (onBrand ? 'rgba(255,255,255,0.85)' : '#94A3B8');
  return (
    <svg width="14" height="10" viewBox="0 0 16 10" fill="none" aria-hidden="true">
      <path d="M1 5.5L4.2 8.5L9 2.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M6.5 5.5L9.5 8.5L15 2.5" stroke={color} strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/**
 * Wraps a bubble with WhatsApp/iMessage-style metadata:
 *   - optional sender-name chip above the first bubble of an incoming run
 *   - the bubble itself (children)
 *   - a footer line under the bubble with timestamp + (outgoing) read ticks
 * Spacing tightens between consecutive same-sender bubbles.
 */
export function BubbleShell({
  mine,
  createdAt,
  readAt,
  isFirstOfGroup,
  isLastOfGroup,
  showSender,
  senderName,
  deliveryState,
  children,
}: {
  mine: boolean;
  createdAt: string;
  readAt?: string;
  isFirstOfGroup: boolean;
  isLastOfGroup: boolean;
  showSender: boolean;
  senderName?: string;
  /**
   * Device-level delivery state for mine messages. When provided and
   * NOT 'delivered', a small italic label replaces the read-ticks —
   * so the bubble is never shown as delivered just because it was
   * saved locally.
   */
  deliveryState?: DeliveryState;
  children: React.ReactNode;
}) {
  return (
    <div className={`flex flex-col max-w-[80%] ${mine ? 'self-end items-end' : 'self-start items-start'} ${isFirstOfGroup ? 'mt-2' : 'mt-0.5'}`}>
      {showSender && senderName && (
        <span className="text-[10px] font-semibold text-ink-500 mb-0.5 px-1">{senderName}</span>
      )}
      {children}
      {isLastOfGroup && (
        <span className={`inline-flex items-center gap-1 mt-0.5 px-1 text-[10px] text-ink-400`}>
          <span>{formatBubbleTime(createdAt)}</span>
          {mine && (
            // Only a readAt from the server (via ReadTicks) can claim
            // recipient-side viewing. Every other state — including
            // 'accepted' — gets an explicit, non-tick label so the UI
            // never implies "delivered to the human" from server
            // acceptance alone.
            readAt
              ? <ReadTicks read={true} onBrand={false} />
              : deliveryState
                ? <span className="italic">{deliveryLabel(deliveryState)}</span>
                : <ReadTicks read={false} onBrand={false} />
          )}
        </span>
      )}
    </div>
  );
}

// Short, honest label for a sender-visible delivery state. The
// transitional transport mediator (server JSON mock) can only prove
// that it accepted a message; it cannot prove recipient-side
// delivery. 'delivered' is reserved for a future transport that
// returns a true recipient acknowledgement — the current build
// never auto-promotes a message to it.
function deliveryLabel(s: DeliveryState): string {
  switch (s) {
    case 'saved': return 'Saved on this device';
    case 'sending': return 'Sending…';
    case 'accepted': return 'Sent — awaiting delivery';
    case 'failed': return 'Failed — tap Send to retry';
    case 'offline': return 'Offline — waiting';
    case 'delivered': return 'Delivered';
  }
}

// ---------------------------------------------------------------------------
// MessageBubble — renders inline photo attachments captured by CallCentre,
// otherwise plain text. Photo messages start with "[📷 photo]\n<dataUrl>".
// Grouping info (`isLastOfGroup`) tunes the bottom corner so the last
// bubble in a same-sender run gets a slight tail cut (iMessage style).
// ---------------------------------------------------------------------------
function MessageBubble({ mine, body, isLastOfGroup = true }: { mine: boolean; body: string; isLastOfGroup?: boolean }) {
  const tail = isLastOfGroup
    ? (mine ? 'rounded-br-md' : 'rounded-bl-md')
    : '';
  const photoPrefix = '[📷 photo]\n';
  if (body.startsWith(photoPrefix)) {
    const dataUrl = body.slice(photoPrefix.length);
    if (dataUrl.startsWith('data:image/')) {
      return (
        <div className={`rounded-2xl overflow-hidden ${tail}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={dataUrl} alt="Shared photo" className="block w-full h-auto" />
        </div>
      );
    }
  }
  if (body.startsWith('[📎 attachment]\n')) {
    return <AttachmentCard mine={mine} body={body} />;
  }
  if (body.startsWith('[QUOTE_REQUEST]')) {
    return <QuoteRequestCard mine={mine} body={body} />;
  }
  if (body.startsWith('[CONNECTION_REQUEST]')) {
    return <ConnectionRequestCard mine={mine} body={body} />;
  }
  if (body.startsWith('[CONNECTION_STATUS]')) {
    return <ConnectionStatusCard mine={mine} body={body} />;
  }
  return (
    <div className={`px-3 py-2 rounded-2xl ${tail} text-sm whitespace-pre-wrap shadow-[0_2px_8px_rgba(10,11,16,0.07),0_1px_2px_rgba(10,11,16,0.05)] ${mine ? 'bg-brand-400 text-white' : 'bg-white border border-ink-100'}`}>
      {body}
    </div>
  );
}

/**
 * Attachment card — renders a filename + size + download link for files
 * sent via the attach button. Body format:
 *   [📎 attachment]\n<JSON meta>\n<data URL>
 * where meta is `{ name, type, size }`. Malformed meta falls back to a
 * plain "Attachment" label so broken messages never crash the thread.
 */
function AttachmentCard({ mine, body }: { mine: boolean; body: string }) {
  const lines = body.split('\n');
  const metaLine = lines[1] ?? '';
  const dataUrl = lines.slice(2).join('\n');
  let meta: { name?: string; type?: string; size?: number } = {};
  try { meta = JSON.parse(metaLine); } catch { /* keep defaults */ }
  const name = meta.name || 'Attachment';
  const size = typeof meta.size === 'number'
    ? meta.size < 1024 ? `${meta.size} B`
      : meta.size < 1024 * 1024 ? `${(meta.size / 1024).toFixed(0)} KB`
      : `${(meta.size / 1024 / 1024).toFixed(1)} MB`
    : '';
  return (
    <a
      href={dataUrl || '#'}
      download={name}
      className={`max-w-[80%] flex items-center gap-3 px-3 py-2 rounded-2xl text-sm no-underline ${mine ? 'self-end bg-brand-500 text-white' : 'self-start bg-white border border-ink-100 text-ink-700'}`}
    >
      <span className={`shrink-0 w-9 h-9 grid place-items-center rounded-lg ${mine ? 'bg-white/20' : 'bg-ink-50'}`} aria-hidden="true">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        {size && <span className={`block text-[11px] ${mine ? 'text-white/80' : 'text-ink-400'}`}>{size}</span>}
      </span>
    </a>
  );
}

/**
 * Structured quote-request card. The chat message always carries both a
 * machine-parseable [QUOTE_REQUEST]{json} header on line 1 and a human-readable
 * body below — if the JSON header is malformed we fall back to the plain text.
 */
export function QuoteRequestCard({ mine, body }: { mine: boolean; body: string }) {
  const firstNewline = body.indexOf('\n');
  const header = firstNewline === -1 ? body : body.slice(0, firstNewline);
  const rest = firstNewline === -1 ? '' : body.slice(firstNewline + 1);
  const jsonPart = header.slice('[QUOTE_REQUEST]'.length).trim();
  let reference = '';
  try {
    const obj = JSON.parse(jsonPart) as { reference?: string };
    reference = obj.reference ?? '';
  } catch {
    // Malformed header — show as plain message instead of a broken card.
    return (
      <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${mine ? 'self-end bg-brand-500 text-white' : 'self-start bg-white border border-ink-100'}`}>
        {rest || body}
      </div>
    );
  }
  return (
    <div className={`max-w-[85%] rounded-2xl overflow-hidden border ${mine ? 'self-end border-brand-500/40 bg-brand-500/5' : 'self-start border-ink-200 bg-white'}`}>
      <div className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide ${mine ? 'bg-brand-500 text-white' : 'bg-ink-50 text-ink-700'}`}>
        Quote request {reference && <span className="font-mono normal-case tracking-normal ml-1">· {reference}</span>}
      </div>
      <pre className="px-3 py-2 text-xs font-sans text-ink-700 whitespace-pre-wrap break-words m-0">{rest}</pre>
    </div>
  );
}

/**
 * Connection-request card. Delivered as a chat message with header
 * `[CONNECTION_REQUEST]{json}` and a human-readable greeting on the next
 * line(s). The payload carries the invitationId so the recipient's Accept
 * / Reject buttons can PATCH the correct invitation.
 *
 * Buttons are only shown when:
 *   - this message is NOT ours (we didn't send the request), AND
 *   - the invitation has not already been resolved (tracked via local
 *     component state after a click so the user sees the result instantly)
 */
export function ConnectionRequestCard({ mine, body }: { mine: boolean; body: string }) {
  const firstNewline = body.indexOf('\n');
  const header = firstNewline === -1 ? body : body.slice(0, firstNewline);
  const rest = firstNewline === -1 ? '' : body.slice(firstNewline + 1);
  const jsonPart = header.slice('[CONNECTION_REQUEST]'.length).trim();
  type Payload = {
    invitationId?: string;
    requesterNexId?: string;
    requesterDisplayName?: string;
    expiresAt?: string | null;
  };
  let payload: Payload = {};
  try { payload = JSON.parse(jsonPart) as Payload; } catch { /* fall through to plain */ }

  const { preview } = usePreviewMode();
  const [resolved, setResolved] = useState<null | 'accepted' | 'rejected' | 'failed'>(null);
  const [busy, setBusy] = useState(false);

  async function act(action: 'accept' | 'reject') {
    if (!payload.invitationId || busy) return;
    if (preview) {
      // Preview visitors cannot accept / reject real invitations.
      // Silently resolve to the "visual" outcome so the card shows
      // the same confirmation UI as production — but no PATCH fires.
      setResolved(action === 'accept' ? 'accepted' : 'rejected');
      return;
    }
    setBusy(true);
    try {
      const r = await fetch(`/api/contacts/requests/${encodeURIComponent(payload.invitationId)}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ action }),
      });
      if (r.ok) setResolved(action === 'accept' ? 'accepted' : 'rejected');
      else setResolved('failed');
    } catch {
      setResolved('failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`max-w-[85%] rounded-2xl overflow-hidden border ${mine ? 'self-end border-brand-500/40 bg-brand-500/5' : 'self-start border-ink-200 bg-white'}`}>
      <div className={`px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide ${mine ? 'bg-brand-500 text-white' : 'bg-ink-50 text-ink-700'}`}>
        Connection request
        {payload.requesterDisplayName && (
          <span className="normal-case tracking-normal ml-1 font-normal">
            from {payload.requesterDisplayName}
            {payload.requesterNexId && <span className="font-mono ml-1">· {payload.requesterNexId}</span>}
          </span>
        )}
      </div>
      <div className="px-3 py-2 text-sm text-ink-700 whitespace-pre-wrap break-words">
        {rest || `Hey! 👋 Wants to connect with you on NEX.`}
      </div>
      {!mine && (
        <div className="px-3 pb-3 flex gap-2">
          {resolved === 'accepted' ? (
            <div className="text-[12px] text-ok font-medium">You accepted — you're now contacts.</div>
          ) : resolved === 'rejected' ? (
            <div className="text-[12px] text-ink-400">You declined this request.</div>
          ) : resolved === 'failed' ? (
            <div className="text-[12px] text-off">Couldn't record your reply — try again from the Contacts drawer.</div>
          ) : (
            <>
              <button
                type="button"
                disabled={busy || !payload.invitationId}
                onClick={() => act('accept')}
                className="h-9 px-4 rounded-full bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-sm font-medium"
              >
                Accept
              </button>
              <button
                type="button"
                disabled={busy || !payload.invitationId}
                onClick={() => act('reject')}
                className="h-9 px-4 rounded-full bg-white border border-ink-200 hover:bg-ink-50 disabled:opacity-40 text-ink-700 text-sm font-medium"
              >
                Reject
              </button>
            </>
          )}
        </div>
      )}
      {mine && (
        <div className="px-3 pb-3 text-[11px] text-ink-400 italic">
          You sent this request{payload.expiresAt ? ' · 24h to respond' : ''}.
        </div>
      )}
    </div>
  );
}

/**
 * Connection-status pill. Appended to the conversation after the recipient
 * accepts or rejects so both parties see the outcome in-thread. Payload is
 * `[CONNECTION_STATUS]{ state: 'accepted' | 'rejected', at, invitationId }`.
 */
export function ConnectionStatusCard({ mine: _mine, body }: { mine: boolean; body: string }) {
  const jsonPart = body.slice('[CONNECTION_STATUS]'.length).trim();
  let state: 'accepted' | 'rejected' | 'unknown' = 'unknown';
  try {
    const obj = JSON.parse(jsonPart) as { state?: string };
    if (obj.state === 'accepted' || obj.state === 'rejected') state = obj.state;
  } catch { /* fall through */ }
  const label =
    state === 'accepted' ? 'Connection accepted — you are now contacts.' :
    state === 'rejected' ? 'Connection request declined.' :
                            'Connection update.';
  const tone =
    state === 'accepted' ? 'bg-brand-500/5 border-brand-500/20 text-ink-700' :
    state === 'rejected' ? 'bg-ink-50 border-ink-200 text-ink-400' :
                            'bg-ink-50 border-ink-200 text-ink-400';
  return (
    <div className={`self-center text-[11px] px-3 py-1.5 rounded-full border ${tone}`}>
      {label}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Shop / Profile / About / Location views
// ---------------------------------------------------------------------------
// ---------------------------------------------------------------------------
// Shop view — list ↔ detail ↔ basket ↔ quote-form ↔ review ↔ confirmation.
// All sub-views live inside the same container so the user never loses state
// on back-and-forth navigation. Prices shown in the product's currency.
// ---------------------------------------------------------------------------
type ShopScreen = 'list' | 'detail' | 'basket' | 'form' | 'review' | 'confirm';

interface HydratedLine {
  itemId: string;
  productId: string;
  variantId: string | null;
  qty: number;
  name: string;
  variantLabel: string | null;
  unitPriceMinor: number;
  currency: string;
  lineSubtotalMinor: number;
  image: string | null;
  sku: string | null;
  available: boolean;
}

interface HydratedBasket {
  lines: HydratedLine[];
  subtotalMinor: number;
  currency: string | null;
  mixedCurrency: boolean;
}

function currencySymbol(c: string | null | undefined): string {
  if (c === 'GBP') return '£';
  if (c === 'USD') return '$';
  if (c === 'EUR') return '€';
  if (c === 'IDR') return 'Rp ';
  return '';
}
function fmtPriceMinor(minor: number, c: string | null | undefined): string {
  const sym = currencySymbol(c);
  return `${sym}${(minor / 100).toFixed(2)}${c ? ` ${c}` : ''}`;
}
function emptyDraft(prefill: SavedQuoteDetails | null | undefined): QuoteDraft {
  return {
    fullName: prefill?.fullName ?? '',
    email: prefill?.email ?? '',
    phone: prefill?.phone ?? '',
    street: prefill?.address.street ?? '',
    city: prefill?.address.city ?? '',
    region: prefill?.address.region ?? '',
    postcode: prefill?.address.postcode ?? '',
    country: prefill?.address.country ?? '',
    customerMessage: '',
  };
}

interface QuoteDraft {
  fullName: string;
  email: string;
  phone: string;
  street: string;
  city: string;
  region: string;
  postcode: string;
  country: string;
  customerMessage: string;
}

function ShopView({ products, currency, owner, visitor, resetKey }: { products: Product[]; currency: string; owner: NexUser; visitor: NexUser; resetKey: number }) {
  // Preview mode — suppress basket GETs and all write handlers
  // (POST add, PATCH qty, DELETE line, POST /api/quotes). The visual
  // flow (list → detail → basket → form → review) still transitions
  // so the visitor sees the real screens; only the mutations are no-ops.
  const { preview } = usePreviewMode();
  const [screen, setScreen] = useState<ShopScreen>('list');

  // When the SHOP nav icon is clicked while already on shop, the parent
  // bumps resetKey. Return the user to the product list (useful if they
  // were on cart / detail / form and want to carry on browsing).
  useEffect(() => {
    if (resetKey > 0) setScreen('list');
  }, [resetKey]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [basket, setBasket] = useState<HydratedBasket | null>(null);
  const [draft, setDraft] = useState<QuoteDraft>(() => emptyDraft(visitor.savedQuoteDetails));
  const [idempotencyKey, setIdempotencyKey] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [confirmedQuote, setConfirmedQuote] = useState<QuoteRequest | null>(null);

  const viewingOwn = visitor.id === owner.id;
  const selected = useMemo(() => products.find((p) => p.id === selectedId) ?? null, [products, selectedId]);
  const lineCount = basket?.lines.reduce((a, l) => a + l.qty, 0) ?? 0;

  // Fetch basket on mount. Guests + claimed both have baskets (keyed by session).
  //
  // Preview guard: skip the GET entirely. `basket` stays null, the
  // BasketPill hides (lineCount === 0), and the empty-basket screen
  // renders when the visitor taps through — matching how the live
  // app would render for a brand-new visitor who has not added
  // anything yet.
  useEffect(() => {
    if (preview) return;
    if (viewingOwn) return;
    (async () => {
      const r = await fetch(`/api/basket/${owner.id}`, { credentials: 'include' });
      if (r.ok) {
        const d = await r.json() as { hydrated: HydratedBasket };
        setBasket(d.hydrated);
      }
    })();
  }, [owner.id, viewingOwn, preview]);

  async function refreshBasket() {
    if (preview) return;
    const r = await fetch(`/api/basket/${owner.id}`, { credentials: 'include' });
    if (r.ok) {
      const d = await r.json() as { hydrated: HydratedBasket };
      setBasket(d.hydrated);
    }
  }

  function openDetail(productId: string) {
    setSelectedId(productId);
    setScreen('detail');
  }

  function openBasket() {
    setScreen('basket');
  }

  function openForm() {
    // Fresh idempotency key per form session — lets client retry safely.
    const uuid =
      typeof crypto !== 'undefined' && 'randomUUID' in crypto
        ? crypto.randomUUID()
        : `k-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    setIdempotencyKey(uuid);
    setSubmitError(null);
    setDraft(emptyDraft(visitor.savedQuoteDetails));
    setScreen('form');
  }

  if (viewingOwn) {
    return (
      <div className="p-6 text-sm text-ink-400">
        This is your own NEX destination. The shop/basket flow is for visitors.
      </div>
    );
  }

  if (products.length === 0 && screen === 'list') {
    return <div className="p-6 text-sm text-ink-400">{owner.displayName} hasn&apos;t published any products yet.</div>;
  }

  // --- LIST --------------------------------------------------------------
  if (screen === 'list') {
    return (
      <div className="flex flex-col">
        <BasketPill count={lineCount} subtotal={basket && !basket.mixedCurrency ? fmtPriceMinor(basket.subtotalMinor, basket.currency) : null} onClick={openBasket} />
        <div className="p-3 grid grid-cols-2 gap-3">
          {products.map((p) => (
            <ProductCard key={p.id} product={p} currency={currency} onOpen={() => openDetail(p.id)} />
          ))}
        </div>
      </div>
    );
  }

  // --- DETAIL ------------------------------------------------------------
  if (screen === 'detail' && selected) {
    return (
      <ProductDetail
        product={selected}
        ownerUserId={owner.id}
        onBack={() => setScreen('list')}
        onAdded={async () => { await refreshBasket(); setScreen('basket'); }}
      />
    );
  }

  // --- BASKET ------------------------------------------------------------
  if (screen === 'basket') {
    return (
      <BasketScreen
        basket={basket}
        ownerUserId={owner.id}
        onBack={() => setScreen('list')}
        onChanged={refreshBasket}
        onRequestQuote={openForm}
      />
    );
  }

  // --- QUOTE FORM --------------------------------------------------------
  if (screen === 'form') {
    return (
      <QuoteForm
        draft={draft}
        setDraft={setDraft}
        basket={basket}
        onBack={() => setScreen('basket')}
        onNext={() => setScreen('review')}
      />
    );
  }

  // --- REVIEW ------------------------------------------------------------
  if (screen === 'review') {
    return (
      <ReviewScreen
        draft={draft}
        basket={basket}
        submitting={submitting}
        submitError={submitError}
        onBack={() => setScreen('form')}
        onSubmit={async () => {
          // Preview guard: review-screen "Submit" must never create a
          // real quote request against Alex's inbox. The button still
          // appears to work (brief spinner, no error) but no network
          // call fires and the visitor stays on the review screen.
          if (preview) {
            setSubmitError('This is a preview — submit works on the live destination at /alex.');
            return;
          }
          setSubmitting(true);
          setSubmitError(null);
          try {
            const r = await fetch('/api/quotes', {
              method: 'POST',
              headers: { 'content-type': 'application/json' },
              credentials: 'include',
              body: JSON.stringify({
                ownerUserId: owner.id,
                idempotencyKey,
                customerMessage: draft.customerMessage.trim() || null,
                customer: {
                  fullName: draft.fullName.trim(),
                  email: draft.email.trim(),
                  phone: draft.phone.trim(),
                  address: {
                    street: draft.street.trim(),
                    city: draft.city.trim(),
                    region: draft.region.trim() || null,
                    postcode: draft.postcode.trim() || null,
                    country: draft.country.trim(),
                  },
                },
              }),
            });
            if (!r.ok) {
              const err = (await r.json().catch(() => null)) as { error?: string } | null;
              setSubmitError(err?.error ?? `HTTP ${r.status}`);
              return;
            }
            const data = (await r.json()) as { quote: QuoteRequest };
            setConfirmedQuote(data.quote);
            await refreshBasket();
            setScreen('confirm');
          } catch (e) {
            setSubmitError(e instanceof Error ? e.message : 'network_error');
          } finally {
            setSubmitting(false);
          }
        }}
      />
    );
  }

  // --- CONFIRMATION ------------------------------------------------------
  if (screen === 'confirm' && confirmedQuote) {
    return (
      <ConfirmationScreen
        quote={confirmedQuote}
        ownerName={owner.displayName}
        onBackToShop={() => {
          setConfirmedQuote(null);
          setScreen('list');
        }}
      />
    );
  }

  return null;
}

function BasketPill({ count, subtotal, onClick }: { count: number; subtotal: string | null; onClick: () => void }) {
  if (count === 0) return null;
  return (
    <button
      onClick={onClick}
      className="mx-3 mt-3 flex items-center justify-between rounded-xl bg-brand-500 text-white px-3 py-2 shadow-soft hover:bg-brand-600 active:scale-[0.99] transition"
    >
      <div className="flex items-center gap-2 text-sm font-medium">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 2l-2 5v13a2 2 0 002 2h12a2 2 0 002-2V7l-2-5z" />
          <path d="M4 7h16" />
          <path d="M9 11a3 3 0 006 0" />
        </svg>
        <span>Basket · {count} item{count === 1 ? '' : 's'}</span>
      </div>
      {subtotal && <span className="font-semibold text-sm">{subtotal}</span>}
    </button>
  );
}

function ProductCard({ product, currency, onOpen }: { product: Product; currency: string; onOpen: () => void }) {
  const price = (product.priceMinor / 100).toFixed(2);
  const sym = currencySymbol(product.currency);
  const variants = product.variants ?? [];
  return (
    <button onClick={onOpen} className="text-left rounded-xl2 bg-white border border-ink-100 overflow-hidden flex flex-col hover:border-brand-500/60 active:scale-[0.99] transition">
      <div className="aspect-square bg-ink-50 grid place-items-center text-ink-200 text-xs">
        {product.images[0] ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={product.images[0]} alt={product.name} className="w-full h-full object-cover" />
        ) : (
          <span>no image</span>
        )}
      </div>
      <div className="p-2 flex-1 flex flex-col gap-1">
        <div className="font-medium text-sm text-ink-900 line-clamp-2">{product.name}</div>
        <div className="text-xs text-ink-400 line-clamp-2">{product.description}</div>
        <div className="mt-auto flex items-center justify-between pt-1">
          <div className="font-semibold text-sm">
            {sym}{price}
            <span className="text-[10px] text-ink-300 ml-1">{product.currency === currency ? '' : product.currency}</span>
          </div>
          {variants.length > 0 && <span className="text-[10px] text-ink-400">{variants.length} options</span>}
        </div>
      </div>
    </button>
  );
}

function ProductDetail({
  product,
  ownerUserId,
  onBack,
  onAdded,
}: {
  product: Product;
  ownerUserId: string;
  onBack: () => void;
  onAdded: () => void | Promise<void>;
}) {
  // Preview mode — "Add to basket" button short-circuits BEFORE any
  // POST /api/basket call. The surrounding UI (variants, qty, pricing,
  // specifications) is 100% production code; only the add action is
  // suppressed in the landing preview.
  const { preview } = usePreviewMode();
  const variants = product.variants ?? [];
  const [variantId, setVariantId] = useState<string | null>(variants.length > 0 ? (variants[0]?.id ?? null) : null);
  const [qty, setQty] = useState(1);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedVariant: ProductVariant | null = useMemo(() => {
    if (!variantId) return null;
    return variants.find((v) => v.id === variantId) ?? null;
  }, [variants, variantId]);

  // Mirror server-side resolveUnitPrice() for the price display — the server
  // still re-resolves on add/quote submit, so this is just UI.
  const unitMinor = selectedVariant?.priceMinor ?? product.priceMinor;
  const image = selectedVariant?.image ?? product.images[0] ?? null;
  const sku = selectedVariant?.sku ?? product.sku ?? null;

  async function add() {
    if (preview) {
      // Preview visitors see a non-destructive inline message instead
      // of the real "added to basket" roundtrip. No POST fires.
      setError('This is a preview — add to basket works on the live destination at /alex.');
      return;
    }
    setAdding(true);
    setError(null);
    try {
      const r = await fetch(`/api/basket/${ownerUserId}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ productId: product.id, variantId, qty }),
      });
      if (!r.ok) {
        const err = (await r.json().catch(() => null)) as { error?: string } | null;
        setError(err?.error ?? `HTTP ${r.status}`);
        return;
      }
      await onAdded();
    } finally {
      setAdding(false);
    }
  }

  return (
    <div className="flex flex-col">
      <div className="px-3 pt-3">
        <button onClick={onBack} className="text-xs text-ink-400 hover:text-ink-700">← Back to shop</button>
      </div>
      <div className="p-3 flex flex-col gap-3">
        <div className="aspect-square bg-ink-50 rounded-xl overflow-hidden grid place-items-center text-ink-200 text-xs">
          {image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={image} alt={product.name} className="w-full h-full object-cover" />
          ) : (
            <span>no image</span>
          )}
        </div>
        <div>
          <h2 className="text-lg font-semibold text-ink-900">{product.name}</h2>
          <div className="mt-0.5 text-sm">
            <span className="font-semibold">{fmtPriceMinor(unitMinor, product.currency)}</span>
            {product.condition && <span className="ml-2 text-xs text-ink-400">· {product.condition}</span>}
            {sku && <span className="ml-2 text-[11px] text-ink-400 font-mono">· {sku}</span>}
          </div>
          <p className="mt-2 text-sm text-ink-700 whitespace-pre-wrap">{product.description}</p>
        </div>

        {product.specifications && product.specifications.length > 0 && (
          <div className="rounded-xl bg-ink-900/85 backdrop-blur-sm text-white divide-y divide-white/10 text-sm">
            {product.specifications.map((s, i) => (
              <div key={i} className="flex justify-between px-3 py-1.5">
                <span className="text-white/60">{s.label}</span>
                <span className="text-white">{s.value}</span>
              </div>
            ))}
          </div>
        )}

        {variants.length > 0 && (
          <div>
            <div className="text-xs font-semibold uppercase tracking-wide text-ink-400 mb-1">Options</div>
            <div className="flex flex-wrap gap-2">
              {variants.map((v) => {
                const selected = v.id === variantId;
                return (
                  <button
                    key={v.id}
                    onClick={() => setVariantId(v.id)}
                    className={`text-xs rounded-full px-3 py-1 border transition ${selected ? 'bg-brand-500 text-white border-brand-500' : 'bg-white text-ink-700 border-ink-200 hover:border-brand-500/50'}`}
                  >
                    {v.label}
                  </button>
                );
              })}
            </div>
            {selectedVariant && selectedVariant.attributes.length > 0 && (
              <div className="mt-2 text-xs text-ink-400">
                {selectedVariant.attributes.map((a, i) => (
                  <span key={i} className="mr-3"><span className="text-ink-400">{a.name}:</span> <span className="text-ink-700">{a.value}</span></span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex items-center gap-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-ink-400">Qty</div>
          <div className="inline-flex items-center rounded-lg bg-black/80 overflow-hidden">
            <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="px-3 py-1 bg-ink-700 text-white hover:bg-ink-600">–</button>
            <div className="min-w-[2.5rem] text-center text-sm text-white">{qty}</div>
            <button onClick={() => setQty((q) => Math.min(999, q + 1))} className="px-3 py-1 bg-ink-700 text-white hover:bg-ink-600">+</button>
          </div>
        </div>

        {error && <div className="text-xs text-off">Couldn&apos;t add to basket: {error}</div>}

        <button
          onClick={add}
          disabled={adding}
          className="rounded-xl bg-brand-500 text-white font-medium py-3 shadow-[0_6px_16px_rgba(255,114,0,0.22)] hover:bg-brand-600 active:scale-[0.98] transition disabled:opacity-40 disabled:shadow-none"
        >
          {adding ? 'Adding…' : 'Add to basket'}
        </button>
        <button onClick={onBack} className="rounded-xl bg-ink-100 text-ink-700 py-2 text-sm hover:bg-ink-200">Continue shopping</button>
      </div>
    </div>
  );
}

function BasketScreen({
  basket,
  ownerUserId,
  onBack,
  onChanged,
  onRequestQuote,
}: {
  basket: HydratedBasket | null;
  ownerUserId: string;
  onBack: () => void;
  onChanged: () => void | Promise<void>;
  onRequestQuote: () => void;
}) {
  // Preview mode — all basket mutations (qty +/-, remove line) are
  // no-ops. The basket shown is whatever `basket` prop was passed in
  // (null in preview because ShopView skips the GET), so the empty
  // state renders naturally.
  const { preview } = usePreviewMode();
  async function updateQty(itemId: string, qty: number) {
    if (preview) return;
    if (qty <= 0) {
      await fetch(`/api/basket/${ownerUserId}?itemId=${encodeURIComponent(itemId)}`, { method: 'DELETE', credentials: 'include' });
    } else {
      await fetch(`/api/basket/${ownerUserId}`, {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ itemId, qty }),
      });
    }
    await onChanged();
  }

  async function removeLine(itemId: string) {
    if (preview) return;
    await fetch(`/api/basket/${ownerUserId}?itemId=${encodeURIComponent(itemId)}`, { method: 'DELETE', credentials: 'include' });
    await onChanged();
  }

  const empty = !basket || basket.lines.length === 0;
  const hasUnavailable = basket?.lines.some((l) => !l.available) ?? false;
  const mixed = basket?.mixedCurrency ?? false;
  const canRequest = !empty && !hasUnavailable && !mixed;

  return (
    <div className="flex flex-col">
      <div className="px-3 pt-3 flex items-center justify-between">
        <button onClick={onBack} className="text-xs text-ink-400 hover:text-ink-700">← Continue shopping</button>
        <h2 className="text-sm font-semibold">Basket</h2>
      </div>
      <div className="p-3 flex flex-col gap-3">
        {empty && <div className="text-sm text-ink-400 py-8 text-center">Your basket is empty.</div>}
        {!empty && basket!.lines.map((l) => (
          <div key={l.itemId} className="relative flex gap-3 rounded-xl2 border border-ink-100 p-2 bg-white">
            <button
              onClick={() => removeLine(l.itemId)}
              aria-label={`Remove ${l.name}`}
              title="Remove"
              className="absolute top-1.5 right-1.5 w-6 h-6 grid place-items-center rounded-md bg-off text-white hover:bg-red-600 active:scale-95 transition shadow-sm"
            >
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 01-2 2H8a2 2 0 01-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
                <path d="M9 6V4a2 2 0 012-2h2a2 2 0 012 2v2" />
              </svg>
            </button>
            <div className="w-16 h-16 bg-ink-50 rounded-lg overflow-hidden grid place-items-center text-ink-200 text-[10px]">
              {l.image ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={l.image} alt={l.name} className="w-full h-full object-cover" />
              ) : (
                <span>no image</span>
              )}
            </div>
            <div className="flex-1 min-w-0 pr-7">
              <div className="text-sm font-medium truncate">{l.name}</div>
              {l.variantLabel && <div className="text-[11px] text-ink-400">{l.variantLabel}</div>}
              {!l.available && <div className="text-[11px] text-off">No longer available — remove to continue.</div>}
              <div className="flex items-center justify-between mt-1">
                <div className="inline-flex items-center rounded-md bg-black/80 overflow-hidden text-xs">
                  <button onClick={() => updateQty(l.itemId, l.qty - 1)} className="px-2 py-0.5 bg-ink-700 text-white hover:bg-ink-600">–</button>
                  <div className="min-w-[1.75rem] text-center text-white">{l.qty}</div>
                  <button onClick={() => updateQty(l.itemId, l.qty + 1)} className="px-2 py-0.5 bg-ink-700 text-white hover:bg-ink-600">+</button>
                </div>
                <div className="text-sm font-semibold">{l.available ? fmtPriceMinor(l.lineSubtotalMinor, l.currency) : '—'}</div>
              </div>
            </div>
          </div>
        ))}

        {!empty && (
          <>
            {mixed && (
              <div className="rounded-lg bg-off/10 border border-off/30 text-off text-xs p-2">
                Your basket mixes currencies. Please remove items so a single currency is used before requesting a quote.
              </div>
            )}
            {hasUnavailable && (
              <div className="rounded-lg bg-off/10 border border-off/30 text-off text-xs p-2">
                One or more lines are no longer available. Remove them to continue.
              </div>
            )}
            {!mixed && basket!.currency && (
              <div className="flex justify-between text-sm pt-1 border-t border-ink-100">
                <span className="text-ink-400">Subtotal</span>
                <span className="font-semibold">{fmtPriceMinor(basket!.subtotalMinor, basket!.currency)}</span>
              </div>
            )}
            <div className="text-[11px] text-ink-400">
              Delivery is confirmed by {`the business`} directly in chat — this is a quote request, not a payment.
            </div>
            <button
              onClick={onRequestQuote}
              disabled={!canRequest}
              className="rounded-xl bg-brand-500 text-white font-medium py-3 shadow-[0_6px_16px_rgba(255,114,0,0.22)] hover:bg-brand-600 active:scale-[0.98] transition disabled:opacity-40 disabled:shadow-none"
            >
              Request a quote
            </button>
          </>
        )}
      </div>
    </div>
  );
}

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RX = /^\+?[0-9 ()\-.]{6,}$/;

function validateDraft(d: QuoteDraft): Partial<Record<keyof QuoteDraft, string>> {
  const errs: Partial<Record<keyof QuoteDraft, string>> = {};
  if (d.fullName.trim().length < 1) errs.fullName = 'Required';
  if (!EMAIL_RX.test(d.email.trim())) errs.email = 'Enter a valid email';
  const digits = d.phone.replace(/\D/g, '');
  if (!PHONE_RX.test(d.phone.trim()) || digits.length < 6) errs.phone = 'Enter a valid phone number';
  if (d.street.trim().length < 1) errs.street = 'Required';
  if (d.city.trim().length < 1) errs.city = 'Required';
  if (d.country.trim().length < 1) errs.country = 'Required';
  if (d.customerMessage.length > 2000) errs.customerMessage = 'Max 2000 chars';
  return errs;
}

function QuoteForm({
  draft,
  setDraft,
  basket,
  onBack,
  onNext,
}: {
  draft: QuoteDraft;
  setDraft: (next: QuoteDraft) => void;
  basket: HydratedBasket | null;
  onBack: () => void;
  onNext: () => void;
}) {
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const errs = validateDraft(draft);
  const canContinue = Object.keys(errs).length === 0 && basket && basket.lines.length > 0 && !basket.mixedCurrency;

  function field<K extends keyof QuoteDraft>(name: K, label: string, type: 'text' | 'email' | 'tel' | 'textarea' = 'text', required = true) {
    const id = `qf-${String(name)}`;
    const err = touched[name] ? errs[name] : undefined;
    const common = {
      id,
      value: draft[name],
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft({ ...draft, [name]: e.target.value }),
      onBlur: () => setTouched((t) => ({ ...t, [name]: true })),
      className: `w-full px-3 py-2 rounded-lg border bg-white outline-none text-sm transition ${err ? 'border-off focus:ring-2 focus:ring-off/20' : 'border-ink-200 focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20'}`,
    };
    return (
      <label htmlFor={id} className="block">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-0.5">
          {label}{required && <span className="text-off"> *</span>}
        </div>
        {type === 'textarea' ? (
          <textarea {...common} rows={4} />
        ) : (
          <input {...common} type={type} />
        )}
        {err && <div className="mt-0.5 text-[11px] text-off">{err}</div>}
      </label>
    );
  }

  return (
    <div className="flex flex-col">
      <div className="px-3 pt-3 flex items-center justify-between">
        <button onClick={onBack} className="text-xs text-ink-400 hover:text-ink-700">← Back to basket</button>
        <h2 className="text-sm font-semibold">Your details</h2>
      </div>
      <div className="p-3 flex flex-col gap-3">
        {field('fullName', 'Full name')}
        {field('email', 'Email', 'email')}
        {field('phone', 'Phone', 'tel')}
        {field('street', 'Street address')}
        {field('city', 'City')}
        <div className="grid grid-cols-2 gap-3">
          {field('region', 'Region / state', 'text', false)}
          {field('postcode', 'Postcode', 'text', false)}
        </div>
        {field('country', 'Country')}
        {field('customerMessage', 'Message (optional)', 'textarea', false)}

        <button
          onClick={() => {
            // Touch all fields so errors appear if user clicks early.
            setTouched({ fullName: true, email: true, phone: true, street: true, city: true, country: true, customerMessage: true });
            if (canContinue) onNext();
          }}
          className="rounded-xl bg-brand-500 text-white font-medium py-3 shadow-[0_6px_16px_rgba(255,114,0,0.22)] hover:bg-brand-600 active:scale-[0.98] transition disabled:opacity-40 disabled:shadow-none"
          disabled={!basket || basket.lines.length === 0 || (basket?.mixedCurrency ?? false)}
        >
          Review request
        </button>
      </div>
    </div>
  );
}

function ReviewScreen({
  draft,
  basket,
  submitting,
  submitError,
  onBack,
  onSubmit,
}: {
  draft: QuoteDraft;
  basket: HydratedBasket | null;
  submitting: boolean;
  submitError: string | null;
  onBack: () => void;
  onSubmit: () => void;
}) {
  return (
    <div className="flex flex-col">
      <div className="px-3 pt-3 flex items-center justify-between">
        <button onClick={onBack} className="text-xs text-ink-400 hover:text-ink-700">← Edit details</button>
        <h2 className="text-sm font-semibold">Review</h2>
      </div>
      <div className="p-3 flex flex-col gap-3 text-sm">
        <div className="rounded-xl border border-ink-100 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1">Customer</div>
          <div>{draft.fullName}</div>
          <div className="text-ink-700">{draft.email} · {draft.phone}</div>
          <div className="text-ink-700">
            {draft.street}, {draft.city}
            {draft.region ? `, ${draft.region}` : ''}
            {draft.postcode ? ` ${draft.postcode}` : ''}, {draft.country}
          </div>
        </div>
        <div className="rounded-xl border border-ink-100 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1">Items</div>
          {basket?.lines.map((l) => (
            <div key={l.itemId} className="flex justify-between py-0.5">
              <span className="text-ink-700 truncate pr-2">
                {l.qty} × {l.name}
                {l.variantLabel ? ` — ${l.variantLabel}` : ''}
              </span>
              <span className="whitespace-nowrap">{l.available ? fmtPriceMinor(l.lineSubtotalMinor, l.currency) : '—'}</span>
            </div>
          ))}
          {basket && !basket.mixedCurrency && (
            <div className="flex justify-between pt-2 mt-2 border-t border-ink-100 font-semibold">
              <span>Subtotal</span>
              <span>{fmtPriceMinor(basket.subtotalMinor, basket.currency)}</span>
            </div>
          )}
        </div>
        {draft.customerMessage && (
          <div className="rounded-xl border border-ink-100 p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1">Message</div>
            <div className="whitespace-pre-wrap">{draft.customerMessage}</div>
          </div>
        )}
        <div className="text-[11px] text-ink-400">
          Submitting sends the request as a message in your chat with the business. There is no payment.
        </div>
        {submitError && <div className="text-xs text-off">Couldn&apos;t submit: {submitError}</div>}
        <button
          onClick={onSubmit}
          disabled={submitting}
          className="rounded-xl bg-brand-500 text-white font-medium py-3 shadow-[0_6px_16px_rgba(255,114,0,0.22)] hover:bg-brand-600 active:scale-[0.98] transition disabled:opacity-40 disabled:shadow-none"
        >
          {submitting ? 'Submitting…' : 'Submit quote request'}
        </button>
      </div>
    </div>
  );
}

function ConfirmationScreen({ quote, ownerName, onBackToShop }: { quote: QuoteRequest; ownerName: string; onBackToShop: () => void }) {
  return (
    <div className="p-6 flex flex-col items-center text-center gap-3">
      <div className="w-12 h-12 rounded-full bg-brand-500/15 text-brand-500 grid place-items-center">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="20 6 9 17 4 12" />
        </svg>
      </div>
      <div>
        <h2 className="text-lg font-semibold">Request sent</h2>
        <p className="text-sm text-ink-400 mt-1">
          Your quote request <span className="font-mono text-ink-700">{quote.reference}</span> was delivered to {ownerName}&apos;s chat. They&apos;ll reply there.
        </p>
      </div>
      <button onClick={onBackToShop} className="mt-2 rounded-xl border border-ink-200 px-4 py-2 text-sm">Back to shop</button>
    </div>
  );
}

/**
 * ProfileView — renders the owner's profile INSIDE the same rounded
 * container the chat conversation uses. The idea is a consistent visual
 * frame across tabs: the same bordered "destination" box is where every
 * tab's content lives. Content inside is centered.
 *
 * Also renders the optional social-links row when the owner has
 * configured any. Links open in a new tab with `noopener noreferrer`
 * (no identity leak, no window-opener back-reference).
 */
function ProfileView({ owner }: { owner: NexUser }) {
  const socials = owner.socials ?? null;
  const hasSocials = !!socials && (
    !!socials.instagram || !!socials.tiktok || !!socials.x || !!socials.facebook || !!socials.youtube
  );
  return (
    <div className="flex-1 flex flex-col p-3 gap-3">
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 min-h-[55vh] overflow-hidden">
        {/* Shared chat-container background — same layered approach as
            ChatView so the Profile tab visually matches when the user
            switches tabs. See ChatView for the rationale behind using an
            inline absolute layer instead of the Tailwind utility. */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 0,
            backgroundImage: "url('/chat-container-bg.png')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        <div style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          <Avatar name={owner.displayName} src={owner.profileImage} size={112} rounded="xl2" />
          <div>
            <div className="text-xl font-semibold">{owner.displayName}</div>
            <div className="text-sm text-ink-400 font-mono">
              {owner.nexId}{owner.slug ? ` · ${owner.slug}` : ''}
            </div>
            {(() => {
              const parts: string[] = [];
              if (owner.location?.enabled && owner.location.city) parts.push(owner.location.city);
              if (owner.location?.enabled && owner.location.region) parts.push(owner.location.region);
              if (owner.country) {
                try {
                  const n = new Intl.DisplayNames(['en'], { type: 'region' }).of(owner.country);
                  parts.push(n || owner.country);
                } catch {
                  parts.push(owner.country);
                }
              }
              if (parts.length === 0) return null;
              return (
                // flex-nowrap + shrink-0 on the pin keep the icon tight
                // against the leading edge of the address text — the
                // previous `w-5 h-5` ping-ringed container let the icon
                // visually drift away from the words.
                <div className="mt-1 flex flex-nowrap items-center justify-center gap-1.5 text-sm text-ink-700">
                  {/*
                   * Map-pin + ping ring. The icon is a shrink-0 relative
                   * wrapper so the pulsing halo cannot push the first word
                   * of the address away — the halo expands outside the
                   * box via absolute positioning while the pin stays in
                   * the inline flow tight against the leading word.
                   */}
                  <span className="relative shrink-0 inline-flex w-[14px] h-[14px]">
                    <span
                      aria-hidden="true"
                      className="absolute inset-0 rounded-full bg-red-500/60 animate-ping"
                    />
                    <svg
                      className="relative"
                      width="14"
                      height="14"
                      viewBox="0 0 24 24"
                      fill="#EF4444"
                      stroke="#EF4444"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" fill="#ffffff" stroke="#ffffff" />
                    </svg>
                  </span>
                  <span>{parts.join(', ')}</span>
                  <span aria-hidden="true" className="shrink-0">{flagEmoji(owner.country)}</span>
                </div>
              );
            })()}
          </div>
          {owner.about && (
            <p className="text-sm text-ink-600 max-w-xs whitespace-pre-wrap">{owner.about}</p>
          )}
          {hasSocials && <SocialIconRow socials={socials!} displayName={owner.displayName} />}
        </div>
      </div>
    </div>
  );
}

/**
 * Social icon row. Only renders slots that actually have a URL set.
 * Icons are inline SVGs on tinted brand pills; they are constrained
 * to a single horizontal row (no wrap) — pills are sized to fit all
 * five platforms across the narrowest chassis width.
 */
function SocialIconRow({ socials, displayName }: { socials: NonNullable<NexUser['socials']>; displayName: string }) {
  // Preview mode: external social `<a target="_blank">` would open a new
  // browser tab and escape the iPhone chassis. We render visually
  // identical <button>s instead, which simply swallow the click. Live
  // route is unchanged — real anchors with real external URLs.
  const { preview } = usePreviewMode();
  const entries: Array<{ key: string; url: string; label: string; icon: React.ReactNode }> = [];
  if (socials.instagram) entries.push({ key: 'instagram', url: socials.instagram, label: 'Instagram', icon: <InstagramGlyph /> });
  if (socials.tiktok)    entries.push({ key: 'tiktok',    url: socials.tiktok,    label: 'TikTok',    icon: <TikTokGlyph /> });
  if (socials.x)         entries.push({ key: 'x',         url: socials.x,         label: 'X',         icon: <XGlyph /> });
  if (socials.facebook)  entries.push({ key: 'facebook',  url: socials.facebook,  label: 'Facebook',  icon: <FacebookGlyph /> });
  if (socials.youtube)   entries.push({ key: 'youtube',   url: socials.youtube,   label: 'YouTube',   icon: <YouTubeGlyph /> });
  if (entries.length === 0) return null;
  const sharedClass = 'shrink-0 w-8 h-8 grid place-items-center rounded-full bg-brand-500 text-white hover:bg-brand-600 shadow-[0_3px_8px_rgba(255,114,0,0.30)] transition';
  return (
    <div className="mt-2 flex flex-nowrap gap-1.5 justify-center">
      {entries.map((e) => (
        preview ? (
          <button
            key={e.key}
            type="button"
            aria-label={`${displayName} on ${e.label}`}
            title={`${displayName} on ${e.label}`}
            className={sharedClass}
          >
            {e.icon}
          </button>
        ) : (
          <a
            key={e.key}
            href={e.url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`${displayName} on ${e.label}`}
            title={`${displayName} on ${e.label}`}
            className={sharedClass}
          >
            {e.icon}
          </a>
        )
      ))}
    </div>
  );
}

/* ---- Platform glyphs. Inline SVGs, no external dependency. ---- */
function InstagramGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4.2" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
function TikTokGlyph() {
  // TikTok wordmark is trademarked; this is the stylised note glyph only.
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M14.5 2h2.6c.2 1.7 1 3 2.4 3.9.8.5 1.7.8 2.5.9v2.7c-1.9-.1-3.5-.7-4.9-1.8v7.1a5.9 5.9 0 1 1-5.9-5.9c.4 0 .8 0 1.2.1v2.9a3 3 0 1 0 2 2.8V2z" />
    </svg>
  );
}
function XGlyph() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zM17.084 19.77h1.833L7.084 4.126H5.117z" />
    </svg>
  );
}
function FacebookGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M13.5 22v-8h2.7l.4-3.1h-3.1V8.9c0-.9.3-1.5 1.6-1.5h1.7V4.7c-.3 0-1.3-.1-2.5-.1-2.5 0-4.2 1.5-4.2 4.3V11H7.5v3.1h2.6V22h3.4z" />
    </svg>
  );
}
function YouTubeGlyph() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.1 5 12 5 12 5s-6.1 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.9 19 12 19 12 19s6.1 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15.2V8.8l5.5 3.2z" />
    </svg>
  );
}

/**
 * AboutView — rendered inside the same rounded "destination" container
 * that ChatView and ProfileView use, so the tab body has a consistent
 * frame as the user switches between them.
 */
function AboutView({ owner }: { owner: NexUser }) {
  return (
    <div className="flex-1 flex flex-col p-3 gap-3">
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 min-h-[55vh] overflow-hidden">
        {/* Shared chat-container background (see ChatView). */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 0,
            backgroundImage: "url('/chat-container-bg.png')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        <div style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          <h2 className="text-lg font-semibold">About {owner.displayName}</h2>
          <p className="text-sm text-ink-600 max-w-xs whitespace-pre-wrap">
            {owner.about ?? 'No description yet.'}
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * LocationView — also rendered inside the shared rounded container. Both
 * the "not shared" and "shared" branches use the same frame so the tab
 * body never visually jumps.
 */
function LocationView({ owner }: { owner: NexUser }) {
  const enabled = !!owner.location?.enabled;
  const city = owner.location?.city ?? '';
  const region = owner.location?.region ?? '';
  return (
    <div className="flex-1 flex flex-col p-3 gap-3">
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 min-h-[55vh] overflow-hidden">
        {/* Shared chat-container background (see ChatView). */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 0,
            backgroundImage: "url('/chat-container-bg.png')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        <div style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          {!enabled ? (
            <div className="text-sm text-ink-400">{owner.displayName} has not shared a location.</div>
          ) : (
            <>
              <h2 className="text-lg font-semibold">Location</h2>
              <div className="text-sm text-ink-600">
                {city}{city && region ? ', ' : ''}{region}
              </div>
              <div className="text-xs text-ink-400 max-w-xs">
                Shared voluntarily by the account owner. No live or private address.
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/**
 * TranslatorView — the Auto-translate explainer / activator rendered
 * INSIDE the shared rounded container, next to Chat / Profile / About /
 * Location. Previously the same content lived in a floating modal; by
 * hosting the body inline we keep the destination's visual frame
 * consistent across every tab-like action.
 */
function TranslatorView({ onClose, returnTo }: { onClose: () => void; returnTo: string }) {
  return (
    <div className="flex-1 flex flex-col p-3 gap-3">
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 min-h-[55vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-3">
          <TranslatorPanel onClose={onClose} returnTo={returnTo} />
        </div>
      </div>
    </div>
  );
}

/**
 * Round-flag currency / language picker. The selected flag is the user's
 * active display locale — currency follows the flag, not a separate
 * dropdown. Four currencies today (GBP/USD/EUR/IDR) with their ISO-2
 * country proxies:
 *   GBP → GB · USD → US · EUR → EU · IDR → ID
 *
 * Followup (owner-sealed · not yet wired): rates fetched from an open
 * FX source (openexchangerates-style "World Currency Bank" feed) on a
 * cron and surfaced as an HQ admin alert when the last refresh is stale.
 * Tracked under the HQ Admin Control Centre audit — not implemented here.
 */
function CurrencyFlagButton({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    function onDoc(ev: MouseEvent) {
      if (!wrapRef.current) return;
      if (!wrapRef.current.contains(ev.target as Node)) setOpen(false);
    }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const options = [
    { code: 'GBP', iso2: 'GB', label: 'British Pound' },
    { code: 'USD', iso2: 'US', label: 'US Dollar' },
    { code: 'EUR', iso2: 'EU', label: 'Euro' },
    { code: 'IDR', iso2: 'ID', label: 'Indonesian Rupiah' },
  ] as const;
  const active = options.find((o) => o.code === value) ?? options[0];

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label={`Currency: ${active.code} (${active.label}). Open picker.`}
        aria-expanded={open}
        aria-haspopup="listbox"
        className="w-[30px] h-[30px] grid place-items-center rounded-full bg-white border border-ink-200 shadow-sm hover:border-brand-500/60 hover:shadow transition text-[15px] leading-none"
      >
        <span aria-hidden="true">{flagEmoji(active.iso2)}</span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Choose currency"
          className="absolute right-0 top-11 z-20 w-44 rounded-xl bg-white border border-ink-100 shadow-lg p-1"
        >
          {options.map((o) => {
            const selected = o.code === value;
            return (
              <li key={o.code}>
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => { onChange(o.code); setOpen(false); }}
                  className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg text-left text-sm transition ${selected ? 'bg-brand-500/10 text-ink-900' : 'hover:bg-ink-50 text-ink-700'}`}
                >
                  <span aria-hidden="true" className="text-lg leading-none">{flagEmoji(o.iso2)}</span>
                  <span className="font-semibold">{o.code}</span>
                  <span className="text-xs text-ink-400 truncate">{o.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// PreviewMenuPage — a chassis-contained mock page that opens when the
// burger-menu's /me, /inbox or /claim link is tapped inside the landing
// hero mock. Covers the iPhone chassis interior (absolute inset-0),
// shows a honest "preview" placard explaining what the live page would
// do, and offers a Back button to close. Purely visual — no real
// account / inbox / claim actions run here.
// ---------------------------------------------------------------------------
function PreviewMenuPage({
  which,
  onClose,
}: {
  which: 'account' | 'inbox' | 'claim';
  onClose: () => void;
}) {
  const copy = {
    account: {
      title: 'Account settings',
      sub: 'Your preferences, identity and privacy controls',
      body: 'Your NEX ID, profile photo, display name, country, currency, online-visibility toggle and notification preferences live here on the real app.',
      cta: 'This is a preview — open the live app to edit your account.',
    },
    inbox: {
      title: 'Your inbox',
      sub: 'Every conversation you hold across NEX',
      body: 'All conversations with people you\u2019ve messaged — across every NEX destination — gather here. Threaded, searchable, with the same bubbles you see in chat.',
      cta: 'This is a preview — open the live app to see your inbox.',
    },
    claim: {
      title: 'Claim your NEX ID',
      sub: 'Keep your messages, contacts and NEX ID forever',
      body: 'Set a passkey, add an email or phone recovery, and upgrade from NEX Guest to a permanent identity. All your current conversations, contacts and basket come with you.',
      cta: 'This is a preview — open the live app to claim your ID.',
    },
  }[which];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
      className="absolute inset-0 z-40 flex flex-col bg-white"
    >
      <div className="flex items-center gap-2 px-3 py-2 border-b border-ink-100">
        <button
          onClick={onClose}
          aria-label="Back"
          className="p-2 rounded-md text-ink-700 hover:bg-ink-50"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1 text-center text-sm font-semibold text-ink-900 truncate">
          {copy.title}
        </div>
        <span className="w-9" aria-hidden="true" />
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-5 flex flex-col items-center gap-4 text-center">
        <div className="w-14 h-14 rounded-full bg-brand-500/10 text-brand-600 grid place-items-center">
          {which === 'account' && (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
            </svg>
          )}
          {which === 'inbox' && (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M22 12h-6l-2 3h-4l-2-3H2" /><path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
            </svg>
          )}
          {which === 'claim' && (
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <rect x="3" y="11" width="18" height="11" rx="2" ry="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" />
            </svg>
          )}
        </div>
        <div>
          <h2 className="text-base font-semibold text-ink-900">{copy.title}</h2>
          <p className="mt-1 text-xs text-ink-500">{copy.sub}</p>
        </div>
        <p className="text-sm text-ink-700 leading-relaxed max-w-[240px]">
          {copy.body}
        </p>
        <div className="mt-2 px-3 py-1.5 rounded-full bg-ink-50 border border-ink-100 text-[11px] text-ink-500">
          {copy.cta}
        </div>
      </div>
    </div>
  );
}

function BurgerMenu({
  owner,
  visitor,
  onClose,
  onAddToHomeScreen,
  onOpenTranslator,
  onOpenPreviewPage,
  onPreviewAlert,
}: {
  owner: NexUser;
  visitor: NexUser;
  onClose: () => void;
  onAddToHomeScreen: () => void;
  onOpenTranslator: () => void;
  /**
   * Preview-mode interceptor for links that would otherwise navigate the
   * visitor OFF the landing page (`/me`, `/inbox`, `/claim`). On the live
   * route this is undefined — the plain `<a href>` still fires and real
   * navigation happens. In preview we open a chassis-contained mock
   * page view instead.
   */
  onOpenPreviewPage?: (which: 'account' | 'inbox' | 'claim') => void;
  /**
   * Preview-mode replacement for browser alert(). On the live route this
   * is undefined — alert() still fires and the OS dialog appears. In
   * preview we render a chassis-contained info card instead so the
   * dialog can never paint outside the iPhone frame.
   */
  onPreviewAlert?: (title: string, body: string) => void;
}) {
  const { preview } = usePreviewMode();
  const [translatorActive] = useTranslatorActive();
  // Computed at click-time so this never participates in SSR/hydration.
  function getShareUrl() {
    return `${window.location.origin}/${owner.slug}`;
  }
  async function copyShare() {
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      if (preview) onPreviewAlert?.('Link copied', url);
      else alert('Link copied');
    } catch {
      if (preview) onPreviewAlert?.('Share link', url);
      else alert(url);
    }
    onClose();
  }
  return (
    <div className="absolute right-2 top-14 z-20 w-60 rounded-xl bg-white shadow-soft border border-ink-100 py-1 text-sm">
      <a
        className="block px-3 py-2 hover:bg-ink-50"
        href="/me"
        onClick={preview ? (e) => { e.preventDefault(); onOpenPreviewPage?.('account'); } : undefined}
      >Account settings</a>
      <button
        className="w-full text-left px-3 py-2 hover:bg-ink-50 flex items-center justify-between gap-3"
        onClick={onOpenTranslator}
      >
        <span>Auto translate</span>
        {translatorActive && (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-600 bg-brand-500/10 border border-brand-500/20 rounded-full px-1.5 py-0.5">
            On
          </span>
        )}
      </button>
      <button className="w-full text-left block px-3 py-2 hover:bg-ink-50" onClick={copyShare}>Share this NEX link</button>
      <button className="w-full text-left block px-3 py-2 hover:bg-ink-50" onClick={onAddToHomeScreen}>Add to home screen</button>
      <a
        className="block px-3 py-2 hover:bg-ink-50"
        href="/inbox"
        onClick={preview ? (e) => { e.preventDefault(); onOpenPreviewPage?.('inbox'); } : undefined}
      >Your inbox</a>
      {visitor.state === 'guest' && (
        <a
          className="block px-3 py-2 hover:bg-ink-50 text-brand-500 font-medium"
          href="/claim"
          onClick={preview ? (e) => { e.preventDefault(); onOpenPreviewPage?.('claim'); } : undefined}
        >Claim my NEX ID</a>
      )}
      <div className="border-t border-ink-100 my-1" />
      {/*
       * Footer — three honest labels:
       *   1. Which NEX destination is being viewed (owner.nexId).
       *   2. The current user's own NEX ID (visitor.nexId), so the
       *      signed-in identity is always visible from any screen.
       *   3. A sign-out control with a door glyph. The actual sign-out
       *      mechanism and the companion sign-back-in flow are being
       *      designed separately — see the design report. The button
       *      is intentionally wired to a lightweight placeholder
       *      handler in this pass rather than silently clearing
       *      cookies / IndexedDB.
       */}
      <div className="px-3 pt-2 pb-1 text-[11px] text-ink-400">
        Viewing: <span className="font-mono text-ink-600">{owner.nexId}</span>
      </div>
      <div className="px-3 pb-2 text-[11px] text-ink-400">
        Your NEX ID: <span className="font-mono text-ink-600">{visitor.nexId}</span>
      </div>
      <div className="border-t border-ink-100 my-1" />
      <button
        type="button"
        onClick={() => {
          const title = 'Sign out is being finalised';
          const body =
            'The sign-back-in flow needs to work without exposing another ' +
            'user\u2019s details on a shared device. Until that design is ' +
            'approved, use "Account settings" to manage your identity.';
          if (preview) onPreviewAlert?.(title, body);
          else alert(`${title}.\n\n${body}`);
        }}
        className="w-full text-left flex items-center gap-2 px-3 py-2 hover:bg-ink-50 text-ink-700"
      >
        <svg
          width="16" height="16" viewBox="0 0 24 24"
          fill="none" stroke="currentColor" strokeWidth="2"
          strokeLinecap="round" strokeLinejoin="round"
          aria-hidden="true"
          className="flex-none"
        >
          {/* Door with an arrow stepping out — standard sign-out glyph. */}
          <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
          <polyline points="16 17 21 12 16 7" />
          <line x1="21" y1="12" x2="9" y2="12" />
        </svg>
        <span>Sign out</span>
      </button>
    </div>
  );
}
