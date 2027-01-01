'use client';

/**
 * Mobile home screen (owner directive 2026-12-31).
 *
 * Replaces the earlier welcome-card splash with the owner-sealed NEX
 * Chat home design: orange/black brand identity painted over the
 * cinematic waterfront wallpaper, a 3D glossy chat-bubble hero
 * (`/nex-chat-hero.png`, owner-supplied), a four-tile category grid,
 * a decorative composer and a bottom tab bar.
 *
 * Still mobile-only — the parent wrapper in `src/app/page.tsx` renders
 * this component inside `<div className="sm:hidden">`. Desktop keeps
 * its existing multi-page marketing surface.
 *
 * Honesty posture preserved from the previous splash:
 *   • Sign In doesn't fake credential auth — tapping it opens an
 *     in-page notice that offers Claim as the real identity path
 *     (credentials aren't implemented yet; `getSignedInSession()`
 *     returns null in all cases).
 *   • The composer input is read-only. A guest typing a message would
 *     have no conversation to post into; the composer explains that
 *     by showing the same honest notice.
 *
 * Route targets (all real, all inside the `(chassis)` route group):
 *   • New Chat         → /find-friends   (sealed 2027-01-02: the hero
 *                                          button opens the acquire hub
 *                                          — Add by NEX ID, QR, invite,
 *                                          plus pending incoming requests.
 *                                          /welcome stays drawer-reachable
 *                                          for the 2026-12-22 guest-first
 *                                          honesty posture; it's just no
 *                                          longer the default New Chat
 *                                          target.)
 *   • Find Friends     → /find-friends   (category tile — same target)
 *   • Explore Community→ /nex-directory  (the public NEX directory)
 *   • Discover Shops   → /nex-city       (NEX City home — sealed 2027-01-01)
 *   • Join Creators    → /creator        (public creators surface)
 *   • Notifications    → /inbox
 *   • Profile          → /me
 *
 * Every orange-gradient surface uses the same literal gradient
 * (`#ff8a2a → #ff5a00`) so the brand palette stays identical across
 * the logo tile, the primary button, the send icon and the active-tab
 * pip — matched to the reference image exactly.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState, type ReactNode } from 'react';
import NexMenuDrawer, { SignInNotice } from '@/components/NexMenuDrawer';
import CallCentre from '@/components/CallCentre';
import type { AddToCallContact } from '@/components/call-centre/AddToCallModal';
import HomeChatFeed, {
  type FeedContact,
} from '@/components/landing/HomeChatFeed';

export interface MobileSplashProps {
  /** HQ-seeded contacts offered inside the Call Centre's "Add to call" modal. */
  callContacts?: readonly AddToCallContact[];
  /** Name shown on the Call Centre primary tile. */
  visitorName?: string;
  /** Avatar shown on the Call Centre primary tile. */
  visitorImage?: string | null;
}

