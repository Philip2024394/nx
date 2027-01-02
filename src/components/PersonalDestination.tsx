'use client';
import { useEffect, useId, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { NexUser, Product, ProductVariant, QuoteRequest, SavedQuoteDetails, ShopProfile } from '@/lib/types';
import Avatar from './Avatar';
import { flagEmoji } from '@/lib/flags';
import CallCentre, { CallCentreTriggerButton } from './CallCentre';
import { useTranslatorActive, TranslatorPanel } from './TranslatorDropdown';
import AddToHomeScreenModal, { type InviteContact } from './AddToHomeScreenModal';
import ContactsDrawer from './ContactsDrawer';
import ContactsUnreadDot from './ContactsUnreadDot';
import NearbyOffersDropdown from './promo/NearbyOffersDropdown';
import { createDeviceStore, type DeliveryState, type DeviceMessageRecord } from '@/lib/device/idb';
import { createDeviceMessages, unionDeviceAndServer, type ServerMessageEcho } from '@/lib/device/messages';
import { isAbsorbableLegacyServerMessage } from '@/lib/device/retention';
import { PreviewModeProvider, usePreviewMode, type ScriptedMessage } from '@/lib/preview-mode';
import type { ContactRow } from './ContactsDrawer';
import AccountClient from './AccountClient';
import InboxClient from './InboxClient';
import ClaimForm from './ClaimForm';
import PackagesBody from './PackagesBody';
import { loadMenuAccount, loadMenuInbox, loadMenuPackages } from '@/lib/menu/actions';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';
import TermsContent from './legal/TermsContent';
import PrivacyContent from './legal/PrivacyContent';
import VaultOverlay from './vault/VaultOverlay';
import { useLongPress } from '@/lib/vault/use-long-press';
import { dispatchVaultSaveRequest } from '@/lib/vault/long-press';
import ShareButton from './share/ShareButton';
import { canonicalShopUrl, canonicalProductUrl } from '@/lib/share/urls';
// NEX Status integration adapter — mounts the real Status strip +
// creator + viewer + owner viewers list INSIDE the existing Status
// overlay (reached by tapping the header status badge), directly under
// that overlay's header row. Owner directive 2026-12-20: the strip is
// part of the Status experience, not the shared destination header.
// See `src/components/status/StatusHome.tsx` for chassis-containment
// notes.
import StatusHome from './status/StatusHome';
import type { StatusFeedGroup } from '@/lib/status/client';
// Two-level directory (owner directive 2026-12-22, Nav Stage 2). The
// hamburger opens the compact category grid; tapping a tile swaps the
// body for that category's sub-section list. All taps route through
// the existing MenuPage handlers (overlay / route / action) so no new
// navigation system is introduced — this just replaces the single-
// level BurgerMenu with the owner-sealed two-level directory.
import NexDirectory from './navigation/NexDirectory';
import CategoryContainer from './navigation/CategoryContainer';
import LinkPagePackagesBody from './link-page/LinkPagePackagesBody';
import {
  type DirectoryCategoryId,
  type DirectoryCapability,
  getDirectoryCategory,
} from '@/lib/navigation/directory';

type MenuPageWhich = 'menu' | 'account' | 'inbox' | 'claim' | 'packages' | 'link-page-packages' | 'terms' | 'privacy' | 'vault';
/**
 * Narrower union used by the sub-page bodies of `MenuPage`. The root
 * `'menu'` case is handled directly in the `MenuPage` shell and never
 * reaches the preview-/live- body renderers, so excluding it here lets
 * their internal switch tables stay exhaustive without a dead branch.
 *
 * Owner directive 2026-12-19 refinement: `'terms'` and `'privacy'` are
 * also excluded — their content is static legal text sourced from
 * `src/components/legal/TermsContent.tsx` and `.../PrivacyContent.tsx`,
 * and the MenuPage shell renders them directly without routing through
 * the visitor-aware preview/live bodies. Same text on both surfaces,
 * single source of truth with the standalone `/terms` and `/privacy`
 * pages.
 */
type MenuSubPageWhich = Exclude<MenuPageWhich, 'menu' | 'terms' | 'privacy' | 'vault' | 'link-page-packages'>;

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
  // Optional inline background colour. When present, the container
  // paints this as an inline style instead of applying `bgClass`.
  // Used when the viewer is playing a feed group's status (which
  // carries a hex colour in `media.backgroundColor`) rather than a
  // Tailwind gradient class from the Alex mock.
  backgroundColor?: string;
  postedAgo: string;
  expiresIn: string;
};

/**
 * Convert a `StatusFeedGroup.statuses` entry to the local `StatusFrame`
 * shape so the single-container viewer below can play any contact's
 * statuses in the SAME visual chrome as Alex's mock. Owner directive
 * 2026-12-20: tapping another contact in the strip must NOT open a
 * different UI; it swaps the frames inside the existing container.
 */
function groupStatusToFrame(s: {
  id: string;
  caption: string | null;
  media: { backgroundColor?: string | null };
  createdAt: string;
  expiresAt: string;
}): StatusFrame {
  const ms = Date.now() - Date.parse(s.createdAt);
  const mins = Math.max(0, Math.floor(ms / 60_000));
  const posted =
    mins < 1 ? 'just now' :
    mins < 60 ? `${mins}m ago` :
    mins < 60 * 24 ? `${Math.floor(mins / 60)}h ago` :
    `${Math.floor(mins / (60 * 24))}d ago`;
  const untilMs = Date.parse(s.expiresAt) - Date.now();
  const untilMins = Math.max(0, Math.floor(untilMs / 60_000));
  const expires =
    untilMins <= 0 ? 'expired' :
    untilMins < 60 ? `expires in ${untilMins}m` :
    untilMins < 60 * 24 ? `expires in ${Math.floor(untilMins / 60)}h` :
    `expires in ${Math.floor(untilMins / (60 * 24))}d`;
  return {
    id: s.id,
    text: s.caption ?? '',
    bgClass: '',
    backgroundColor: s.media.backgroundColor ?? '#0a0a1a',
    postedAgo: posted,
    expiresIn: expires,
  };
}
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
  /**
   * Set by the standalone `/[slug]` route after wrapping this component
   * in `<PhoneFrame>` (owner directive 2026-12-19, Option B). When true,
   * the root wrapper drops its own `max-w-md mx-auto md:my-6
   * md:rounded-2xl md:shadow-2xl` chrome so the iPhone chassis provided
   * by PhoneFrame becomes the outer boundary on desktop; mobile still
   * fills the viewport naturally because PhoneFrame drops its bezel at
   * <sm. The burger menu overlay (`absolute inset-0 z-40`) and every
   * destination overlay anchor to this root exactly as before, so they
   * remain clipped by the chassis rim.
   */
  chassisWrapped?: boolean;
  /**
   * Set by `/[slug]` route when the visitor arrived via `?sample=1`
   * (i.e. from the NEX guest-welcome surface). Owner directive
   * 2026-12-21 §3: when the sample destination's Chat tab has no
   * messages yet, render a NEX-greeter card inside the chat scroll
   * area — "Welcome to NEX 👋 What would you like to do?" with four
   * quick-reply tiles. Disappears once the visitor sends their first
   * message (the greeter is for the *introduction*, not a persistent
   * surface). Never shown on a direct share link to `/alex`.
   */
  isSample?: boolean;
  /**
   * When true, the shop surface renders the "This shop is currently
   * unavailable" notice instead of the listings grid, and listings are
   * also expected to be an empty array (the `/[slug]` route enforces
   * this by filtering products at the server before this component
   * renders). Identity, chat, profile, about and location surfaces are
   * unaffected — Shop OFF is scoped to listings and new enquiries.
   * Default: false. Owner-sealed 2026-12-22.
   */
  shopDisabled?: boolean;
  /**
   * Pre-resolved Packages menu-page snapshot (owner directive
   * 2026-12-22). When the host is a server component (e.g. the
   * landing's `PhoneMock`) and the chassis is running in preview
   * mode, the host resolves this snapshot via `loadMenuPackages()` and
   * passes it in. The preview MenuPage then renders the real
   * `PackagesBody` with this data — no runtime network call, honouring
   * the preview-mode doctrine. Omitted on the live `/[slug]` route;
   * the server-action path runs unchanged there.
   */
  packagesSnapshot?: Awaited<ReturnType<typeof loadMenuPackages>>;
  /**
   * Pre-resolved Inbox menu-page snapshot (same rationale as
   * `packagesSnapshot`). Scope: the host resolves it via
   * `loadMenuInbox()` server-side against the visitor's own cookie,
   * so the data is the visitor's OWN conversations — never another
   * user's. Omitted on the live `/[slug]` route.
   */
  inboxSnapshot?: Awaited<ReturnType<typeof loadMenuInbox>>;
}

/**
 * Personal destination — the shared header + 4 navigation icons + tab body.
 * The chat tab is the default. SHOP / PROFILE / ABOUT / LOCATION switch the
 * body only; the header and the owner's identity stay fixed.
 */
export default function PersonalDestination({
  owner: ownerProp,
  visitor,
  products,
  preview = false,
  initialTab = 'chat',
  scriptedMessages,
  demoContacts,
  contactsOpenInitially = false,
  chassisWrapped = false,
  isSample = false,
  shopDisabled = false,
  packagesSnapshot,
  inboxSnapshot,
}: Props) {
  // Mirror the server-fetched owner into local state so inline edits
  // (profile/about/location pencil) can refresh the visible destination
  // immediately after a successful PATCH without a route round-trip.
  // On the live route the server-fetched prop is the initial seed only;
  // the authoritative post-save value comes back from /api/profile and
  // we trust that echo.
  const [owner, setOwner] = useState<NexUser>(ownerProp);
  // Owner-only inline-edit controls must never render in preview mode —
  // the landing-page mock is a visitor's eye-view regardless of whose
  // destination it is rendering.
  const isOwner = visitor.id === owner.id && !preview;
  const [tab, setTab] = useState<Tab>(initialTab);
  // CU2 (launch-readiness, 2026-12-20): keyboard navigation for the
  // 4-tab destination nav row. Roving-tabindex + arrow-key focus
  // movement; manual activation (Enter/Space still required to switch
  // tabs — matches APG's "tabs with manual activation" pattern so that
  // moving focus does not trigger expensive tab-switch side effects
  // like `setShopResetKey`).
  const tabBaseId = useId();
  const [currency, setCurrency] = useState<string>(owner.currencyPref);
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
  const [, , translatorHook] = useTranslatorActive();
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
   * In-container menu-page overlay (owner-authorised 2026-12-19
   * extension). The burger menu now opens Account / Inbox / Claim /
   * Packages as chassis-contained overlays on BOTH the landing preview
   * and the live route, replacing the previous route-navigation. The
   * overlay component (`MenuPage`) lazy-loads real visitor data on open
   * via the `/lib/menu/actions.ts` server actions; on the landing-page
   * preview chassis, the MenuPage shows a chassis-contained placeholder
   * instead so a marketing visitor's real identity is not pulled into
   * the mock.
   */
  const [menuPage, setMenuPage] = useState<MenuPageWhich | null>(null);
  // Header notifications badge — incremented when there are unread
  // notifications. Placeholder for now (notifications-source wiring
  // to follow); pill in the header only renders when count > 0.
  const [notificationCount] = useState<number>(0);
  /*
   * Session epoch — in-memory token used to invalidate stale
   * `popstate` events. See the Phase 2 history management useEffect
   * below for the full state-machine contract. A fresh uuid is minted
   * on every mount so entries pushed by a prior mount (eg. before a
   * refresh) are no-op'd when their `popstate` fires.
   */
  const historyEpochRef = useRef<string>('');
  if (!historyEpochRef.current) {
    historyEpochRef.current =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID()
        : String(Math.random());
  }
  /*
   * Container-contained replacement for browser alert()/confirm().
   * Native OS alert() paints at browser-chrome level and escapes the
   * app container, breaking the owner directive that menu actions
   * must stay inside the existing container. On BOTH preview and
   * live routes we now render a chassis-contained info card anchored
   * to the PersonalDestination root (`relative overflow-hidden`) so
   * `absolute inset-0` is clipped to the iPhone frame on desktop and
   * to the container bounds on mobile.
   *
   * Scope: menu-only confirmations (Share link copied, Sign out
   * finalisation notice). Does NOT replace alerts that are genuinely
   * app-wide (e.g. file-size validation in the Status editor).
   *
   * `title` is the bold heading; `body` the explanatory copy
   * (`\n` is preserved via whitespace-pre-wrap).
   */
  const [previewAlert, setPreviewAlert] = useState<{ title: string; body: string } | null>(null);

  // Mirror InboxClient: when the universal checkout bounces back with
  // ?checkout=translator_monthly, re-query the server for the
  // authoritative entitlement — never flip the flag from the URL.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('checkout') === 'translator_monthly') {
      sp.delete('checkout');
      const clean = window.location.pathname + (sp.toString() ? `?${sp}` : '');
      window.history.replaceState({}, '', clean);
      void translatorHook.refresh().then(() => {
        if (translatorHook.state === 'active') {
          setTranslatorToast(true);
          setTimeout(() => setTranslatorToast(false), 3200);
        }
      });
    }
  }, [translatorHook]);

  // -------------------------------------------------------------------
  // Phase 2 history state machine (owner-authorised 2026-12-19)
  //
  // Contract:
  //   - Baseline (E1): the route itself is the baseline history entry.
  //     Mount does NOT pushState.
  //   - Forward (E2): opening a menu-page pushes one epoch-tagged entry.
  //     Pressing browser Back pops it and closes the overlay.
  //   - Refresh (E3/E4): the component remounts with a new epoch.
  //     `popstate` events from a previous mount (different epoch) are
  //     ignored, so Back through stale entries is a safe no-op.
  //   - Cross-nav (E5): the listener detaches on unmount; events after
  //     unmount cannot touch our state.
  //
  // `menuPage === null` means closed. When we handle a popstate that
  // was pushed by this epoch, we reset to null without pushing a
  // compensating entry (otherwise we'd fight the browser).
  // -------------------------------------------------------------------
  const suppressPushRef = useRef(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onPop = (ev: PopStateEvent) => {
      const s = ev.state as {
        nex?: string;
        step?: string;
        which?: MenuPageWhich;
        epoch?: string;
      } | null;
      // Only consume entries this mount authored. Everything else
      // (cross-route Next.js nav, stale pre-refresh entries) is left
      // for the browser's default behaviour.
      if (!s || s.nex !== 'pd' || s.epoch !== historyEpochRef.current) {
        return;
      }
      // The browser popped to one of our entries. Mirror the overlay
      // state to the popped entry so Back AND Forward both restore the
      // correct dialog without us pushing a compensating entry (the
      // stack is already correct for either direction).
      suppressPushRef.current = true;
      if (s.step === 'menuPage' && typeof s.which === 'string') {
        setMenuPage(s.which);
      } else {
        setMenuPage(null);
      }
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // When the menu-page changes via a direct user action (not popstate),
  // push a new history entry so browser Back can close it. The
  // `suppressPushRef` flag covers the popstate-driven close path where
  // the browser already managed the stack for us.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (suppressPushRef.current) {
      suppressPushRef.current = false;
      return;
    }
    if (menuPage) {
      window.history.pushState(
        { nex: 'pd', step: 'menuPage', which: menuPage, epoch: historyEpochRef.current },
        ''
      );
    }
  }, [menuPage]);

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
          : chassisWrapped
          // Standalone route wrapped in <PhoneFrame> (owner directive
          // 2026-12-19, Option B). The outer PhoneFrame provides the
          // iPhone bezel + dynamic island + side buttons on sm+ and
          // drops them on mobile. Here we just fill whatever rim that
          // frame establishes:
          //   • Mobile (<sm): PhoneFrame is `w-full` with no height
          //     constraint, so we use `min-h-screen` to fill the
          //     viewport naturally.
          //   • Desktop (sm+): PhoneFrame's inner box has
          //     `sm:min-h-[760px]`, so we match that minimum and let
          //     content grow the chassis together with us.
          // `max-w-md mx-auto md:my-6 md:rounded-2xl md:shadow-2xl`
          // from the non-wrapped path are dropped — those would paint
          // a second rounded card inside the chassis and fight the
          // 380px bezel. The menu overlay stays `absolute inset-0 z-40`
          // anchored here, so it fills exactly this rim and no more.
          ? 'relative overflow-hidden flex flex-col w-full min-h-screen sm:min-h-[760px]'
          // Live destination (no chassis wrap). `relative overflow-
          // hidden` is required so chassis-contained overlays
          // (MenuPage's `absolute inset-0 z-40`, ContactsDrawer etc.)
          // are clipped to the iPhone frame on desktop instead of
          // escaping to the full viewport. Without this positioning
          // context, desktop users would see the menu paint over the
          // entire 1440×900 screen rather than inside the ~448×852
          // chassis. (Fix 2026-12-19, discovered during browser
          // verification of the container-extension workstream.)
          : 'relative overflow-hidden min-h-screen max-w-md mx-auto flex flex-col md:min-h-[calc(100vh-3rem)] md:my-6 md:rounded-2xl md:shadow-2xl'
      }
    >
      {/* Chassis-wide wallpaper when the NEX Directory is open. Painted
          at chassis level (not inside the overlay) so it sits BEHIND the
          sticky header too — no visible seam between header and body.
          zIndex: 5 sits ABOVE the chat-view's own chat-container-bg
          layer (zIndex: 0) so the chat image behind the transparent
          overlay cannot bleed through, and BELOW the sticky header
          (z-10) and the overlay content (z-40) so header controls and
          directory tiles still render over the wallpaper. */}
      {menuPage === 'menu' && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 5,
            backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
      )}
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
            //
            // Structure: the frame-count badge sits OUTSIDE the button
            // (as a positioned sibling inside the relative wrapper) so
            // the button itself has zero visible text content. The
            // Avatar inside is `decorative`, so its alt/preset label
            // doesn't contribute either. Net result: the button's only
            // accessible name is its aria-label — no chance for axe's
            // `label-content-name-mismatch` rule to see conflicting
            // visible text (previously the "3" count was enough to
            // trip it).
            <span className="relative inline-block">
              <button
                type="button"
                onClick={() => setStatusViewerOpen(true)}
                aria-label={`View ${owner.displayName}'s status`}
                className="relative rounded-full p-[2px] bg-gradient-to-tr from-brand-500 via-brand-600 to-pink-500 hover:brightness-110 active:scale-[0.97] transition"
              >
                <span className="block rounded-full p-[2px] bg-white" aria-hidden="true">
                  <Avatar name={owner.displayName} src={owner.profileImage} size={40} decorative />
                </span>
              </button>
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-0.5 -right-0.5 min-w-[18px] h-[18px] grid place-items-center px-1 rounded-full bg-brand-500 text-white text-[10px] font-semibold ring-2 ring-white"
              >
                {statusFrames.length}
              </span>
            </span>
          ) : (
            // Online rim — replaces the previous container rim (owner
            // directive 2026-12-19). When the owner is reachable right
            // now we draw a green ring with a gentle heartbeat pulse
            // around the Avatar. Suppressed when `owner.hideOnline` is
            // true so the setting still fully hides presence.
            <span
              className={
                'relative inline-block rounded-full ' +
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
          {/* Notifications bell — round black button with a dark-red
              count pill that appears only when there are unread
              notifications. Replaces the previous cart/share icon per
              owner directive. Count pill uses the same ring-2 cutout
              as the status badge so it reads as a header pill. */}
          <button
            type="button"
            aria-label={notificationCount > 0 ? `Notifications (${notificationCount} unread)` : 'Notifications'}
            className="relative w-11 h-11 grid place-items-center rounded-full bg-black text-white hover:bg-ink-800"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 16v-5a6 6 0 1 0-12 0v5l-2 3h16z" />
              <path d="M10 20a2 2 0 0 0 4 0" />
            </svg>
            {notificationCount > 0 && (
              <span
                aria-hidden="true"
                className="pointer-events-none absolute -top-1 -right-1 min-w-[18px] h-[18px] grid place-items-center px-1 rounded-full bg-red-800 text-white text-[10px] font-semibold ring-2 ring-white"
              >
                {notificationCount > 99 ? '99+' : notificationCount}
              </span>
            )}
          </button>
          {/* Global NEX Directory hamburger — owner directive 2026-12-29
              aligns this with the PageShell hamburger: same round
              shape, bg-black/55 fill, orange rim + glow, three-stroke
              bars. It no longer toggles the in-chassis overlay; it
              navigates to the dedicated /nex-directory surface so the
              entry point is consistent on every page in the app. */}
          <Link
            href="/nex-directory"
            aria-label="Open NEX Directory"
            data-testid="chat-header-menu"
            className="shrink-0 w-11 h-11 grid place-items-center rounded-full bg-black/55 ring-1 ring-brand-500/50 text-white hover:bg-black/75 hover:ring-brand-500 shadow-[0_3px_10px_rgba(255,114,0,0.25)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/80"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16" />
              <path d="M4 12h16" />
              <path d="M4 17h16" />
            </svg>
          </Link>
        </div>

        {/* PRIMARY NAV ICONS (above the chat container). An earlier
         * revision briefly mounted the Status strip in this shared
         * header area, which caused it to paint on every destination
         * tab. Owner directive 2026-12-20 (urgent correction): the
         * Status strip belongs INSIDE the existing Status overlay
         * (reached by tapping the header status badge — see the
         * `statusFrames.length > 0 ? <button …setStatusViewerOpen> …`
         * block above). The nav grid returns to the original 4 icons.
         * CU2 (2026-12-20): ARIA tablist + roving-tabindex +
         * arrow/home/end key navigation. Manual activation — Enter /
         * Space still required to switch tabs.
         */}
        {menuPage !== 'menu' && (
        <nav
          role="tablist"
          aria-label="Destination"
          aria-orientation="horizontal"
          className="grid grid-cols-4"
          onKeyDown={(e) => {
            const order: Tab[] = ['shop', 'profile', 'about', 'location'];
            // Determine `from` from the currently-FOCUSED tab, not the
            // `tab` state. With manual activation `tab` does not change
            // as focus moves between tabs — using it would trap the
            // user on the first arrow press.
            const activeEl = document.activeElement as HTMLElement | null;
            const activeId = activeEl?.id ?? '';
            const prefix = `${tabBaseId}-tab-`;
            let from = -1;
            if (activeId.startsWith(prefix)) {
              const suffix = activeId.slice(prefix.length);
              from = order.indexOf(suffix as Tab);
            }
            if (from < 0) {
              const current = order.indexOf(tab as Tab);
              from = current >= 0 ? current : 0;
            }
            let next: number | null = null;
            switch (e.key) {
              case 'ArrowRight':
                next = (from + 1) % order.length;
                break;
              case 'ArrowLeft':
                next = (from - 1 + order.length) % order.length;
                break;
              case 'Home':
                next = 0;
                break;
              case 'End':
                next = order.length - 1;
                break;
              default:
                return;
            }
            e.preventDefault();
            const el = document.getElementById(`${tabBaseId}-tab-${order[next]}`);
            if (el) (el as HTMLButtonElement).focus();
          }}
        >
          {/*
           * Owner directive 2026-12-21: the four primary nav icons must
           * divert the container away from any open menuPage overlay
           * (vault, account, inbox, claim, packages, settings/menu, terms,
           * privacy) and land on their own tab. Closing the overlay first
           * via `setMenuPage(null)` matches the existing pattern used by
           * `onOpenConversation` (inbox → chat) above. The nav row itself
           * sits in the header ABOVE the overlay, so these buttons stay
           * clickable even while a menuPage is open.
           */}
          <NavIcon
            label="SHOP"
            tabId={`${tabBaseId}-tab-shop`}
            controlsPanelId={`${tabBaseId}-panel`}
            active={tab === 'shop' && !menuPage}
            focusable={tab === 'shop' || (tab !== 'profile' && tab !== 'about' && tab !== 'location')}
            onClick={() => {
              if (menuPage) setMenuPage(null);
              setTab('shop');
              setShopResetKey((k) => k + 1);
            }}
            icon="shop"
          />
          <NavIcon
            label="PROFILE"
            tabId={`${tabBaseId}-tab-profile`}
            controlsPanelId={`${tabBaseId}-panel`}
            active={tab === 'profile' && !menuPage}
            focusable={tab === 'profile'}
            onClick={() => {
              if (menuPage) setMenuPage(null);
              setTab('profile');
            }}
            icon="profile"
          />
          <NavIcon
            label="ABOUT"
            tabId={`${tabBaseId}-tab-about`}
            controlsPanelId={`${tabBaseId}-panel`}
            active={tab === 'about' && !menuPage}
            focusable={tab === 'about'}
            onClick={() => {
              if (menuPage) setMenuPage(null);
              setTab('about');
            }}
            icon="about"
          />
          <NavIcon
            label="LOCATION"
            tabId={`${tabBaseId}-tab-location`}
            controlsPanelId={`${tabBaseId}-panel`}
            active={tab === 'location' && !menuPage}
            focusable={tab === 'location'}
            onClick={() => {
              if (menuPage) setMenuPage(null);
              setTab('location');
            }}
            icon="location"
          />
        </nav>
        )}
        {/*
         * Terms + Privacy are no longer rendered in the NEX header strip
         * (owner directive 2026-12-19). They live inside the burger menu
         * (see BurgerMenu below) so the header carries only the primary
         * nav. Destinations (/terms, /privacy) and their content are
         * unchanged.
         */}
      </header>

      {/* BODY */}
      {/* `min-h-0` is REQUIRED on this flex-column child so that
          downstream `flex-1` children (ChatView, chat container) honour
          the chassis bounds. Without it, column flex-1 items default
          to `min-height:auto`, overflow the chassis and the input
          footer gets clipped by the iPhone frame.

          Owner directive 2026-12-19 (refinement): `relative overflow-
          hidden` so the in-container MenuPage overlay (`absolute
          inset-0 z-40`, rendered as a child of this section just below)
          anchors to THIS body region — not to the whole chassis. The
          NEX header (avatar + displayName + burger) and the 4-icon nav
          row stay visible above the menu; the menu opens inside the
          same area the chat scroll surface occupies (the "Chat with
          {owner.displayName} in your own language" surface). */}
      <section
        id={`${tabBaseId}-panel`}
        role={tab === 'chat' || tab === 'translator' ? undefined : 'tabpanel'}
        aria-labelledby={
          tab === 'shop' || tab === 'profile' || tab === 'about' || tab === 'location'
            ? `${tabBaseId}-tab-${tab}`
            : undefined
        }
        className="relative overflow-hidden flex-1 min-h-0 flex flex-col"
      >
        {tab === 'chat' && <ChatView owner={owner} visitor={visitor} onOpenContacts={() => setContactsOpen(true)} ownerPresence={ownerPresence} setOwnerPresence={setOwnerPresence} isSample={isSample} />}
        {tab === 'shop' && (shopDisabled
          ? <ShopUnavailableNotice />
          : <ShopView products={products} currency={currency} owner={owner} visitor={visitor} resetKey={shopResetKey} />
        )}
        {tab === 'profile' && <ProfileView owner={owner} isOwner={isOwner} onUpdate={setOwner} ownerPresence={ownerPresence} />}
        {tab === 'about' && <AboutView owner={owner} isOwner={isOwner} onUpdate={setOwner} />}
        {tab === 'location' && <LocationView owner={owner} isOwner={isOwner} onUpdate={setOwner} preview={preview} />}
        {tab === 'translator' && (
          <TranslatorView onClose={() => setTab('chat')} returnTo={`/${owner.slug}`} />
        )}

        {/* In-body menu-page overlay — covers the tab body area only
            when the visitor taps the burger. Chassis-contained
            (`absolute inset-0` relative to this section's positioned
            box). Owner directive 2026-12-19 refinement: menu opens
            inside the chat-surface region, leaving header + nav icons
            visible. Lazy-loads real visitor data on open via server
            actions; on the landing-page preview chassis it shows a
            chassis-contained placeholder instead (see MenuPage below). */}
        {menuPage && (
          <MenuPage
            which={menuPage}
            owner={owner}
            visitor={visitor}
            preview={preview}
            packagesSnapshot={packagesSnapshot}
            inboxSnapshot={inboxSnapshot}
            onClose={() => {
              // Progressive back: on a destination subpage, the shell's
              // top-left button reads "Back" (not "Close menu") and
              // should return to the menu root, not collapse the entire
              // overlay. Trigger browser history.back() so the popstate
              // handler mirrors us to the menu entry we pushed on open.
              // On the menu root itself, the button reads "Close menu"
              // and unmounts the dialog directly.
              if (menuPage !== 'menu' && typeof window !== 'undefined') {
                window.history.back();
              } else {
                setMenuPage(null);
              }
            }}
            onRequestClaim={() => setMenuPage('claim')}
            onOpenMenuPage={(w) => setMenuPage(w)}
            onOpenTranslator={() => {
              setTab('translator');
              setMenuPage(null);
            }}
            onAddToHomeScreen={() => {
              setHsInvite({
                userId: owner.id,
                slug: owner.slug,
                displayName: owner.displayName,
                profileImage: owner.profileImage,
              });
              setMenuPage(null);
            }}
            onPreviewAlert={(title, body) => {
              setPreviewAlert({ title, body });
            }}
            onOpenConversation={() => {
              // Decision 10, Option Ia: tapping an inbox conversation
              // closes the menu-page and returns the container to its
              // Chat tab. The Chat tab is scoped to the current owner of
              // this destination — a cross-owner conversation cannot be
              // "focused" inside this container, so the user who tapped
              // such a row will see this owner's Chat tab. To chat with a
              // different owner they visit that owner's destination URL.
              // This is honest about the container's per-owner binding
              // and avoids creating a separate chat implementation.
              setMenuPage(null);
              setTab('chat');
            }}
          />
        )}

        {/* ContactsDrawer — hosted INSIDE the body section (same
            positioned-ancestor scope as MenuPage) so the drawer's
            `absolute inset-3` lands on the chat-container rim, not on
            the browser viewport. Owner directive 2026-12-19: contact
            cards must sit inside the container, same as the burger
            menu cards. */}
        <ContactsDrawer
          open={contactsOpen}
          onClose={() => setContactsOpen(false)}
          demoContacts={preview ? demoContacts : undefined}
        />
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
      {tab !== 'chat' && !menuPage && (
        <button
          // Preview: position the "back to chat" affordance relative
          // to the iPhone chassis instead of the viewport, otherwise
          // a landing visitor would see the button pinned to their
          // real browser corner, miles from the mock.
          // Hidden while `menuPage` is open — otherwise the fixed
          // button floats above the in-body menu overlay and visually
          // breaches its scope.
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

      {/* Chassis-contained notice — replaces browser alert() dialogs
          that would otherwise be rendered by the OS outside the app
          container. Anchored to the PersonalDestination root (which
          sets `relative overflow-hidden`), so `absolute inset-0` is
          clipped to the container bounds on BOTH preview (iPhone
          chassis) and live (iPhone card on desktop, full viewport
          on mobile). Container-containment proven by the geometric
          verifier at D:\nx-audit\2026-12-19\verification-evidence\
          verify_container_geometry.py. */}
      {previewAlert && (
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
          ownerPresence={ownerPresence}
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
  ownerPresence,
  onClose,
}: {
  owner: NexUser;
  frames: StatusFrame[];
  ownerPresence: 'online' | 'offline' | 'unknown';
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

  // Active group tracking. When a strip contact is tapped we swap the
  // playing frames in-place (same container, same chrome) rather than
  // mounting a second StatusViewer overlay. `activeGroup === null`
  // means: play the owner-provided frames (Alex's mock). Non-null =
  // play that contact's status frames mapped through
  // `groupStatusToFrame`. Owner directive 2026-12-20: tapping another
  // contact must NOT change the UI design — it just swaps what's
  // playing inside the existing container.
  const [activeGroup, setActiveGroup] = useState<StatusFeedGroup | null>(null);
  // Pauses the auto-advance timer while StatusHome has a nested
  // overlay open (Creator / Viewer / ViewersList). Without this the
  // 3.2s-per-frame timer keeps ticking during image upload and after
  // ~16s fires onClose(), unmounting the whole Status surface — the
  // user perceives this as "diverted back to home" mid-upload.
  const [innerOverlayOpen, setInnerOverlayOpen] = useState(false);
  const effectiveOwner: Pick<NexUser, 'displayName' | 'profileImage' | 'hideOnline'> & {
    country: string | null;
  } =
    activeGroup
      ? {
          displayName: activeGroup.owner.displayName,
          profileImage: activeGroup.owner.profileImage,
          hideOnline: true, // we don't have presence for contacts yet
          country: null, // contacts' feed-group owner doesn't carry country
        }
      : { ...owner, country: owner.country };
  const effectiveFrames: StatusFrame[] = activeGroup
    ? activeGroup.statuses.map((s) => groupStatusToFrame(s))
    : frames;

  // Advance progress every TICK_MS and move to the next frame when full.
  // Closes the viewer after the last frame to mirror the Stories pattern.
  // When a nested overlay (Creator / inner Viewer / ViewersList) is
  // mounted, the timer PAUSES so auto-close cannot yank the whole
  // Status surface out from under an active upload.
  useEffect(() => {
    if (innerOverlayOpen) return; // paused
    setProgress(0);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const pct = Math.min(1, (Date.now() - start) / FRAME_MS);
      setProgress(pct);
      if (pct >= 1) {
        window.clearInterval(timer);
        if (idx < effectiveFrames.length - 1) {
          setIdx((i) => i + 1);
        } else if (activeGroup) {
          // Contact's last frame finished — fall back to owner mock
          // rather than closing the overlay. Owner directive 2026-12-20.
          setActiveGroup(null);
          setIdx(0);
        } else {
          onClose();
        }
      }
    }, TICK_MS);
    return () => window.clearInterval(timer);
  }, [idx, effectiveFrames.length, activeGroup, onClose, innerOverlayOpen]);

  // Keyboard flow — Esc closes, arrows step. Nice for desktop verification
  // without taking away from the tap-first design.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') setIdx((i) => Math.min(effectiveFrames.length - 1, i + 1));
      if (e.key === 'ArrowLeft') setIdx((i) => Math.max(0, i - 1));
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [effectiveFrames.length, onClose]);

  const frame = effectiveFrames[idx]!;

  // When the active contact's last frame finishes, fall back to the
  // owner's mock (Alex) rather than closing the whole page — the strip
  // stays visible, the container keeps the same chrome, only what's
  // playing changes.
  function advanceOrFinish() {
    if (idx < effectiveFrames.length - 1) {
      setIdx(idx + 1);
    } else if (activeGroup) {
      setActiveGroup(null);
      setIdx(0);
    } else {
      onClose();
    }
  }

  // Tap-left goes back, tap-right advances. Centre of the frame has no
  // handler so long-press gestures (future feature) stay reachable.
  function onLeftTap() {
    if (idx > 0) setIdx(idx - 1);
  }
  function onRightTap() {
    advanceOrFinish();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${effectiveOwner.displayName}'s status`}
      className={`${preview ? 'absolute' : 'fixed'} inset-0 z-50 flex flex-col`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)',
      }}
    >
      {/* Page background image — `/nex-wallpaper-phone.png`, the colored
          orange graffiti cityscape wallpaper applied to the body in
          globals.css:79. Owner directive 2026-12-20: the Status page
          uses the colored PAGE wallpaper, not the misty chat-container
          wallpaper. Header, contacts strip and action footer sit ON
          this image; only the status frame body plays inside the
          rounded container below. */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: 0, right: 0, bottom: 0, left: 0,
          pointerEvents: 'none',
          zIndex: 0,
          backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      {/* Content layer sits on the bg image. `pb-20` leaves space for the
          absolute-anchored StatusActionFooter (inside StatusHome) at the
          overlay bottom so the container never slides under the + button. */}
      <div className="relative flex-1 flex flex-col z-[1] pb-20">
      {/* Segmented progress bar — one segment per frame. The active segment
          fills based on the auto-advance timer; prior segments are full,
          later segments are empty. Owner directive 2026-12-20 (daily
          thought UX): when any nested overlay — specifically the Daily
          Thought™ viewer — is open the owner wants ONLY the page
          background image visible, so the surrounding Alex chrome
          (progress bar, header, status container) is hidden while
          `innerOverlayOpen` is true. The strip (StatusHome) stays
          mounted so the viewer it owns does not unmount. */}
      {!innerOverlayOpen && (
      <div className="px-3 pt-1 flex gap-1">
        {effectiveFrames.map((f, i) => (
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
      )}

      {/* Status header — matches the home-page header pattern. Avatar +
          name + location (map-pin icon + country) in BLACK text so it
          reads against the colored wallpaper. `pt-6` nudges the whole
          header down past the phone earpiece / Dynamic Island area that
          `env(safe-area-inset-top)` on the overlay root doesn't always
          clear on non-notched devices. Owner directive 2026-12-20.
          Hidden while a nested overlay (Daily Thought™ viewer, creator,
          etc.) is open so the viewer reads against the page background
          alone. */}
      {!innerOverlayOpen && (
      <div className="px-4 pt-6 pb-1 flex items-center gap-3 text-ink-900">
        <span
          className={
            'relative inline-block rounded-xl ' +
            (!effectiveOwner.hideOnline && ownerPresence === 'online' && !activeGroup
              ? 'p-[2px] bg-emerald-500 rim-pulse'
              : '')
          }
        >
          <Avatar name={effectiveOwner.displayName} src={effectiveOwner.profileImage} size={44} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="font-semibold truncate">{effectiveOwner.displayName}</span>
            {!activeGroup && (
              <span className="text-[9px] uppercase tracking-wide bg-ink-900/10 border border-ink-900/20 text-ink-900 rounded-full px-1.5 py-0.5">
                mock
              </span>
            )}
          </div>
          {effectiveOwner.country ? (
            <div className="flex items-center gap-1 text-[11px] text-ink-900 mt-0.5">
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
              <span className="truncate">{countryName(effectiveOwner.country)}</span>
            </div>
          ) : (
            <div className="text-[11px] text-ink-900/70 mt-0.5 truncate">
              {frame.postedAgo}
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close status"
          className="w-9 h-9 grid place-items-center rounded-full text-ink-900 hover:bg-ink-900/10"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="6" y1="6" x2="18" y2="18" /><line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
      </div>
      )}

      {/* Updated Status contacts strip — owner directive 2026-12-20
          (urgent correction). The contacts strip lives INSIDE the
          existing Status overlay, directly under its header (avatar +
          displayName + close). It is NOT a new destination tab, NOT in
          the shared header. Tapping a contact tile opens the new
          StatusViewer (chassis-contained via usePreviewMode). Tapping
          the owner's self-tile plus opens StatusCreator. Both sheets
          layer on top with z-50 / z-[60]. The mock owner-frames below
          remain the fallback presentation of the owner's own history
          (ALEX_MOCK_STATUSES). */}
      <div className="shrink-0">
        <StatusHome
          onPlayGroup={(g) => {
            setActiveGroup(g);
            setIdx(0);
          }}
          onInnerOverlayChange={setInnerOverlayOpen}
        />
      </div>

      {/* Status container — rounded box matching the home-page chat
          container (rounded-xl2, ring-1, overflow-hidden). Starts under
          the contacts strip and ends above the + button footer per owner
          directive 2026-12-20. Only the frame body (gradient story +
          tap zones) plays inside this container; header, strip and
          footer sit outside on the page background image. Hidden while
          a nested overlay is open (Daily Thought™ viewer, creator, etc.)
          so the viewer reads against the page background alone. */}
      {!innerOverlayOpen && (
      <div className="flex-1 mx-3 relative rounded-xl2 overflow-hidden ring-1 ring-ink-200/60">
        <div
          className={`absolute inset-0 ${frame.backgroundColor ? '' : frame.bgClass} flex items-center justify-center px-8 text-center`}
          style={frame.backgroundColor ? { backgroundColor: frame.backgroundColor } : undefined}
        >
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
      )}

      {/* Old flow-hint footer removed 2026-12-20 — the Status action
          footer (StatusActionFooter inside StatusHome, absolute-anchored
          to the bottom of this overlay) now owns the footer area with
          the + add-status button on the left and viewer avatars + count
          on the right. */}
      </div>
    </div>
  );
}

function NavIcon({
  label,
  icon,
  active,
  onClick,
  tabId,
  controlsPanelId,
  focusable,
}: {
  label: string;
  icon: 'shop' | 'profile' | 'about' | 'location';
  active: boolean;
  onClick: () => void;
  /** CU2 — stable DOM id so the tablist key handler can focus the right tab. */
  tabId?: string;
  /** CU2 — associates this tab with the destination body panel region. */
  controlsPanelId?: string;
  /** CU2 — roving tabindex: exactly one tab in the list has focusable=true. */
  focusable?: boolean;
}) {
  const asTab = tabId != null;
  return (
    <button
      id={tabId}
      type="button"
      onClick={onClick}
      className="flex flex-col items-center gap-1.5 py-3 group"
      {...(asTab
        ? {
            role: 'tab' as const,
            'aria-selected': active,
            'aria-controls': controlsPanelId,
            tabIndex: focusable ? 0 : -1,
          }
        : {
            'aria-current': active ? ('page' as const) : undefined,
          })}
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
  isSample = false,
}: {
  owner: NexUser;
  visitor: NexUser;
  onOpenContacts: () => void;
  /** Presence hoisted to PersonalDestination so the header Avatar can show an online rim. */
  ownerPresence: 'online' | 'offline' | 'unknown';
  setOwnerPresence: (p: 'online' | 'offline' | 'unknown') => void;
  /**
   * Owner directive 2026-12-21 §3: when the visitor arrived at this
   * destination via the guest-welcome surface (`?sample=1`), show a
   * NEX-greeter card at the top of the chat scroll until they send
   * their first message. Never set on a direct share link.
   */
  isSample?: boolean;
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
    /** True when this message was written by HQ via hq_send_as_managed
     *  (owner-sealed 2026-12-29). Drives the "NEX Support" badge. */
    sentByHq?: boolean;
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
        sentByHq: (m as { sentByHq?: boolean }).sentByHq === true,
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
                code === 'inline_attachment_not_supported'
                  ? 'Attachments and photos are not supported on the server yet. Only text messages send through.'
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
        <Link href="/inbox" className="text-brand-500 underline">inbox</Link>.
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
            backgroundImage: "image-set(url('/chat-container-bg.webp') type('image/webp'), url('/chat-container-bg.png') type('image/png'))",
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
          <NearbyOffersDropdown defaultCountry={visitor.country} />
        </div>
        <div ref={scrollRef} style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto chat-scroll pt-2 pb-4 flex flex-col gap-0">
          {messages.length === 0 && isSample && (
            // Owner directive 2026-12-21 §3 — NEX-greeter card shown
            // inside the sample ChatView until the visitor sends their
            // first message. The card paints as a NEX chat bubble so
            // the conversation reads as having started with NEX, not
            // with Alex. The four actions route to the same existing
            // destinations as the /welcome tiles — no duplicate chat,
            // no duplicate shop, no fake interactive surface. Hidden
            // on direct /alex visits (isSample is false there).
            <div
              data-nex-chat-greeter="true"
              className="mx-3 mt-3 mb-1 rounded-2xl bg-white/95 backdrop-blur-sm ring-1 ring-ink-200/70 shadow-sm p-3"
            >
              <div className="flex items-start gap-2">
                <div className="shrink-0 w-7 h-7 rounded-xl bg-brand-500 grid place-items-center text-white font-black text-xs shadow-sm">
                  N
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-semibold text-ink-900 leading-snug">
                    Welcome to NEX <span aria-hidden="true">👋</span>
                  </div>
                  <div className="text-[12px] text-ink-600 leading-snug mt-0.5">
                    What would you like to do?
                  </div>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                {/* Start chatting — dismisses the greeter by focusing
                    the composer below. Keeps the visitor in this same
                    sample conversation; the first message they send
                    will remove the card naturally via the
                    `messages.length === 0` guard. */}
                <button
                  type="button"
                  data-nex-chat-greeter-action="Start chatting"
                  onClick={() => {
                    const el = document.querySelector<HTMLTextAreaElement>(
                      'textarea[data-chat-composer="true"], textarea'
                    );
                    el?.focus();
                  }}
                  className="rounded-xl bg-brand-500 hover:bg-brand-600 text-white text-[12px] font-semibold px-3 py-2 leading-tight text-left"
                >
                  Start chatting
                </button>
                <Link
                  href="/offers"
                  data-nex-chat-greeter-action="Browse shops"
                  className="rounded-xl bg-ink-900 hover:bg-ink-800 text-white text-[12px] font-semibold px-3 py-2 leading-tight text-left"
                >
                  Browse shops
                </Link>
                <Link
                  href="/#how"
                  data-nex-chat-greeter-action="Discover NEX"
                  className="rounded-xl bg-white hover:bg-ink-50 text-ink-900 ring-1 ring-ink-200 text-[12px] font-semibold px-3 py-2 leading-tight text-left"
                >
                  Discover NEX
                </Link>
                <Link
                  href="/claim"
                  data-nex-chat-greeter-action="Create your NEX"
                  className="rounded-xl bg-white hover:bg-ink-50 text-ink-900 ring-1 ring-ink-200 text-[12px] font-semibold px-3 py-2 leading-tight text-left"
                >
                  Create your NEX
                </Link>
              </div>
            </div>
          )}
          {messages.length === 0 && !isSample && (
            <div className="text-center text-xs text-ink-400 mt-4 max-w-xs mx-auto space-y-1 px-4">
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
                  showSender={isFirstOfGroup}
                  senderName={m.mine ? visitor.displayName : owner.displayName}
                  senderImage={m.mine ? visitor.profileImage : owner.profileImage}
                  sentByHq={m.sentByHq}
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
            className="shrink-0 w-11 h-11 grid place-items-center rounded-full bg-white border border-ink-200 hover:bg-ink-50 text-ink-700 transition"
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
          className="relative min-w-[44px] min-h-[44px] p-2 bg-transparent border-0 outline-none focus:outline-none flex flex-col items-center justify-center gap-[3px] cursor-pointer"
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
            <Link href="/claim" className="text-brand-500 underline">Claim my NEX ID</Link>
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
 * Row-based, bubble-free message shell (redesign 2026-12-20).
 *
 * Layout per message group:
 *   [square avatar 36px, first-of-group only] [header: bold name · right-aligned time]
 *                                             [body / media (children)]
 *                                             [reactions, if any]
 *                                             [mine: tick or honest delivery label]
 *
 * A subtle horizontal divider is drawn under the last message of each
 * sender group. Both incoming and outgoing messages use the exact same
 * row layout — there is no right-aligned "mine" variant. Grouping tightens
 * spacing for consecutive same-sender messages.
 *
 * Delivery-state honesty is preserved from the previous bubble shell:
 * only a server-supplied `readAt` renders the blue double-tick. Local
 * device states (`saved`, `sending`, `accepted`, `failed`, `offline`)
 * render as a small italic label instead of implying recipient delivery.
 */
export function BubbleShell({
  mine,
  createdAt,
  readAt,
  isFirstOfGroup,
  isLastOfGroup,
  // Legacy prop from the prior bubble layout — kept in the signature so
  // existing callers compile. In the row layout the sender header is
  // always shown on the first message of a group, regardless of mine,
  // because every row now has the same avatar + name treatment.
  showSender: _showSender,
  senderName,
  senderImage,
  sentByHq,
  deliveryState,
  reactions,
  children,
}: {
  mine: boolean;
  createdAt: string;
  readAt?: string;
  isFirstOfGroup: boolean;
  isLastOfGroup: boolean;
  showSender?: boolean;
  senderName?: string;
  /** Avatar source for the sender. Falls back to initials when omitted. */
  senderImage?: string | null;
  /**
   * HQ support-identity badge. When true, "NEX Support" chip is rendered
   * next to the sender name. Owner-sealed 2026-12-29: messages written
   * by an HQ operator via hq_send_as_managed carry this flag so the
   * recipient (and the account owner) can tell an HQ operator pressed
   * Send, even though the sender identity in the thread is preserved.
   */
  sentByHq?: boolean;
  /**
   * Device-level delivery state for mine messages. When provided and
   * NOT 'delivered', a small italic label replaces the read-ticks —
   * so the message is never shown as delivered just because it was
   * saved locally.
   */
  deliveryState?: DeliveryState;
  /**
   * Optional reactions row rendered under the message content. Not wired
   * to live reaction data yet — present so a future reaction surface can
   * render inline without another shell rewrite.
   */
  reactions?: Array<{ emoji: string; count: number }>;
  children: React.ReactNode;
}) {
  const name = senderName ?? '';
  return (
    <div
      className={`flex gap-3 ${isFirstOfGroup ? 'pt-3' : 'pt-0.5'} ${isLastOfGroup ? 'pb-3 border-b border-ink-200/60' : 'pb-0'} px-3`}
    >
      {/* Avatar column — fixed width so the content column aligns across
          messages even when the avatar is only rendered on the first row
          of a group. Round avatar per owner directive 2026-12-29
          (supersedes the earlier SQUARE rule). */}
      <div className="shrink-0 w-9">
        {isFirstOfGroup && (
          <Avatar name={name} src={senderImage ?? undefined} size={36} />
        )}
      </div>
      <div className="min-w-0 flex-1 flex flex-col">
        {isFirstOfGroup && (
          <div className="flex items-baseline gap-2">
            <span className="font-semibold text-[14px] text-ink-900 truncate">{name}</span>
            {sentByHq && (
              <span
                aria-label="Sent by NEX Support on behalf of this account"
                className="inline-flex items-center shrink-0 rounded-full px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-wider bg-brand-500 text-white"
                title="This message was sent by a NEX Support operator on behalf of the account owner."
              >
                NEX Support
              </span>
            )}
            <span className="ml-auto shrink-0 text-[11px] text-ink-400">{formatBubbleTime(createdAt)}</span>
          </div>
        )}
        <div className="text-[15px] leading-snug text-ink-900 mt-0.5">
          {children}
        </div>
        {reactions && reactions.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-1.5">
            {reactions.map((r, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 text-[12px] px-2 py-0.5 rounded-full bg-white/80 border border-ink-200/70 text-ink-700"
              >
                <span aria-hidden="true">{r.emoji}</span>
                {r.count > 1 && <span className="font-medium">{r.count}</span>}
              </span>
            ))}
          </div>
        )}
        {isLastOfGroup && mine && (
          <div className="mt-1 inline-flex items-center gap-1 text-[11px] text-ink-400">
            {readAt
              ? <ReadTicks read={true} onBrand={false} />
              : deliveryState
                ? <span className="italic">{deliveryLabel(deliveryState)}</span>
                : <ReadTicks read={false} onBrand={false} />
            }
          </div>
        )}
      </div>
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
// C5 (launch-readiness, 2026-12-20): safe URL linkify in chat messages.
// Detects bare http(s) URLs in plain-text bodies and renders them as
// anchors with rel="noopener noreferrer nofollow" + target="_blank".
// Strict allow-list: only http:/https: protocols are linked. Anything
// else (javascript:, data:, ftp:, mailto:, bare "www.*") stays as plain
// text so a hostile sender cannot craft a clickable javascript: URL.
// Trailing punctuation is stripped from the match so "visit http://x.y."
// yields a link on "http://x.y" and keeps the "." as text. React
// escapes all string children, so the text halves are XSS-safe by
// construction; only the href goes through URL() to validate protocol.
// ---------------------------------------------------------------------------
const URL_REGEX = /\bhttps?:\/\/[^\s<>"'`]+/gi;
const TRAILING_PUNCT = /[.,;:!?)\]}>'"]+$/;

function linkifyBody(body: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let lastIdx = 0;
  let key = 0;
  URL_REGEX.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = URL_REGEX.exec(body)) !== null) {
    let raw = m[0];
    let trailing = '';
    const tp = raw.match(TRAILING_PUNCT);
    if (tp) {
      trailing = tp[0];
      raw = raw.slice(0, raw.length - trailing.length);
    }
    if (raw.length === 0) continue;
    let safeHref: string | null = null;
    try {
      const u = new URL(raw);
      if (u.protocol === 'http:' || u.protocol === 'https:') {
        safeHref = u.toString();
      }
    } catch {
      safeHref = null;
    }
    if (safeHref == null) continue;
    const start = m.index;
    if (start > lastIdx) out.push(body.slice(lastIdx, start));
    out.push(
      <a
        key={`lk-${key++}`}
        href={safeHref}
        target="_blank"
        rel="noopener noreferrer nofollow"
        className="underline break-all"
      >
        {raw}
      </a>,
    );
    if (trailing) out.push(trailing);
    lastIdx = start + m[0].length;
  }
  if (lastIdx < body.length) out.push(body.slice(lastIdx));
  return out.length > 0 ? out : [body];
}

// ChatPhoto — the <img> wrapper for chat photo messages. Hosts the
// Vault long-press handler (3-second hold → fire a global save-request
// event). The Vault overlay listens for the event and handles the
// confirm modal / entitlement branching on its side; this component
// stays feature-agnostic beyond dispatching.
// ---------------------------------------------------------------------------
function ChatPhoto({ dataUrl }: { dataUrl: string }) {
  const handlers = useLongPress({
    onLongPress: () => dispatchVaultSaveRequest({ dataUrl }),
  });
  return (
    <div
      className="mt-1 rounded-lg overflow-hidden max-w-[260px] select-none"
      style={{ touchAction: 'pan-y', WebkitUserSelect: 'none' }}
      {...handlers}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={dataUrl}
        alt="Shared photo"
        className="block w-full h-auto pointer-events-none"
        draggable={false}
      />
    </div>
  );
}

// MessageBubble — body renderer (name retained for backwards compatibility).
//
// Routes special-prefix message bodies to their structured renderers (photo,
// attachment, quote request, connection request/status) and otherwise renders
// plain text inline. In the 2026-12-20 bubble-free redesign it no longer
// wraps content in a bubble — the surrounding `BubbleShell` row supplies
// sender identity, timestamp, and dividers. Media appears directly in the
// row, constrained to a reasonable width so it doesn't force horizontal
// scroll on 360 / 390px mobile viewports. URL linkification via linkifyBody
// above preserves the Status-workstream XSS-safe anchor policy.
// ---------------------------------------------------------------------------
function MessageBubble({ mine, body, isLastOfGroup: _isLastOfGroup = true }: { mine: boolean; body: string; isLastOfGroup?: boolean }) {
  const photoPrefix = '[📷 photo]\n';
  if (body.startsWith(photoPrefix)) {
    const dataUrl = body.slice(photoPrefix.length);
    if (dataUrl.startsWith('data:image/')) {
      return <ChatPhoto dataUrl={dataUrl} />;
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
    <div className="whitespace-pre-wrap break-words">
      {linkifyBody(body)}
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
function AttachmentCard({ mine: _mine, body }: { mine: boolean; body: string }) {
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
      className="mt-1 inline-flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg bg-white/70 hover:bg-white border border-ink-200/60 text-ink-900 text-sm no-underline max-w-full"
    >
      <span className="shrink-0 w-7 h-7 grid place-items-center rounded-md bg-ink-50 text-ink-700" aria-hidden="true">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M14 2H6a2 2 0 00-2 2v16a2 2 0 002 2h12a2 2 0 002-2V8z" />
          <path d="M14 2v6h6" />
        </svg>
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{name}</span>
        {size && <span className="block text-[11px] text-ink-400">{size}</span>}
      </span>
    </a>
  );
}

/**
 * Structured quote-request card. The chat message always carries both a
 * machine-parseable [QUOTE_REQUEST]{json} header on line 1 and a human-readable
 * body below — if the JSON header is malformed we fall back to the plain text.
 */
export function QuoteRequestCard({ mine: _mine, body }: { mine: boolean; body: string }) {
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
      <div className="whitespace-pre-wrap break-words">
        {rest || body}
      </div>
    );
  }
  return (
    <div className="mt-1 rounded-lg overflow-hidden border border-ink-200/70 bg-white/70">
      <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide bg-ink-50 text-ink-700">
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
    <div className="mt-1 rounded-lg overflow-hidden border border-ink-200/70 bg-white/70">
      <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wide bg-ink-50 text-ink-700">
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
            <div className="text-[12px] text-ok font-medium">You accepted — you&apos;re now contacts.</div>
          ) : resolved === 'rejected' ? (
            <div className="text-[12px] text-ink-400">You declined this request.</div>
          ) : resolved === 'failed' ? (
            <div className="text-[12px] text-off">Couldn&apos;t record your reply — try again from the Contacts drawer.</div>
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

/**
 * Shop OFF surface. Owner-sealed 2026-12-22: the public shop renders
 * "This shop is currently unavailable" in place of listings. Identity,
 * chat, profile, about and location surfaces are unaffected. Existing
 * conversations between this owner and other visitors continue to flow
 * (the gate is only on first-enquiry POST at /api/messages).
 */
function ShopUnavailableNotice() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex-1 flex items-center justify-center p-6 text-center"
      data-testid="shop-unavailable"
    >
      <div className="max-w-xs">
        <div className="text-base font-semibold text-ink-900">
          This shop is currently unavailable
        </div>
        <p className="mt-2 text-sm text-ink-600">
          The owner has paused new listings and enquiries. You can still view
          their profile and any conversation you already have with them.
        </p>
      </div>
    </div>
  );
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
        ownerSlug={owner.slug}
        ownerDisplayName={owner.displayName}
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
        shopProfile={owner.shopProfile ?? null}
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
    <button onClick={onOpen} data-testid="product-card" className="text-left rounded-xl2 bg-white border border-ink-100 overflow-hidden flex flex-col hover:border-brand-500/60 active:scale-[0.99] transition">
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
  ownerSlug,
  ownerDisplayName,
  onBack,
  onAdded,
}: {
  product: Product;
  ownerUserId: string;
  /** Owner slug for share-URL construction. Null on guest owners (share omitted). */
  ownerSlug: string | null;
  ownerDisplayName: string;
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

  // Gallery index — thumbnails below the main image swap this.
  // Variant image (when a variant is selected) overrides activeIdx.
  const [activeImageIdx, setActiveImageIdx] = useState(0);

  // Mirror server-side resolveUnitPrice() for the price display — the server
  // still re-resolves on add/quote submit, so this is just UI.
  const unitMinor = selectedVariant?.priceMinor ?? product.priceMinor;
  const image = selectedVariant?.image ?? product.images[activeImageIdx] ?? product.images[0] ?? null;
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
    <div className="flex flex-col h-full min-h-0 overflow-y-auto">
      <div className="px-3 pt-3 flex items-center justify-between">
        <button onClick={onBack} className="text-xs text-ink-400 hover:text-ink-700">← Back to shop</button>
        {/* Per-product share icon (owner directive 2026-12-22 §4). Builds the
            canonical /{slug}/p/{productId} URL. Omitted on guest owners
            whose slug is null, rather than shown with a broken URL. */}
        {ownerSlug && (
          <ShareButton
            target={{
              kind: 'product',
              url: canonicalProductUrl(ownerSlug, product.id),
              shopName: ownerDisplayName,
              productName: product.name,
              imageUrl: image,
              priceDisplay: fmtPriceMinor(unitMinor, product.currency),
            }}
            variant="ghost"
            ariaLabel={`Share ${product.name}`}
            className="text-ink-500"
          />
        )}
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

        {/* Thumbnail strip — only when more than one product image. Tapping
            a thumbnail swaps the main image (unless a variant with its own
            image is currently selected, in which case the variant wins). */}
        {product.images.length > 1 && (
          <div className="flex gap-2 overflow-x-auto pb-1" role="list" aria-label="Product images">
            {product.images.map((src, i) => {
              const selected = !selectedVariant?.image && i === activeImageIdx;
              return (
                <button
                  key={`${src}-${i}`}
                  type="button"
                  onClick={() => setActiveImageIdx(i)}
                  aria-label={`Show image ${i + 1} of ${product.images.length}`}
                  className={`relative flex-none w-16 h-16 rounded-lg overflow-hidden border-2 transition ${selected ? 'border-brand-500 shadow-[0_0_0_2px_rgba(255,114,0,0.25)]' : 'border-ink-200 hover:border-brand-500/50'}`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="w-full h-full object-cover" />
                </button>
              );
            })}
          </div>
        )}

        {/* Title / price / description — tinted-black card so text stays
            legible when the detail page sits over the shop wallpaper. */}
        <div className="rounded-xl bg-ink-900/85 backdrop-blur-sm text-white px-3 py-3">
          <h2 className="text-lg font-semibold text-white">{product.name}</h2>
          <div className="mt-0.5 text-sm">
            <span className="font-semibold text-white">{fmtPriceMinor(unitMinor, product.currency)}</span>
            {product.condition && <span className="ml-2 text-xs text-white/60">· {product.condition}</span>}
            {sku && <span className="ml-2 text-[11px] text-white/60 font-mono">· {sku}</span>}
          </div>
          {product.description && (
            <p className="mt-2 text-sm text-white/80 whitespace-pre-wrap">{product.description}</p>
          )}
        </div>

        {/* Specifications chart — always rendered so every product has a
            consistent spec section. When the product has no spec rows,
            we show a placeholder line instead of hiding the panel. */}
        <div className="rounded-xl bg-ink-900/85 backdrop-blur-sm text-white divide-y divide-white/10 text-sm">
          <div className="px-3 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-white/50">
            Specifications
          </div>
          {product.specifications && product.specifications.length > 0 ? (
            product.specifications.map((s, i) => (
              <div key={i} className="flex justify-between px-3 py-1.5">
                <span className="text-white/60">{s.label}</span>
                <span className="text-white">{s.value}</span>
              </div>
            ))
          ) : (
            <div className="px-3 py-2 text-xs text-white/50">No specifications listed.</div>
          )}
        </div>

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
  shopProfile,
  onBack,
  onNext,
}: {
  draft: QuoteDraft;
  setDraft: (next: QuoteDraft) => void;
  basket: HydratedBasket | null;
  /**
   * Seller's sealed Shop Basics (owner-sealed 2026-12-29 shape). Read
   * only — this form does not mutate the profile, only surfaces the
   * seller-offered delivery methods so the buyer can see which option
   * applies before submitting the quote request. Null when the seller
   * has not configured Shop Basics yet; the delivery panel then stays
   * hidden rather than showing a misleading empty row.
   */
  shopProfile: ShopProfile | null;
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
        {/* Seller delivery options — read-only surface of the seller's
            sealed Shop Basics so the buyer can see which methods the
            shop offers before submitting a quote. Omitted entirely when
            the seller has not set Shop Basics or has turned every
            method off (nothing truthful to show). The buyer still
            states their preference in the free-text customer message
            below — this panel does not change the quote submit body. */}
        {shopProfile && (shopProfile.offersLocalDelivery || shopProfile.offersInternationalShipping || shopProfile.offersPickup) && (
          <div
            role="group"
            aria-label="Delivery options offered by this shop"
            className="rounded-xl border border-ink-100 p-3 bg-ink-50/40"
          >
            <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400 mb-1">This shop offers</div>
            <ul className="text-sm text-ink-700 space-y-0.5">
              {shopProfile.offersLocalDelivery && (
                <li>
                  Local delivery
                  {shopProfile.localFlatPriceMajor
                    ? ` — ${currencySymbol(shopProfile.baseCurrency)}${shopProfile.localFlatPriceMajor} ${shopProfile.baseCurrency}`
                    : ''}
                  {shopProfile.localFlatDeliveryDaysRaw
                    ? ` · ${shopProfile.localFlatDeliveryDaysRaw}`
                    : shopProfile.localFlatDeliveryDaysMin != null && shopProfile.localFlatDeliveryDaysMax != null
                      ? ` · ${shopProfile.localFlatDeliveryDaysMin}–${shopProfile.localFlatDeliveryDaysMax} days`
                      : ''}
                </li>
              )}
              {shopProfile.offersInternationalShipping && (
                <li>International shipping</li>
              )}
              {shopProfile.offersPickup && (
                <li>
                  Pickup
                  {shopProfile.pickupIsFree
                    ? ' — free'
                    : shopProfile.pickupFeeMajor
                      ? ` — ${currencySymbol(shopProfile.baseCurrency)}${shopProfile.pickupFeeMajor} ${shopProfile.baseCurrency}`
                      : ''}
                </li>
              )}
            </ul>
            <div className="mt-1.5 text-[11px] text-ink-400">
              Tell the seller which option you’d like in the message below.
            </div>
          </div>
        )}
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
// ──────────────────────────────────────────────────────────────────────
// INLINE EDIT PRIMITIVES — shared across ProfileView / AboutView /
// LocationView. Three pieces:
//
//   useInlineEdit<T>   — single-field editor state (editing flag, draft
//                        value, saving, error). Persists in-progress
//                        drafts to sessionStorage so a tab switch (which
//                        unmounts the tab body) does not lose the text.
//                        Draft is cleared on cancel and on successful
//                        save. SessionStorage scope is per-browser-tab
//                        so drafts never leak across tabs.
//   <EditPencilButton> — small top-right pencil, visible only to the
//                        account owner; hidden while editing.
//   <SaveCancelRow>    — explicit Save + Cancel buttons + optional error
//                        line. Owner directive — no auto-save, no
//                        implicit commit on blur.
//
// PATCH responses carry the full NexUser echo; callers lift it into
// setOwner so the visible container updates immediately on success.
// On failure the hook keeps the draft value so unsaved text is never
// lost — matches owner directive "Failed saves preserve unsaved input."
// ──────────────────────────────────────────────────────────────────────
function useInlineEdit<T>({
  initial,
  draftKey,
  isDirty,
  save,
  onSaved,
}: {
  initial: T;
  draftKey: string;
  isDirty: (v: T) => boolean;
  save: (v: T) => Promise<NexUser>;
  onSaved: (u: NexUser) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<T>(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Restore an in-progress draft when the tab is re-mounted (switching
  // SHOP → ABOUT unmounts AboutView and we would otherwise lose text).
  // Only applied when a persisted draft actually exists — we never
  // override the server-authoritative initial value with an empty one.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const raw = window.sessionStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as T;
        setDraft(parsed);
        setEditing(true);
      }
    } catch { /* corrupt entry — ignore */ }
    // draftKey is stable per owner+field.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draftKey]);

  function persistDraft(next: T) {
    if (typeof window === 'undefined') return;
    try {
      if (isDirty(next)) window.sessionStorage.setItem(draftKey, JSON.stringify(next));
      else window.sessionStorage.removeItem(draftKey);
    } catch { /* storage full/blocked — silently drop */ }
  }

  function startEdit() {
    setDraft(initial);
    setEditing(true);
    setError(null);
  }

  function cancelEdit() {
    setEditing(false);
    setError(null);
    setDraft(initial);
    if (typeof window !== 'undefined') {
      try { window.sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
    }
  }

  function updateDraft(next: T) {
    setDraft(next);
    persistDraft(next);
  }

  async function commit() {
    setSaving(true);
    setError(null);
    try {
      const u = await save(draft);
      if (typeof window !== 'undefined') {
        try { window.sessionStorage.removeItem(draftKey); } catch { /* ignore */ }
      }
      setEditing(false);
      onSaved(u);
    } catch (err) {
      // Preserve unsaved draft — owner directive.
      setError(err instanceof Error ? err.message : 'Could not save. Please try again.');
    } finally {
      setSaving(false);
    }
  }

  return { editing, draft, saving, error, startEdit, cancelEdit, updateDraft, commit };
}

async function patchProfile(body: Record<string, unknown>): Promise<NexUser> {
  const res = await fetch('/api/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    let msg = 'Save failed';
    try {
      const j = (await res.json()) as { error?: string };
      if (j.error === 'rate_limited') msg = 'Please wait a moment and try again.';
      else if (j.error === 'invalid_body') msg = 'Some fields are invalid.';
      else if (j.error === 'not_claimed') msg = 'Sign in to edit your profile.';
    } catch { /* non-JSON body — keep default msg */ }
    throw new Error(msg);
  }
  const j = (await res.json()) as { user: NexUser };
  return j.user;
}

function EditPencilButton({ onClick, label = 'Edit' }: { onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="absolute top-3 right-3 z-20 w-9 h-9 grid place-items-center rounded-full bg-white/90 text-ink-700 hover:bg-white shadow-soft focus:outline-none focus:ring-2 focus:ring-brand-500/40"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20h9" />
        <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z" />
      </svg>
    </button>
  );
}

function SaveCancelRow({
  saving,
  error,
  onCancel,
  onSave,
  saveDisabled,
}: {
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSave: () => void;
  saveDisabled?: boolean;
}) {
  return (
    <div className="mt-3 flex flex-col items-center gap-2">
      {error && (
        <div role="alert" className="text-xs text-red-600 max-w-xs text-center">{error}</div>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          disabled={saving}
          className="px-4 py-1.5 text-sm rounded-full border border-ink-200 bg-white text-ink-700 hover:bg-ink-50 disabled:opacity-50"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onSave}
          disabled={saving || !!saveDisabled}
          className="px-4 py-1.5 text-sm rounded-full bg-brand-500 text-white hover:bg-brand-600 disabled:opacity-50"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  );
}

function ProfileView({
  owner,
  isOwner,
  onUpdate,
  ownerPresence,
}: {
  owner: NexUser;
  isOwner: boolean;
  onUpdate: (next: NexUser) => void;
  ownerPresence: 'online' | 'offline' | 'unknown';
}) {
  const socials = owner.socials ?? null;
  const hasSocials = !!socials && (
    !!socials.instagram || !!socials.tiktok || !!socials.x || !!socials.facebook || !!socials.youtube
  );
  // Display name is the ONLY field PROFILE is allowed to edit. The
  // `about` snippet shown below remains a READ-ONLY summary — ABOUT is
  // the single editor of `owner.about` (owner directive: never introduce
  // two competing editors overwriting the same field).
  const nameEdit = useInlineEdit<string>({
    initial: owner.displayName ?? '',
    draftKey: `nex-edit:${owner.id}:displayName`,
    isDirty: (v) => v.trim() !== (owner.displayName ?? '').trim(),
    save: async (v) => {
      const trimmed = v.trim();
      if (!trimmed) throw new Error('Name cannot be empty.');
      return patchProfile({ displayName: trimmed });
    },
    onSaved: onUpdate,
  });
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
            backgroundImage: "image-set(url('/chat-container-bg.webp') type('image/webp'), url('/chat-container-bg.png') type('image/png'))",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        {isOwner && !nameEdit.editing && (
          <EditPencilButton onClick={nameEdit.startEdit} label="Edit your name" />
        )}
        <div style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          {/*
           * Online-presence green rim around the profile avatar. Mirrors
           * the ChatView header pattern: only drawn when `hideOnline` is
           * false AND presence is actively online. Uses the same pulse
           * class and emerald token so the two surfaces stay in lock-step.
           */}
          <span
            className={
              'relative inline-block rounded-full ' +
              (!owner.hideOnline && ownerPresence === 'online'
                ? 'p-[3px] bg-emerald-500 rim-pulse'
                : '')
            }
          >
            <Avatar name={owner.displayName} src={owner.profileImage} size={112} />
          </span>
          <div>
            {nameEdit.editing ? (
              <div className="flex flex-col items-center gap-2">
                <input
                  type="text"
                  value={nameEdit.draft}
                  onChange={(e) => nameEdit.updateDraft(e.target.value)}
                  placeholder="Enter your name"
                  autoFocus
                  maxLength={80}
                  aria-label="Your display name"
                  className="text-center text-xl font-semibold rounded-xl border border-ink-200 bg-white px-3 py-2 w-56 focus:outline-none focus:ring-2 focus:ring-brand-500/40"
                />
                <SaveCancelRow
                  saving={nameEdit.saving}
                  error={nameEdit.error}
                  onCancel={nameEdit.cancelEdit}
                  onSave={nameEdit.commit}
                  saveDisabled={nameEdit.draft.trim() === ''}
                />
              </div>
            ) : (
              <div className="text-xl font-semibold">
                {owner.displayName || (isOwner ? <span className="italic text-ink-400">Enter your name</span> : null)}
              </div>
            )}
            {/*
             * NEX ID row — owner directive 2026-12-22 ("profile page
             * should also display the NEX ID"). Supersedes the prior
             * 2026-12-20 restriction that reserved `nexId` for /me.
             * Rendered immediately beneath the name in the monospace
             * token style used elsewhere (AccountClient, ContactsDrawer)
             * so visitors see the same identifier the owner can share
             * through Contacts lookup.
             */}
            {owner.nexId && (
              <div className="mt-1 font-mono text-xs text-ink-400 tracking-wide">
                {owner.nexId}
              </div>
            )}
            {/*
             * Owner directive 2026-12-20 (supersedes the 2026-12-19
             * full trim): restore the address line on the Profile tab —
             * name and address sit together above the social icons, as
             * they did in the earlier design. The `about` paragraph
             * stays OWNED by the About tab (never duplicated here).
             */}
            {owner.location?.enabled && (owner.location.city || owner.location.region) && (
              <div className="mt-1 text-sm text-ink-500">
                {owner.location.city}
                {owner.location.city && owner.location.region ? ', ' : ''}
                {owner.location.region}
              </div>
            )}
            {/*
             * Short tagline — one line below the address. Distinct from
             * the longer About paragraph (which stays on the About tab);
             * this is the 60-char headline visitors see at a glance.
             * Rendered only when the owner has set one.
             */}
            {owner.tagline && (
              <div className="mt-2 text-sm text-ink-600 italic max-w-[16rem] mx-auto">
                {owner.tagline}
              </div>
            )}
            {/*
             * Occupation line — job title, studio name or "role at
             * company" concatenation. Preceded by an inline briefcase
             * icon so it reads as a formal "works at / occupation" row
             * rather than a second tagline. Rendered only when set.
             */}
            {owner.occupation && (
              <div className="mt-1 inline-flex items-center justify-center gap-1.5 text-sm text-ink-600 max-w-[16rem] mx-auto">
                <svg
                  width="14" height="14" viewBox="0 0 24 24"
                  fill="none" stroke="currentColor" strokeWidth="2"
                  strokeLinecap="round" strokeLinejoin="round"
                  aria-hidden="true"
                  className="shrink-0 text-ink-400"
                >
                  <rect x="2" y="7" width="20" height="14" rx="2" />
                  <path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <path d="M2 13h20" />
                </svg>
                <span className="truncate">{owner.occupation}</span>
              </div>
            )}
          </div>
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
function AboutView({
  owner,
  isOwner,
  onUpdate,
}: {
  owner: NexUser;
  isOwner: boolean;
  onUpdate: (next: NexUser) => void;
}) {
  // ABOUT owns the single editor for `owner.about`. ProfileView never
  // offers a pencil for this field — one authoritative editor per field.
  const aboutEdit = useInlineEdit<string>({
    initial: owner.about ?? '',
    draftKey: `nex-edit:${owner.id}:about`,
    isDirty: (v) => v !== (owner.about ?? ''),
    save: async (v) => {
      const trimmed = v.trim();
      // Empty → explicit null so the field is cleared rather than stored
      // as "". Server schema accepts null for about (max 500 otherwise).
      return patchProfile({ about: trimmed === '' ? null : trimmed });
    },
    onSaved: onUpdate,
  });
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
            backgroundImage: "image-set(url('/chat-container-bg.webp') type('image/webp'), url('/chat-container-bg.png') type('image/png'))",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        {isOwner && !aboutEdit.editing && (
          <EditPencilButton onClick={aboutEdit.startEdit} label="Edit about" />
        )}
        <div style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          {/*
           * Optional user-uploaded wordmark/logo, rendered above the
           * heading. Only when `owner.wordmark` is set — if the user
           * hasn't added a mark, the About tab shows only the heading
           * and copy (never an empty placeholder). Capped height so a
           * wide logo stays proportionate; width constrained so a very
           * tall logo doesn't dominate the card.
           */}
          {owner.wordmark && (
            <img
              src={owner.wordmark}
              alt={`${owner.displayName} wordmark`}
              className="max-h-16 w-auto max-w-[220px] object-contain"
              loading="lazy"
              decoding="async"
            />
          )}
          <h2 className="text-lg font-semibold">About {owner.displayName}</h2>
          {aboutEdit.editing ? (
            <div className="w-full max-w-xs flex flex-col items-center gap-2">
              <textarea
                value={aboutEdit.draft}
                onChange={(e) => aboutEdit.updateDraft(e.target.value)}
                placeholder="Tell visitors about yourself, your business or what you offer."
                maxLength={500}
                rows={5}
                autoFocus
                aria-label="About you"
                className="w-full rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm text-ink-700 focus:outline-none focus:ring-2 focus:ring-brand-500/40 whitespace-pre-wrap"
              />
              <div className="text-[11px] text-ink-400 self-end">{aboutEdit.draft.length}/500</div>
              <SaveCancelRow
                saving={aboutEdit.saving}
                error={aboutEdit.error}
                onCancel={aboutEdit.cancelEdit}
                onSave={aboutEdit.commit}
              />
            </div>
          ) : owner.about ? (
            <p className="text-sm text-ink-600 max-w-xs whitespace-pre-wrap">{owner.about}</p>
          ) : isOwner ? (
            <p className="text-sm italic text-ink-400 max-w-xs">
              Tell visitors about yourself, your business or what you offer.
            </p>
          ) : (
            <p className="text-sm text-ink-400">No description yet.</p>
          )}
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
type LocationDraft = { city: string; region: string; enabled: boolean };

function LocationView({
  owner,
  isOwner,
  onUpdate,
  preview,
}: {
  owner: NexUser;
  isOwner: boolean;
  onUpdate: (next: NexUser) => void;
  preview: boolean;
}) {
  const enabled = !!owner.location?.enabled;
  const city = owner.location?.city ?? '';
  const region = owner.location?.region ?? '';
  const hasLocationText = city.trim() !== '' || region.trim() !== '';
  const initialDraft: LocationDraft = { city, region, enabled };
  const locationEdit = useInlineEdit<LocationDraft>({
    initial: initialDraft,
    draftKey: `nex-edit:${owner.id}:location`,
    isDirty: (v) =>
      v.city.trim() !== city.trim() ||
      v.region.trim() !== region.trim() ||
      v.enabled !== enabled,
    save: async (v) => {
      const next = {
        city: v.city.trim() === '' ? null : v.city.trim(),
        region: v.region.trim() === '' ? null : v.region.trim(),
        enabled: v.enabled,
        // Preserve existing city-centre coords. The inline editor only
        // mutates text + enabled flag — coords are owned by a separate
        // (future) opt-in flow, so they must not be wiped on save.
        coords: owner.location?.coords ?? null,
      };
      return patchProfile({ location: next });
    },
    onSaved: onUpdate,
  });
  // Directions link — only when the owner has enabled sharing AND there
  // is at least some text to geocode. Uses Google's text-query form
  // (?destination=Jakarta,ID) — no coordinates leave the client, no map
  // embed fires on load. In preview mode we swallow the click to keep
  // the visitor inside the iPhone chassis (mirrors SocialIconRow).
  const directionsQuery = [city, region].filter((p) => p.trim() !== '').join(', ').trim();
  const showDirections = enabled && directionsQuery !== '';
  const directionsHref = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(directionsQuery)}`;

  // OpenStreetMap mini-embed. Uses the public export/embed endpoint —
  // no API key, no npm package. City-centre coords only; we compute a
  // ±0.015° bounding box so the view opens at city-neighbourhood zoom
  // rather than street-level, matching the honesty rule that NEX only
  // ever shows the city the user typed.
  const coords = owner.location?.coords ?? null;
  const showMap = enabled && coords !== null;
  const mapBbox = coords
    ? `${coords.lng - 0.015},${coords.lat - 0.0075},${coords.lng + 0.015},${coords.lat + 0.0075}`
    : '';
  const mapSrc = coords
    ? `https://www.openstreetmap.org/export/embed.html?bbox=${mapBbox}&layer=mapnik&marker=${coords.lat},${coords.lng}`
    : '';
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
            backgroundImage: "image-set(url('/chat-container-bg.webp') type('image/webp'), url('/chat-container-bg.png') type('image/png'))",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        {isOwner && !locationEdit.editing && (
          <EditPencilButton onClick={locationEdit.startEdit} label="Edit location" />
        )}
        <div style={{ position: 'relative', zIndex: 1 }} className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          {locationEdit.editing ? (
            <div className="w-full max-w-xs flex flex-col items-center gap-2">
              <h2 className="text-lg font-semibold">Location</h2>
              <input
                type="text"
                value={locationEdit.draft.city}
                onChange={(e) => locationEdit.updateDraft({ ...locationEdit.draft, city: e.target.value })}
                placeholder="City"
                maxLength={80}
                autoFocus
                aria-label="City"
                className="w-full text-center rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              <input
                type="text"
                value={locationEdit.draft.region}
                onChange={(e) => locationEdit.updateDraft({ ...locationEdit.draft, region: e.target.value })}
                placeholder="Region or state (optional)"
                maxLength={80}
                aria-label="Region"
                className="w-full text-center rounded-xl border border-ink-200 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500/40"
              />
              <label className="mt-1 flex items-center gap-2 text-xs text-ink-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={locationEdit.draft.enabled}
                  onChange={(e) => locationEdit.updateDraft({ ...locationEdit.draft, enabled: e.target.checked })}
                  className="w-4 h-4 rounded border-ink-300 text-brand-500 focus:ring-brand-500/40"
                />
                Share this location on my destination
              </label>
              <p className="text-[11px] text-ink-400 max-w-xs">
                Enter your city or business location. Only what you type is shown — no coordinates or precise address.
              </p>
              <SaveCancelRow
                saving={locationEdit.saving}
                error={locationEdit.error}
                onCancel={locationEdit.cancelEdit}
                onSave={locationEdit.commit}
              />
            </div>
          ) : !enabled ? (
            isOwner ? (
              <p className="text-sm italic text-ink-400 max-w-xs">Enter your city or business location</p>
            ) : (
              <div className="text-sm text-ink-400">{owner.displayName} has not shared a location.</div>
            )
          ) : (
            <>
              <h2 className="text-lg font-semibold">Location</h2>
              {hasLocationText ? (
                <div className="text-sm text-ink-600">
                  {city}{city && region ? ', ' : ''}{region}
                </div>
              ) : isOwner ? (
                <p className="text-sm italic text-ink-400 max-w-xs">Enter your city or business location</p>
              ) : (
                <div className="text-sm text-ink-400">No location shared yet.</div>
              )}
              {showDirections && (
                preview ? (
                  // Preview mode: external links would open a new browser
                  // tab and escape the iPhone chassis. Render a visually
                  // identical button that swallows the click, matching
                  // the SocialIconRow pattern above.
                  <button
                    type="button"
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    Get directions
                  </button>
                ) : (
                  <a
                    href={directionsHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-ink-200 bg-white px-3 py-1 text-xs font-medium text-ink-700 hover:bg-ink-50"
                  >
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" />
                    </svg>
                    Get directions
                  </a>
                )
              )}
              {showMap && (
                <div className="w-full max-w-xs rounded-xl overflow-hidden border border-ink-200 bg-white">
                  <iframe
                    title={`Map of ${city || 'location'}`}
                    src={mapSrc}
                    width="100%"
                    height={160}
                    style={{ border: 0, display: 'block' }}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    aria-label={`City-level map showing ${directionsQuery || 'location'}`}
                  />
                  <div className="px-2 py-1 text-[10px] text-ink-400 text-right bg-ink-50/70">
                    © OpenStreetMap contributors
                  </div>
                </div>
              )}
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
// MenuPage — a chassis-contained overlay that opens when the burger menu's
// Account / Inbox / Claim / Packages link is tapped. On the live route it
// lazy-loads real visitor data via `/lib/menu/actions.ts` server actions
// (each action resolves the current visitor on the server; a client-
// supplied identifier would be ignored) and renders the existing
// `AccountClient`, `InboxClient`, `ClaimForm` or `PackagesBody` inside
// the chassis. On the landing-page preview chassis the server actions
// are skipped and a chassis-contained placeholder is shown instead so a
// marketing visitor's real identity is never pulled into the mock.
//
// Covers the iPhone chassis interior (absolute inset-0 z-40). A Back
// button closes the overlay; the surrounding `PersonalDestination`
// component hosts the browser-history integration so the hardware Back
// gesture also closes the overlay.
// ---------------------------------------------------------------------------
function MenuPage({
  which,
  owner,
  visitor,
  preview,
  onClose,
  onRequestClaim,
  onOpenMenuPage,
  onOpenTranslator,
  onAddToHomeScreen,
  onPreviewAlert,
  onOpenConversation,
  packagesSnapshot,
  inboxSnapshot,
}: {
  which: MenuPageWhich;
  owner: NexUser;
  visitor: NexUser;
  preview: boolean;
  /**
   * Pre-resolved Packages / Inbox snapshots, forwarded from
   * `PersonalDestination` so the preview chassis (which bans runtime
   * network calls) can still render the real Packages/Inbox body.
   * When set, the preview-body placeholder is bypassed for that
   * sub-page and `MenuPageLiveBody` is rendered with the snapshot
   * pre-seeded as its initial state.
   */
  packagesSnapshot?: Awaited<ReturnType<typeof loadMenuPackages>>;
  inboxSnapshot?: Awaited<ReturnType<typeof loadMenuInbox>>;
  onClose: () => void;
  /**
   * Fired when a guest taps the Claim CTA inside the Packages menu-page
   * so the overlay can transition to the Claim menu-page without
   * leaving the chassis.
   */
  onRequestClaim: () => void;
  /**
   * Root-menu callbacks (owner-authorised 2026-12-19 container
   * extension). The chassis-contained root menu invokes these when a
   * visitor taps an item, instead of opening the old 240px dropdown.
   */
  onOpenMenuPage: (which: MenuPageWhich) => void;
  onOpenTranslator: () => void;
  onAddToHomeScreen: () => void;
  onPreviewAlert: (title: string, body: string) => void;
  /**
   * Fired when the visitor taps an Inbox conversation row — see
   * Decision 10, Option Ia. The hosting component uses this to close
   * the overlay and switch the container back to its Chat tab.
   */
  onOpenConversation: () => void;
}) {
  const title = {
    menu: 'Menu',
    account: 'Account settings',
    inbox: 'Your inbox',
    claim: 'Claim your NEX ID',
    packages: 'Packages',
    'link-page-packages': 'Link Page plans',
    terms: 'Terms of Service',
    privacy: 'Privacy Policy',
    vault: 'NEX Vault',
  }[which];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      // Owner directive 2026-12-19 refinement: the menu must sit
      // inside the CHAT CONTAINER rim — not the iPhone chassis rim,
      // not the full body section. `inset-3` matches ChatView's `p-3`
      // gutter (line ~1291) so this overlay occupies the same rect as
      // the chat panel (line ~1292). `rounded-xl2 overflow-hidden
      // ring-1 ring-ink-200/60 bg-ink-50` mirrors the chat panel's
      // own rim styling; the backdrop <div> below paints the SAME
      // `/chat-container-bg.png` image used by ChatView, so opening
      // the menu swaps its content without changing the container's
      // original background.
      className={
        which === 'menu'
          ? 'absolute inset-0 z-40 flex flex-col overflow-hidden'
          : 'absolute inset-3 z-40 flex flex-col rounded-xl2 overflow-hidden ring-1 ring-ink-200/60 bg-ink-50'
      }
    >
      {/* Chat-container background layer — mirrors ChatView lines
          ~1307-1318 exactly so the menu reads as a panel of the same
          container, not a foreign white sheet pasted over it.
          Menu case: this layer is SKIPPED — the chassis-level wallpaper
          layer (added near the top-level chassis div) paints the
          NEX Directory artwork across the full chassis instead, so
          only one background image is ever drawn for the directory. */}
      {which !== 'menu' && (
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 0,
            backgroundImage: "image-set(url('/chat-container-bg.webp') type('image/webp'), url('/chat-container-bg.png') type('image/png'))",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
      )}
      {/* Vault renders with no chrome strip — owner directive
          2026-12-21 "remove this text and back arrow". The vault
          overlay handles its own close affordance (small ✕ top-right)
          so navigation is preserved without the title bar.
          Menu (NEX Directory) also skips the strip — the header's
          globe button toggles the directory open/closed, so no X is
          needed and tiles start higher in the chassis. */}
      {which !== 'vault' && which !== 'menu' && (
        <div className="relative z-10 flex items-center gap-2 px-3 py-2">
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
            {title}
          </div>
          <span className="w-9" aria-hidden="true" />
        </div>
      )}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto chat-scroll">
        {which === 'menu' ? (
          <DirectoryBody
            owner={owner}
            visitor={visitor}
            onOpenMenuPage={onOpenMenuPage}
            onOpenTranslator={onOpenTranslator}
            onAddToHomeScreen={onAddToHomeScreen}
            onPreviewAlert={onPreviewAlert}
          />
        ) : which === 'terms' ? (
          // Static legal text — identical on preview and live surfaces,
          // sourced from the same `TermsContent` module as `/app/terms`.
          // The outer menu shell already supplies the back button and
          // scrollable area; we keep the inner wrapper to apply the
          // same horizontal gutter used by every other menu-page body.
          <div className="px-5 py-5">
            <TermsContent />
          </div>
        ) : which === 'privacy' ? (
          // Static legal text — see `TermsContent` note above.
          <div className="px-5 py-5">
            <PrivacyContent />
          </div>
        ) : which === 'vault' ? (
          // NEX Vault — self-contained private-media surface. Owns its
          // own PIN / unlock / grid branching and talks only to
          // /api/vault/*. Rendered identically on preview + live
          // surfaces; server-side session check inside the routes
          // decides what data (if any) is returned.
          <VaultOverlay />
        ) : which === 'link-page-packages' ? (
          // Link-Page-specific packages container (owner directive
          // 2026-12-23). Reads the `link_page_*` SKUs from the universal
          // catalogue and renders them read-only — every tier is
          // `available: false` until the owner authorises Link Page
          // billing. Current tier defaults to 'free' per the Link Page
          // entitlement adapter.
          <LinkPagePackagesBody
            tier="free"
            isGuest={visitor.state === 'guest'}
            onRequestClaim={onRequestClaim}
          />
        ) : // Preview chassis: if a pre-resolved snapshot is available for
        // this sub-page, render the real live body with the snapshot
        // pre-seeded (no runtime network call). Otherwise fall back to
        // the chassis-contained placeholder for account/claim, where no
        // snapshot can be safely pre-resolved without identity edits.
        preview && !(
          (which === 'packages' && packagesSnapshot) ||
          (which === 'inbox' && inboxSnapshot)
        ) ? (
          <MenuPagePreviewBody which={which} />
        ) : (
          <MenuPageLiveBody
            which={which}
            onClose={onClose}
            onRequestClaim={onRequestClaim}
            onOpenConversation={onOpenConversation}
            initialPackages={packagesSnapshot}
            initialInbox={inboxSnapshot}
          />
        )}
      </div>
    </div>
  );
}

/**
 * Chassis-contained placeholder body for the landing-page preview
 * chassis. Deliberately does not touch server actions or real visitor
 * data — a marketing visitor's identity, inbox, or packages must not
 * leak into the public landing mock.
 */
function MenuPagePreviewBody({ which }: { which: MenuSubPageWhich }) {
  const copy = {
    account: {
      sub: 'Your preferences, identity and privacy controls',
      body: 'Your NEX ID, profile photo, display name, country, currency, online-visibility toggle and notification preferences live here on the real app.',
      cta: 'This is a preview — open the live app to edit your account.',
    },
    inbox: {
      sub: 'Every conversation you hold across NEX',
      body: 'All conversations with people you\u2019ve messaged — across every NEX destination — gather here. Threaded, searchable, with the same bubbles you see in chat.',
      cta: 'This is a preview — open the live app to see your inbox.',
    },
    claim: {
      sub: 'Keep your messages, contacts and NEX ID forever',
      body: 'Set a passkey, add an email or phone recovery, and upgrade from NEX Guest to a permanent identity. All your current conversations, contacts and basket come with you.',
      cta: 'This is a preview — open the live app to claim your ID.',
    },
    packages: {
      sub: 'Your plan and optional add-ons',
      body: 'Your current NEX package, the shop upgrade card for your billing market, the auto-translate add-on, and the Door Knocker tiers all live here on the real app.',
      cta: 'This is a preview — open the live app to review packages.',
    },
  }[which];

  return (
    <div className="px-5 py-5 flex flex-col items-center gap-4 text-center">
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
        {which === 'packages' && (
          <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7l9-4 9 4-9 4-9-4z" /><path d="M3 7v10l9 4V11" /><path d="M21 7v10l-9 4" />
          </svg>
        )}
      </div>
      <div>
        <p className="mt-1 text-xs text-ink-500">{copy.sub}</p>
      </div>
      <p className="text-sm text-ink-700 leading-relaxed max-w-[240px]">
        {copy.body}
      </p>
      <div className="mt-2 px-3 py-1.5 rounded-full bg-ink-50 border border-ink-100 text-[11px] text-ink-500">
        {copy.cta}
      </div>
    </div>
  );
}

/**
 * Live-route body. Lazy-loads real visitor data via the appropriate
 * server action on first render for the current `which`, then renders
 * the existing client component with that data.
 *
 * Security: every server action resolves its own visitor on the server
 * (see `/lib/menu/actions.ts`). No visitor-identifying payload is
 * passed from this client component to the server.
 */
function MenuPageLiveBody({
  which,
  onClose,
  onRequestClaim,
  onOpenConversation,
  initialPackages,
  initialInbox,
}: {
  which: MenuSubPageWhich;
  onClose: () => void;
  onRequestClaim: () => void;
  onOpenConversation: () => void;
  /**
   * Pre-resolved Packages/Inbox snapshots (owner directive 2026-12-22).
   * When the hosting component (landing's PhoneMock preview chassis)
   * has already resolved the snapshot server-side, it passes it here so
   * the useEffect below SKIPS the server-action round-trip. This keeps
   * the preview chassis's "no runtime network calls" doctrine intact
   * while still rendering the real Packages/Inbox experience inside
   * the container. On the live `/[slug]` route both props are omitted
   * and the server-action path runs exactly as before.
   */
  initialPackages?: Awaited<ReturnType<typeof loadMenuPackages>>;
  initialInbox?: Awaited<ReturnType<typeof loadMenuInbox>>;
}) {
  const [account, setAccount] = useState<Awaited<ReturnType<typeof loadMenuAccount>> | null>(null);
  const [inbox, setInbox] = useState<Awaited<ReturnType<typeof loadMenuInbox>> | null>(initialInbox ?? null);
  const [packages, setPackages] = useState<Awaited<ReturnType<typeof loadMenuPackages>> | null>(initialPackages ?? null);
  const [claimVisitor, setClaimVisitor] = useState<{ nexId: string; slug: string | null; state: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    setError(null);
    if (which === 'account' && !account) {
      startTransition(async () => {
        try {
          const data = await loadMenuAccount();
          if (!cancelled) setAccount(data);
        } catch (e) {
          if (!cancelled) setError((e as Error).message ?? 'load_failed');
        }
      });
    } else if (which === 'inbox' && !inbox) {
      startTransition(async () => {
        try {
          const data = await loadMenuInbox();
          if (!cancelled) setInbox(data);
        } catch (e) {
          if (!cancelled) setError((e as Error).message ?? 'load_failed');
        }
      });
    } else if (which === 'packages' && !packages) {
      startTransition(async () => {
        try {
          const data = await loadMenuPackages();
          if (!cancelled) setPackages(data);
        } catch (e) {
          if (!cancelled) setError((e as Error).message ?? 'load_failed');
        }
      });
    } else if (which === 'claim' && !claimVisitor) {
      // Reuse the account loader — it already returns the current
      // visitor's state (guest vs claimed) and the fields ClaimForm
      // / the already-claimed view need.
      startTransition(async () => {
        try {
          const data = await loadMenuAccount();
          if (!cancelled) {
            setClaimVisitor({
              nexId: data.user.nexId,
              slug: data.user.slug,
              state: data.user.state,
            });
          }
        } catch (e) {
          if (!cancelled) setError((e as Error).message ?? 'load_failed');
        }
      });
    }
    return () => { cancelled = true; };
  }, [which, account, inbox, packages, claimVisitor]);

  if (error) {
    return (
      <div className="px-5 py-8 text-sm text-off">
        Could not load: {error}
      </div>
    );
  }

  if (which === 'account') {
    if (!account) return <MenuPageSkeleton />;
    return (
      <div className="px-4 py-5">
        <AccountClient user={account.user} />
      </div>
    );
  }

  if (which === 'inbox') {
    if (!inbox) return <MenuPageSkeleton />;
    return (
      <InboxClient
        me={inbox.me}
        rows={inbox.rows}
        embedded
        onOpenConversation={onOpenConversation}
      />
    );
  }

  if (which === 'packages') {
    if (!packages) return <MenuPageSkeleton />;
    return (
      <PackagesBody
        me={packages.me}
        isGuest={packages.isGuest}
        entitlement={packages.entitlement}
        market={packages.market}
        packages={packages.packages}
        onRequestClaim={onRequestClaim}
        hideTitle
      />
    );
  }

  // which === 'claim'
  if (!claimVisitor) return <MenuPageSkeleton />;
  if (claimVisitor.state === 'guest') {
    return (
      <div className="px-4 py-5">
        <section className="rounded-2xl border border-ink-100 bg-ink-50 p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">You are currently</div>
          <div className="font-mono mt-1">{claimVisitor.nexId}</div>
          <div className="text-xs text-ink-400 mt-1">NEX Guest — automatic, no registration</div>
        </section>
        <section className="mt-5">
          <h2 className="text-lg font-bold text-ink-700">Claim your NEX ID</h2>
          <p className="text-sm text-ink-400 mt-1">
            Secure your identity, keep your conversations, and access them from any device.
          </p>
          <ClaimForm
            termsVersion={TERMS_VERSION}
            privacyVersion={PRIVACY_VERSION}
            onClose={onClose}
          />
        </section>
      </div>
    );
  }
  return (
    <div className="px-4 py-5">
      <section className="rounded-2xl border border-ink-100 bg-ink-50 p-4 text-sm">
        <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Already claimed</div>
        <div className="font-mono mt-1">{claimVisitor.nexId}</div>
        {claimVisitor.slug && <div className="text-xs text-ink-400 mt-1">{claimVisitor.slug}</div>}
      </section>
    </div>
  );
}

function MenuPageSkeleton() {
  return (
    <div className="px-5 py-8 flex flex-col gap-3" aria-busy="true" aria-live="polite">
      <div className="h-5 w-40 rounded bg-ink-100 animate-pulse" />
      <div className="h-24 w-full rounded-xl bg-ink-100 animate-pulse" />
      <div className="h-24 w-full rounded-xl bg-ink-100 animate-pulse" />
    </div>
  );
}

/**
 * Landscape menu row — icon on the left in a tinted 40x40 square, label
 * fills the remaining row, optional trailing badge (e.g. translator
 * "On" pill). If `href` is supplied the row renders as an anchor so
 * right-click / middle-click / bookmark still work, but left-click is
 * intercepted and routed through `onClick` to the in-container overlay
 * handler. Design update 2026-12-19 per owner: "nice buttons links
 * landscape with icon on left side".
 */
function MenuRow({
  label,
  icon,
  onClick,
  href,
  accent,
  trailing,
}: {
  label: string;
  icon: React.ReactNode;
  onClick: () => void;
  href?: string;
  accent?: boolean;
  trailing?: React.ReactNode;
}) {
  const body = (
    <div
      className={`flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-ink-50 active:bg-ink-100 transition-colors ${
        accent ? 'text-brand-600' : 'text-ink-800'
      }`}
    >
      {/* Owner directive 2026-12-19: icon container colour must match
          the shop-cart badge on contact cards (ContactsDrawer.tsx:638,
          `bg-brand-500/10 text-brand-600`) — same brand tint on both
          accent and non-accent rows. Accent rows keep their font-weight
          + label-colour distinction on the label span below. */}
      <span className="flex-none w-10 h-10 rounded-xl grid place-items-center bg-brand-500/10 text-brand-600">
        {icon}
      </span>
      <span className={`flex-1 text-sm ${accent ? 'font-semibold' : 'font-medium'}`}>
        {label}
      </span>
      {trailing && <span className="flex-none">{trailing}</span>}
    </div>
  );
  if (href) {
    return (
      <a
        href={href}
        onClick={(e) => {
          e.preventDefault();
          onClick();
        }}
        className="block"
      >
        {body}
      </a>
    );
  }
  return (
    <button type="button" onClick={onClick} className="w-full text-left block">
      {body}
    </button>
  );
}

/**
 * DirectoryBody — two-level navigation body for the `which === 'menu'`
 * case of the chassis-contained MenuPage (owner directive 2026-12-22,
 * Nav Stage 2).
 *
 * Level 1 is the compact NexDirectory icon grid. Level 2 is the
 * CategoryContainer for the tapped category. All taps route through
 * the existing MenuPage callbacks (`onOpenMenuPage` for overlay
 * targets, `router.push` for routes, `onOpenTranslator` /
 * `onAddToHomeScreen` / inline share for actions) so no new navigation
 * surface is introduced — this is a visual swap of BurgerMenu's single
 * row list for the directory's two-level flow.
 *
 * `BurgerMenu` is retained below as the historic row list for reference
 * and for any future A/B — nothing currently renders it, so removing
 * it later is safe once the owner signs off on the directory flow.
 */
function DirectoryBody({
  owner,
  visitor,
  onOpenMenuPage,
  onOpenTranslator,
  onAddToHomeScreen,
  onPreviewAlert,
}: {
  owner: NexUser;
  visitor: NexUser;
  onOpenMenuPage: (which: MenuPageWhich) => void;
  onOpenTranslator: () => void;
  onAddToHomeScreen: () => void;
  onPreviewAlert: (title: string, body: string) => void;
}) {
  const [openCategory, setOpenCategory] = useState<DirectoryCategoryId | null>(null);
  const [translatorActive] = useTranslatorActive();
  const router = useRouter();

  // Honest entitlement predicate:
  //  - 'claimed' is a visible visitor state — anything other than
  //    'guest' means the visitor has claimed/signed-in.
  //  - 'vault' currently matches the pre-existing BurgerMenu behaviour
  //    (always visible). Tightening this to an entitlement-aware check
  //    is a follow-up — the data model already supports it.
  const has = (cap: DirectoryCapability): boolean => {
    if (cap === 'claimed') return visitor.state !== 'guest';
    if (cap === 'vault') return true;
    return true;
  };

  function openCategoryTarget(id: DirectoryCategoryId) {
    setOpenCategory(id);
  }

  function openRoute(href: string) {
    // Soft client-side navigation keeps the shared (chassis) PhoneFrame
    // layout mounted across the transition, so the user never sees the
    // iPhone frame tear down and remount (owner directive 2026-12-29).
    // Server components for the target route still run — router.push
    // triggers them like any App-Router navigation.
    router.push(href);
  }

  function openOverlay(which: Parameters<typeof onOpenMenuPage>[0]) {
    onOpenMenuPage(which);
  }

  async function copyShare() {
    const url = `${window.location.origin}/${owner.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      onPreviewAlert('Link copied', url);
    } catch {
      onPreviewAlert('Share link', url);
    }
  }

  function onAction(action: 'open-translator' | 'add-to-home' | 'copy-share') {
    switch (action) {
      case 'open-translator': return onOpenTranslator();
      case 'add-to-home':     return onAddToHomeScreen();
      case 'copy-share':      return copyShare();
    }
  }

  // Tiny trailing badge for the translator row — mirrors BurgerMenu's
  // "On" pill so the directory keeps feature parity with the old list.
  function trailingFor(subId: string) {
    if (subId === 'translator-toggle' && translatorActive) {
      return (
        <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-600 bg-brand-500/10 border border-brand-500/20 rounded-full px-1.5 py-0.5">
          On
        </span>
      );
    }
    return null;
  }

  if (openCategory) {
    const category = getDirectoryCategory(openCategory);
    if (category) {
      return (
        <CategoryContainer
          category={category}
          onBack={() => setOpenCategory(null)}
          onOpenRoute={openRoute}
          onOpenOverlay={openOverlay}
          onAction={onAction}
          trailingFor={trailingFor}
        />
      );
    }
  }

  return (
    <NexDirectory
      has={has}
      onOpenCategory={openCategoryTarget}
    />
  );
}

function BurgerMenu({
  owner,
  visitor,
  onAddToHomeScreen,
  onOpenTranslator,
  onOpenMenuPage,
  onPreviewAlert,
}: {
  owner: NexUser;
  visitor: NexUser;
  onAddToHomeScreen: () => void;
  onOpenTranslator: () => void;
  /**
   * In-container menu-page opener (owner-authorised 2026-12-19). The
   * burger items for Account / Inbox / Claim / Packages all route
   * through this callback instead of navigating to the standalone
   * routes — the hosting `PersonalDestination` displays the matching
   * content inside a chassis-contained MenuPage overlay. The standalone
   * routes (/me, /inbox, /claim, /packages) remain reachable via deep
   * links, bookmarks and the LandingNav Sign In link.
   */
  onOpenMenuPage: (which: MenuPageWhich) => void;
  /**
   * Container-contained notice callback. Replaces browser alert()
   * on both preview AND live paths — native OS dialogs escape the
   * app container and violate the owner directive that menu actions
   * stay inside the existing container. The host renders a
   * chassis-contained info card anchored to its `relative
   * overflow-hidden` root; the geometric verifier proves it stays
   * inside the container bounds.
   */
  onPreviewAlert: (title: string, body: string) => void;
}) {
  const [translatorActive] = useTranslatorActive();
  const router = useRouter();
  // Computed at click-time so this never participates in SSR/hydration.
  function getShareUrl() {
    return `${window.location.origin}/${owner.slug}`;
  }
  async function copyShare() {
    const url = getShareUrl();
    try {
      await navigator.clipboard.writeText(url);
      onPreviewAlert('Link copied', url);
    } catch {
      onPreviewAlert('Share link', url);
    }
  }
  return (
    /*
     * Root menu list — renders as the body of the chassis-contained
     * MenuPage overlay when `which === 'menu'`. No absolute positioning,
     * no own header: the enclosing MenuPage back-bar provides the title
     * strip + close control, and the chassis clipping is already handled
     * by the dialog wrapper.
     *
     * Items for Account / Packages / Inbox / Claim replace the current
     * MenuPage with the chosen destination (owner default "Replace
     * overlay", 2026-12-19). Translator / Share / Add to home / Sign
     * out trigger their action inline and either stay in the menu or
     * close the overlay depending on handler semantics.
     *
     * Shop stats row removed per owner strict directive 2026-12-20:
     * "Remove it from the visible burger menu until the actual feature
     * exists. Do not expose a placeholder as a working destination."
     * The /shop/stats direct route is left untouched.
     */
    /*
     * Landscape row buttons — icon on the left, label on the right,
     * comfortable phone-friendly hit area (owner design update
     * 2026-12-19). Each row is a full-width flex container; icons sit
     * in a tinted 40x40 rounded-square so the list reads like a real
     * mobile app menu, not a plain link list.
     *
     * The `href`s are kept for right-click / middle-click / bookmark;
     * the overlay intercept lives in each row's onClick.
     */
    <div className="px-3 py-2 flex flex-col gap-2">
      <MenuRow
        label="Account settings"
        href="/me"
        onClick={() => onOpenMenuPage('account')}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="8" r="4" />
            <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
          </svg>
        )}
      />
      <MenuRow
        label="Packages"
        href="/packages"
        onClick={() => onOpenMenuPage('packages')}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7l9-4 9 4-9 4-9-4z" />
            <path d="M3 7v10l9 4V11" />
            <path d="M21 7v10l-9 4" />
          </svg>
        )}
      />
      <MenuRow
        label="NEX Vault"
        onClick={() => onOpenMenuPage('vault')}
        icon={(
          // Lock-on-folder — distinguishes the Vault from a plain
          // folder/shield and signals "private + locked" at a glance.
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
            <rect x="10" y="12" width="4" height="4" rx="0.5" />
            <path d="M12 9v3" />
          </svg>
        )}
      />
      {/*
        Add a product — Stage-1 decision D11 (owner-sealed 2026-12-22).
        Entry point for the ported product-create flow. Routes to the
        in-chassis category picker; the composed editor lives at
        `/me/shop/new/[dept]/[cat]`. This row is NOT an overlay — the
        destination is a full Next page under the same shop workspace.
      */}
      <MenuRow
        label="Add a product"
        href="/me/shop/new/category"
        onClick={() => {
          router.push('/me/shop/new/category');
        }}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M21 8l-9 4-9-4" />
            <path d="M21 8v8a2 2 0 0 1-1 1.73l-7 4a2 2 0 0 1-2 0l-7-4A2 2 0 0 1 3 16V8" />
            <path d="M21 8L12 3 3 8" />
            <path d="M12 12v9" />
            <path d="M15 17h6" />
          </svg>
        )}
      />
      {/*
        NEX Link Page — top-level entry (owner directive 2026-12-22).
        A link-in-bio product with its own public URL at /link/[slug].
        Deliberately NOT buried under Shop or Settings: the editor is a
        distinct destination (`/me/link-page`) and must be reachable in
        one tap from the hamburger. Uses full navigation rather than an
        in-chassis overlay because the editor pane is dense enough to
        benefit from its own route.
      */}
      <MenuRow
        label="NEX Link Page"
        href="/me/link-page"
        onClick={() => {
          router.push('/me/link-page');
        }}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M10 13a5 5 0 0 0 7.07 0l3-3a5 5 0 0 0-7.07-7.07l-1 1" />
            <path d="M14 11a5 5 0 0 0-7.07 0l-3 3a5 5 0 0 0 7.07 7.07l1-1" />
          </svg>
        )}
      />
      <MenuRow
        label="Auto translate"
        onClick={onOpenTranslator}
        trailing={translatorActive && (
          <span className="text-[10px] font-semibold uppercase tracking-wide text-brand-600 bg-brand-500/10 border border-brand-500/20 rounded-full px-1.5 py-0.5">
            On
          </span>
        )}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M2 12h20" />
            <path d="M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
          </svg>
        )}
      />
      <MenuRow
        label="Share this NEX link"
        onClick={copyShare}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="18" cy="5" r="3" />
            <circle cx="6" cy="12" r="3" />
            <circle cx="18" cy="19" r="3" />
            <line x1="8.59" y1="13.51" x2="15.42" y2="17.49" />
            <line x1="15.41" y1="6.51" x2="8.59" y2="10.49" />
          </svg>
        )}
      />
      <MenuRow
        label="Add to home screen"
        onClick={onAddToHomeScreen}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="5" y="2" width="14" height="20" rx="2" ry="2" />
            <line x1="12" y1="18" x2="12" y2="18" />
            <path d="M9 10h6M12 7v6" />
          </svg>
        )}
      />
      <MenuRow
        label="Your inbox"
        href="/inbox"
        onClick={() => onOpenMenuPage('inbox')}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M22 12h-6l-2 3h-4l-2-3H2" />
            <path d="M5.45 5.11L2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z" />
          </svg>
        )}
      />
      {visitor.state === 'guest' && (
        <MenuRow
          label="Claim my NEX ID"
          href="/claim"
          onClick={() => onOpenMenuPage('claim')}
          accent
          icon={(
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              <path d="M9 12l2 2 4-4" />
            </svg>
          )}
        />
      )}
      {/*
       * Terms + Privacy — moved out of the NEX header strip and into the
       * burger menu (owner directive 2026-12-19). Content for both lives
       * in `src/components/legal/{TermsContent,PrivacyContent}.tsx` and
       * is rendered inside the chassis-contained MenuPage overlay, so
       * tapping either row never leaves the NEX container.
       *
       * The `href` is retained purely so that right-click / middle-click
       * / bookmark on desktop still hit the standalone `/terms` and
       * `/privacy` pages — identical content, same source module. The
       * normal left-click flow is intercepted by MenuRow and routed
       * through `onOpenMenuPage`.
       */}
      <MenuRow
        label="Terms"
        href="/terms"
        onClick={() => onOpenMenuPage('terms')}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
            <line x1="8" y1="13" x2="16" y2="13" />
            <line x1="8" y1="17" x2="16" y2="17" />
          </svg>
        )}
      />
      <MenuRow
        label="Privacy"
        href="/privacy"
        onClick={() => onOpenMenuPage('privacy')}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          </svg>
        )}
      />
      {/*
       * Footer — three honest labels (owner-sealed):
       *   1. Which NEX destination is being viewed.
       *   2. The current user's own NEX ID.
       *   3. Sign-out: intentionally wired to a lightweight placeholder
       *      until the sign-back-in design is approved, so we never
       *      silently clear cookies / IndexedDB.
       */}
      <div className="px-2 pt-3 pb-0.5 text-[11px] text-ink-400">
        Viewing: <span className="font-mono text-ink-600">{owner.nexId}</span>
      </div>
      <div className="px-2 pb-2 text-[11px] text-ink-400">
        Your NEX ID: <span className="font-mono text-ink-600">{visitor.nexId}</span>
      </div>
      <MenuRow
        label="Sign out"
        onClick={() => {
          const title = 'Sign out is being finalised';
          const body =
            'The sign-back-in flow needs to work without exposing another ' +
            'user\u2019s details on a shared device. Until that design is ' +
            'approved, use "Account settings" to manage your identity.';
          onPreviewAlert(title, body);
        }}
        icon={(
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {/* Door with an arrow stepping out — standard sign-out glyph. */}
            <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
            <polyline points="16 17 21 12 16 7" />
            <line x1="21" y1="12" x2="9" y2="12" />
          </svg>
        )}
      />
    </div>
  );
}