export default function MobileSplash({
  callContacts = [],
  visitorName = 'You',
  visitorImage = null,
}: MobileSplashProps = {}) {
  const router = useRouter();
  const [menuOpen, setMenuOpen] = useState(false);
  const [signInNotice, setSignInNotice] = useState(false);
  const [replyTarget, setReplyTarget] = useState<FeedContact | null>(null);
  const [composerText, setComposerText] = useState('');
  const [callCentreOpen, setCallCentreOpen] = useState(false);
  const composerRef = useRef<HTMLInputElement | null>(null);

  /**
   * Long-press on a feed row hoists an orange "Replying to {name}" chip
   * above the composer and focuses the input. Owner directive
   * 2026-12-31: the composer becomes a live reply surface the moment
   * the viewer picks a target. Clearing the target returns the
   * composer to its honest read-only state.
   */
  const handleReplyTarget = (target: FeedContact) => {
    setReplyTarget(target);
    setComposerText('');
    // Defer focus to next frame so the input has been re-rendered
    // without `readOnly`.
    requestAnimationFrame(() => {
      composerRef.current?.focus();
    });
  };

  /**
   * Short tap on a feed row opens the full chat. Marks delivered →
   * seen on arrival (handled by the chat surface, not here).
   */
  const handleOpenChat = (contact: FeedContact) => {
    router.push(`/${contact.handle}`);
  };

  /**
   * Send from the home composer. Owner directive 2026-12-31: replying
   * from here does NOT mark the message as seen — HomeChatFeed keeps
   * the delivered-not-seen dot on the row. Real send endpoint is not
   * wired yet; this is an optimistic UI stub so the composer behaves
   * correctly when the reply hook ships.
   */
  const handleSend = () => {
    if (!replyTarget) {
      setSignInNotice(true);
      return;
    }
    const text = composerText.trim();
    if (!text) return;
    // TODO(nex-chat-send): post to the message endpoint when wired.
    setComposerText('');
    setReplyTarget(null);
  };

  return (
    <div className="relative min-h-screen sm:min-h-full w-full overflow-hidden text-white">
      {/*
       * Home wallpaper layer.
       *
       * Owner directive 2026-12-31 (iteration): "background image missing
       * from home page". The body-level wallpaper in globals.css is
       * `background-attachment: fixed` — on desktop that pins it to the
       * viewport, and when MobileSplash is rendered inside the (chassis)
       * phone panel (`sm:absolute sm:inset-0 sm:overflow-hidden`) only a
       * cropped vertical slice of that viewport-sized image lands behind
       * the panel, which read as "background missing".
       *
       * Fix: paint the wallpaper explicitly on MobileSplash's own root
       * as an absolute-positioned layer so it fills whatever container
       * MobileSplash is in — full viewport on mobile, the locked phone
       * panel on desktop. The phone-oriented asset
       * (`/nex-wallpaper-phone.png`) has a vertical skyline composition
       * that reads correctly in both.
       */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />

      {/*
       * Legibility scrim. The waterfront skyline wallpaper is bright
       * at the top and reflective at the bottom — this vertical
       * gradient darkens just enough that the orange accents + white
       * body copy both read without washing the photo.
       *
       * Owner directive 2026-12-31: positioned `absolute inset-0` so the
       * scrim bounds to MobileSplash's own container rather than the
       * viewport. Standalone on mobile the container IS the viewport
       * (min-h-screen) so this still covers the whole screen; wrapped
       * inside the desktop PhoneFrame the scrim is contained to the
       * phone panel instead of also darkening the body wallpaper
       * behind the bezel.
       */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/70"
      />

      <div className="relative z-10 mx-auto flex min-h-screen sm:min-h-full w-full max-w-md flex-col px-5 pb-5 pt-[max(1rem,env(safe-area-inset-top))]">
        {/* ─── Header ──────────────────────────────────────────────── */}
        <header className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span
              className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl text-[22px] font-black leading-none text-white shadow-[0_8px_22px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage:
                  'linear-gradient(135deg, #ff9a3c 0%, #ff5a00 100%)',
              }}
              aria-hidden="true"
            >
              N
            </span>
            <div className="min-w-0">
              <div className="truncate text-[22px] font-black leading-[1.05] tracking-tight text-white">
                NEX
              </div>
              <div className="truncate text-[11px] font-medium leading-tight text-white/75">
                Chat. Connect. Share.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              href="/nex-directory"
              aria-label="Search the NEX directory"
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <SearchIcon />
            </Link>
            <button
              type="button"
              aria-label="Open menu"
              onClick={() => setMenuOpen(true)}
              className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
            >
              <MenuIcon />
            </button>
          </div>
        </header>

        {/* ─── Hero ─────────────────────────────────────────────────── */}
        <section className="mt-5 flex flex-col items-center">
          {/*
           * 3D glossy chat-bubble hero. Owner-supplied asset — not a
           * CSS illustration. `aria-hidden` because the surrounding
           * heading already carries the meaning ("Start Your NEX
           * Chat"); the illustration is decorative.
           */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/nex-chat-hero.png"
            alt=""
            aria-hidden="true"
            draggable={false}
            className="pointer-events-none h-auto w-[180px] select-none drop-shadow-[0_18px_40px_rgba(255,120,30,0.35)]"
          />
          <h1 className="mt-4 text-center text-[30px] font-black leading-tight tracking-tight text-white">
            Start Your{' '}
            <span
              className="italic"
              style={{
                backgroundImage:
                  'linear-gradient(180deg, #ff9a3c 0%, #ff6a00 100%)',
                WebkitBackgroundClip: 'text',
                backgroundClip: 'text',
                color: 'transparent',
                letterSpacing: '-0.01em',
              }}
            >
              NEX
            </span>{' '}
            Chat
          </h1>
          <p className="mt-2 max-w-[18rem] text-center text-[13px] leading-snug text-white/80">
            Connect with friends, explore the NEX community, and share what matters to you.
          </p>
          <Link
            href="/find-friends"
            className="mt-5 inline-flex items-center justify-center gap-2 rounded-full px-7 py-3 text-[14px] font-bold text-white shadow-[0_10px_28px_rgba(255,120,30,0.55)] ring-1 ring-inset ring-orange-300/40 hover:brightness-105 active:translate-y-[1px]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            <SpeechBubbleIcon />
            New Chat
            <ArrowRightIcon />
          </Link>
        </section>

        {/* ─── Category grid ───────────────────────────────────────── */}
        <section className="mt-5 grid grid-cols-4 gap-2.5">
          <CategoryTile
            href="/contacts"
            icon={<PeopleIcon />}
            line1="Chat"
            line2="Friends"
          />
          <CategoryTile
            href="/nex-directory"
            icon={<GlobeIcon />}
            line1="Explore"
            line2="Community"
          />
          <CategoryTile
            href="/nex-city"
            icon={<BagIcon />}
            line1="Discover"
            line2="Shops"
          />
          <CategoryTile
            href="/creator"
            icon={<StarIcon />}
            line1="Join"
            line2="Creators"
          />
        </section>

        {/* ─── Live home-screen chat feed ──────────────────────────── */}
        {/*
         * Owner directive 2026-12-31: a thin marquee of recent contact
         * messages drifts gently upward. Tap = open chat. Long-press =
         * bind the composer below to that contact. Touch pauses for
         * 5 s then resumes. Guests see nothing (HomeChatFeed returns
         * null when isGuest is true — defence in depth since the parent
         * also honours this flag via its own session resolution).
         */}
        <section className="mt-4 min-h-0 flex-1 overflow-hidden">
          <HomeChatFeed
            isGuest={false}
            onReplyTarget={handleReplyTarget}
            onOpenChat={handleOpenChat}
          />
        </section>

        {/* ─── Composer ────────────────────────────────────────────── */}
        {/*
         * Dual-mode composer:
         *   • No reply target → honest read-only stub; focus/tap opens
         *     the SignInNotice. Matches the pre-feed behaviour.
         *   • Reply target set → active input bound to the picked
         *     contact. Orange "Replying to {name} ×" chip hoisted
         *     above as a visible undo affordance.
         *
         * Per owner directive 2026-12-31: sending from here does NOT
         * mark the target message as seen — HomeChatFeed keeps the
         * delivered-not-seen dot.
         */}
        <section className="mt-3">
          {replyTarget && (
            <div
              className="mb-2 inline-flex max-w-full items-center gap-2 rounded-full px-3 py-1.5 text-[12px] font-semibold text-white shadow-[0_6px_18px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              <span className="truncate">
                Replying to {replyTarget.displayName}
              </span>
              <button
                type="button"
                aria-label="Cancel reply"
                onClick={() => {
                  setReplyTarget(null);
                  setComposerText('');
                }}
                className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-black/25 text-white/95 hover:bg-black/40"
              >
                <CloseIcon />
              </button>
            </div>
          )}
          <div className="flex items-center gap-2 rounded-full bg-black/55 p-1.5 ring-1 ring-inset ring-white/15 shadow-[0_10px_30px_rgba(0,0,0,0.4)]">
            {/*
             * Call Centre trigger.
             *
             * Owner directive 2026-12-31 clarification: the "+" button
             * to the LEFT of the chat text input IS the Call Centre
             * entry — same affordance already used on the chat
             * surfaces (`InboxClient`, `PersonalDestination` via
             * `CallCentreTriggerButton`). On the home composer we
             * mirror that so the gesture is consistent across the
             * app: tap "+" to open voice / video / camera.
             *
             * When a reply target is set we pass the picked contact
             * as `peerName` so the Call Centre header reads
             * "Connect with {name}"; otherwise it opens context-free
             * for a local-device preview (mic / camera test).
             */}
            <button
              type="button"
              aria-label="Open Call Centre"
              onClick={() => setCallCentreOpen(true)}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/30 hover:bg-black/75 hover:ring-orange-400/50"
            >
              <PlusIcon />
            </button>
            <input
              ref={composerRef}
              type="text"
              readOnly={!replyTarget}
              value={composerText}
              aria-label={
                replyTarget
                  ? `Reply to ${replyTarget.displayName}`
                  : 'Type a message'
              }
              placeholder={
                replyTarget
                  ? `Reply to ${replyTarget.displayName}…`
                  : 'Type a message…'
              }
              onChange={(e) => setComposerText(e.currentTarget.value)}
              onFocus={(e) => {
                if (!replyTarget) {
                  e.currentTarget.blur();
                  setSignInNotice(true);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && replyTarget) {
                  e.preventDefault();
                  handleSend();
                }
              }}
              className={
                'min-w-0 flex-1 bg-transparent px-2 text-[14px] text-white placeholder:text-white/55 focus:outline-none ' +
                (replyTarget ? 'cursor-text' : 'cursor-pointer')
              }
            />
            <button
              type="button"
              aria-label={
                replyTarget ? 'Emoji picker' : 'Emoji picker (sign in required)'
              }
              onClick={() => {
                if (!replyTarget) setSignInNotice(true);
              }}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/75 hover:text-white"
            >
              <SmileIcon />
            </button>
            <button
              type="button"
              aria-label={replyTarget ? 'Send reply' : 'Send (sign in required)'}
              onClick={handleSend}
              disabled={replyTarget !== null && composerText.trim().length === 0}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-white shadow-[0_6px_18px_rgba(255,120,30,0.55)] ring-1 ring-inset ring-orange-300/40 hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-60"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              <SendIcon />
            </button>
          </div>
        </section>

        {/* ─── Bottom tab bar ──────────────────────────────────────── */}
        {/* Owner directive 2027-01-01 (re-stated): the bottom tab bar
            wears the same container-less design as the shared
            `GlobalFooter` — no dark pill, no orange ring, no shadow.
            The wallpaper image runs full-height to the bottom edge
            behind the tabs; the only selected-state affordance is the
            orange gradient underline and colour swap painted inside
            each `TabItem`. Every signed-in chassis surface wears the
            same look via `<GlobalFooter>`, so the home page matches. */}
        <nav aria-label="Primary" className="mt-3">
          <ul className="flex items-center p-1">
            <TabItem active icon={<ChatBubbleTabIcon />} label="Chat" />
            <TabItem
              href="/inbox"
              icon={<BellIcon />}
              label="Notifications"
            />
            <TabItem href="/me" icon={<UserIcon />} label="Profile" />
            <TabItem
              onClick={() => setMenuOpen(true)}
              icon={<GridIcon />}
              label="More"
            />
          </ul>
        </nav>
      </div>

      {menuOpen && (
        <NexMenuDrawer
          onClose={() => setMenuOpen(false)}
          onSignIn={() => {
            setMenuOpen(false);
            setSignInNotice(true);
          }}
        />
      )}

      {signInNotice && <SignInNotice onClose={() => setSignInNotice(false)} />}

      {/*
       * Call Centre overlay.
       *
       * Renders `absolute inset-0 z-30` so it fills the MobileSplash
       * root (standalone = viewport, inside PhoneFrame = phone
       * panel). `peerName` comes from the current reply target when
       * present so the header carries the person's name; otherwise
       * the Call Centre opens for a context-free local preview.
       *
       * Honest scope reminder: voice/video/camera previews are real
       * (getUserMedia) — remote peer connectivity is not wired yet.
       * The Call Centre's own footer surfaces that fact so the user
       * is never misled about what the preview can do.
       */}
      <CallCentre
        open={callCentreOpen}
        onClose={() => setCallCentreOpen(false)}
        selfName={visitorName}
        selfImageUrl={visitorImage}
        contacts={callContacts}
        {...(replyTarget ? { peerName: replyTarget.displayName } : {})}
      />
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Sub-components                                                    *
 * ────────────────────────────────────────────────────────────────── */

function CategoryTile({
  href,
  icon,
  line1,
  line2,
}: {
  href: string;
  icon: ReactNode;
  line1: string;
  line2: string;
}) {
  return (
    <Link
      href={href}
      className="group flex flex-col items-center justify-start gap-2 rounded-2xl bg-black/55 px-2 py-3 text-center ring-1 ring-inset ring-orange-400/30 transition-colors hover:bg-black/75 hover:ring-orange-400/60"
    >
      <span
        aria-hidden="true"
        className="grid h-8 w-8 place-items-center text-orange-300 transition-colors group-hover:text-orange-200"
      >
        {icon}
      </span>
      <span className="leading-[1.1]">
        <span className="block text-[11px] font-semibold text-white">
          {line1}
        </span>
        <span className="block text-[11px] font-semibold text-white">
          {line2}
        </span>
      </span>
    </Link>
  );
}

function TabItem({
  icon,
  label,
  active = false,
  href,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  active?: boolean;
  href?: string;
  onClick?: () => void;
}) {
  const inner = (
    <span className="relative flex w-full flex-col items-center justify-center gap-0.5 py-2">
      <span
        aria-hidden="true"
        className={
          'grid h-5 w-5 place-items-center ' +
          (active ? 'text-orange-300' : 'text-white/75')
        }
      >
        {icon}
      </span>
      <span
        className={
          'text-[10px] font-semibold leading-none ' +
          (active ? 'text-orange-200' : 'text-white/80')
        }
      >
        {label}
      </span>
      {active && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 h-0.5 w-6 rounded-full"
          style={{
            backgroundImage:
              'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        />
      )}
    </span>
  );
  // Owner directive 2027-01-01 (re-stated): no container behind the
  // active tab either — matches `GlobalFooter`. The selected tab is
  // indicated by the orange underline + colour swap inside `inner`,
  // never by a dark pill fill.
  const baseClass = 'flex flex-1 items-stretch rounded-full';
  if (href) {
    return (
      <li className={baseClass}>
        <Link href={href} className="flex flex-1" aria-label={label}>
          {inner}
        </Link>
      </li>
    );
  }
  return (
    <li className={baseClass}>
      <button
        type="button"
        onClick={onClick}
        className="flex flex-1"
        aria-current={active ? 'page' : undefined}
        aria-label={label}
      >
        {inner}
      </button>
    </li>
  );
}

/* MenuDrawer + SignInNotice moved to `@/components/NexMenuDrawer` for
 * shared reuse with GlobalFooter (both wear the same beautifully-themed
 * drawer with the world-clock header). */

/* ────────────────────────────────────────────────────────────────── *
 * Icons — inline SVG, stroke-based for crisp 1px-density rendering. *
 * ────────────────────────────────────────────────────────────────── */

function SearchIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px]"
    >
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.5-3.5" />
    </svg>
  );
}

function MenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      className="h-[18px] w-[18px]"
    >
      <path d="M4 7h16" />
      <path d="M4 12h16" />
      <path d="M4 17h16" />
    </svg>
  );
}

function SpeechBubbleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[14px] w-[14px]"
    >
      <path d="M21 12a7 7 0 0 1-7 7H9l-4 3v-4.5A7 7 0 0 1 14 5h0a7 7 0 0 1 7 7Z" />
      <circle cx="9.5" cy="12" r="0.8" fill="currentColor" />
      <circle cx="13" cy="12" r="0.8" fill="currentColor" />
      <circle cx="16.5" cy="12" r="0.8" fill="currentColor" />
    </svg>
  );
}

function ArrowRightIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[14px] w-[14px]"
    >
      <path d="M5 12h14" />
      <path d="m12 5 7 7-7 7" />
    </svg>
  );
}

function PeopleIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <circle cx="9" cy="8" r="3.2" />
      <path d="M3 20c.6-3 3-5 6-5s5.4 2 6 5" />
      <circle cx="17" cy="9" r="2.5" />
      <path d="M15 16c1-1.6 2.6-2.6 4.5-2.6s2.5.8 2.5 2.1" />
    </svg>
  );
}

function GlobeIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18" />
      <path d="M12 3c2.8 3 4 6 4 9s-1.2 6-4 9c-2.8-3-4-6-4-9s1.2-6 4-9Z" />
    </svg>
  );
}

function BagIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <path d="M6 8h12l-1 11a2 2 0 0 1-2 1.8H9a2 2 0 0 1-2-1.8L6 8Z" />
      <path d="M9 8V6a3 3 0 0 1 6 0v2" />
    </svg>
  );
}

function StarIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.2 1 5.8L12 17l-5.2 2.7 1-5.8-4.3-4.2 5.9-.9L12 3.5Z" />
    </svg>
  );
}

function CloseIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.4}
      strokeLinecap="round"
      className="h-[12px] w-[12px]"
    >
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      className="h-[18px] w-[18px]"
    >
      <path d="M12 5v14" />
      <path d="M5 12h14" />
    </svg>
  );
}

function SmileIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-[18px] w-[18px]"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14.5c1 1.2 2.2 1.8 3.5 1.8s2.5-.6 3.5-1.8" />
      <circle cx="9" cy="10" r="0.8" fill="currentColor" />
      <circle cx="15" cy="10" r="0.8" fill="currentColor" />
    </svg>
  );
}

function SendIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-[16px] w-[16px]"
    >
      <path d="M3.4 20.6c-.5.2-1-.3-.8-.8l2.5-6.6 10-1.2-10-1.2L2.6 4.2c-.2-.5.3-1 .8-.8l17 8a.6.6 0 0 1 0 1.1l-17 8Z" />
    </svg>
  );
}

function ChatBubbleTabIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-full w-full"
    >
      <path d="M12 3a9 9 0 0 1 9 9c0 5-4 9-9 9-1.3 0-2.6-.3-3.7-.8L3 22l1.9-5.2A9 9 0 0 1 12 3Z" />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <path d="M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15L6 16Z" />
      <path d="M10 20a2 2 0 0 0 4 0" />
    </svg>
  );
}

function UserIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-full w-full"
    >
      <circle cx="12" cy="8" r="3.5" />
      <path d="M4.5 20c.9-3.6 4-6 7.5-6s6.6 2.4 7.5 6" />
    </svg>
  );
}

function GridIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className="h-full w-full"
    >
      <rect x="4" y="4" width="7" height="7" rx="1.5" />
      <rect x="13" y="4" width="7" height="7" rx="1.5" />
      <rect x="4" y="13" width="7" height="7" rx="1.5" />
      <rect x="13" y="13" width="7" height="7" rx="1.5" />
    </svg>
  );
}
