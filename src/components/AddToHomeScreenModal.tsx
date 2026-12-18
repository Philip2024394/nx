'use client';
/**
 * AddToHomeScreenModal — friendly post-connection invitation that offers
 * to put the contact one tap away.
 *
 * Two phases:
 *   1. Invitation. Avatar, name, "Keep X one tap away", two buttons.
 *   2. Guide (shown after the user taps the primary button). Platform-
 *      specific, visual, short. On iOS this is the only possible path;
 *      on Android/desktop we show the equivalent menu location.
 *
 * Honesty rules in effect:
 *   - We never programmatically create the shortcut.
 *   - We never claim it was installed.
 *   - "I added it" is self-reported — there is no reliable web signal.
 *   - "Maybe later" + the ✕ close both store 'dismissed' with timestamp
 *     so the user isn't nagged on every new connection.
 */
import { useEffect, useState } from 'react';
import { detectPlatform, writeInvite, type Platform } from '@/lib/homescreen';
import { usePreviewMode } from '@/lib/preview-mode';

export interface InviteContact {
  userId: string;
  slug: string | null;
  displayName: string;
  profileImage: string | null;
}

interface Props {
  contact: InviteContact | null;
  onClose: () => void;
}

export default function AddToHomeScreenModal({ contact, onClose }: Props) {
  // In the landing hero mock the chassis is a ~280 × 607 px box inside
  // the page. `fixed inset-0` would cover the entire real viewport —
  // breaking "all menu drop-down links must open inside the iPhone
  // screen". `absolute inset-0` in preview keeps the modal bound to the
  // nearest positioned ancestor (the chassis). Live route keeps
  // `fixed inset-0` so real users still see a proper full-viewport modal.
  const { preview } = usePreviewMode();
  const [phase, setPhase] = useState<'invite' | 'guide'>('invite');
  const [platform, setPlatform] = useState<Platform>('other');

  useEffect(() => {
    if (contact) {
      setPhase('invite');
      setPlatform(detectPlatform());
    }
  }, [contact]);

  if (!contact) return null;
  const canOpen = !!contact.slug;

  function handleLater() {
    if (contact) writeInvite(contact.userId, 'dismissed');
    onClose();
  }

  function handleAdd() {
    setPhase('guide');
  }

  function handleAdded() {
    if (contact) writeInvite(contact.userId, 'added');
    onClose();
  }

  function handleOpenContact() {
    if (!contact?.slug) return;
    // Preview guard: in the landing-page hero mock we're already looking
    // AT this contact's destination, and `window.open('_blank')` would
    // open a real browser tab — escaping the iPhone chassis. Close the
    // modal instead so the visitor returns to the destination behind
    // it. Live route keeps the real new-tab behaviour.
    if (preview) { onClose(); return; }
    // Open the contact's own destination so the user can use their
    // browser's "Add to Home Screen" from that URL. The per-contact
    // manifest linked from that page gives the shortcut the right name
    // and icon. New tab/window avoids losing this invite flow.
    window.open(`/${contact.slug}`, '_blank', 'noopener');
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Add to home screen"
      className={`${preview ? 'absolute' : 'fixed'} inset-0 z-[60] grid place-items-center bg-black/50 px-4`}
      onClick={(e) => { if (e.target === e.currentTarget) handleLater(); }}
    >
      <div className="max-w-sm w-full bg-white rounded-2xl shadow-xl p-5">
        {phase === 'invite' ? (
          <Invite
            contact={contact}
            canOpen={canOpen}
            onLater={handleLater}
            onAdd={handleAdd}
          />
        ) : (
          <Guide
            contact={contact}
            platform={platform}
            canOpen={canOpen}
            onOpen={handleOpenContact}
            onAdded={handleAdded}
            onCancel={handleLater}
          />
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Phase 1 — invitation                                                 */
/* ------------------------------------------------------------------ */
function Invite({
  contact, canOpen, onLater, onAdd,
}: {
  contact: InviteContact;
  canOpen: boolean;
  onLater: () => void;
  onAdd: () => void;
}) {
  return (
    <>
      <header className="flex items-start gap-3 mb-3">
        <ContactAvatar contact={contact} size={48} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink-700 leading-tight">
            Keep {contact.displayName} one tap away
          </h2>
          <p className="text-[12px] text-ink-400 leading-snug mt-0.5">
            Add {contact.displayName} to your phone&apos;s home screen for quick
            access whenever you want to chat or visit their shop.
          </p>
        </div>
        <button
          type="button"
          onClick={onLater}
          aria-label="Close"
          className="text-xs font-semibold text-ink-400 hover:text-ink-700"
        >
          ✕
        </button>
      </header>

      <ul className="mt-3 flex flex-col gap-2 text-[12px] text-ink-700">
        <li className="flex items-start gap-2">
          <Dot />
          <span>One tap opens {contact.displayName} on NEX — no searching.</span>
        </li>
        <li className="flex items-start gap-2">
          <Dot />
          <span>Nothing is forced. You can skip now and add it later.</span>
        </li>
      </ul>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onLater}
          className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
        >
          Maybe later
        </button>
        <button
          type="button"
          onClick={onAdd}
          disabled={!canOpen}
          className="flex-1 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600 disabled:opacity-60 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
        >
          Add to Home Screen
        </button>
      </div>
      {!canOpen && (
        <p className="mt-2 text-[11px] text-ink-400 text-center">
          This contact doesn&apos;t have a NEX URL yet. You&apos;ll be able to add
          them once they claim their handle.
        </p>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Phase 2 — platform-specific guide                                    */
/* ------------------------------------------------------------------ */
function Guide({
  contact, platform, canOpen, onOpen, onAdded, onCancel,
}: {
  contact: InviteContact;
  platform: Platform;
  canOpen: boolean;
  onOpen: () => void;
  onAdded: () => void;
  onCancel: () => void;
}) {
  return (
    <>
      <header className="flex items-start gap-3 mb-3">
        <ContactAvatar contact={contact} size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="text-base font-bold text-ink-700 leading-tight">
            Add {contact.displayName}
          </h2>
          <p className="text-[12px] text-ink-400 leading-snug mt-0.5">
            NEX can&apos;t install the shortcut for you — your browser does that.
            Here&apos;s how.
          </p>
        </div>
        <button
          type="button"
          onClick={onCancel}
          aria-label="Close"
          className="text-xs font-semibold text-ink-400 hover:text-ink-700"
        >
          ✕
        </button>
      </header>

      <div className="rounded-xl border border-ink-100 p-3 bg-ink-50/50">
        {platform === 'ios' && <IOSSteps canOpen={canOpen} onOpen={onOpen} name={contact.displayName} />}
        {platform === 'android' && <AndroidSteps canOpen={canOpen} onOpen={onOpen} name={contact.displayName} />}
        {platform === 'desktop' && <DesktopSteps name={contact.displayName} />}
        {platform === 'other' && <GenericSteps canOpen={canOpen} onOpen={onOpen} name={contact.displayName} />}
      </div>

      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
        >
          Not now
        </button>
        <button
          type="button"
          onClick={onAdded}
          className="flex-1 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
        >
          I added it
        </button>
      </div>
      <p className="mt-2 text-[11px] text-ink-400 text-center">
        &quot;I added it&quot; is just so we don&apos;t ask you again. We have no way to
        check the home screen itself.
      </p>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Step blocks                                                          */
/* ------------------------------------------------------------------ */
function IOSSteps({ canOpen, onOpen, name }: { canOpen: boolean; onOpen: () => void; name: string }) {
  return (
    <ol className="flex flex-col gap-2.5 text-[13px] text-ink-700">
      <Step n={1}>
        <button
          type="button"
          onClick={onOpen}
          disabled={!canOpen}
          className="font-semibold text-brand-500 hover:text-brand-600 disabled:text-ink-400 underline"
        >
          Open {name}&apos;s NEX page
        </button>
        <span> in Safari.</span>
      </Step>
      <Step n={2}>
        Tap the <b>Share</b> icon{' '}
        <ShareBoxIcon />
        {' '}at the bottom of Safari.
      </Step>
      <Step n={3}>
        Scroll and tap <b>Add to Home Screen</b>.
      </Step>
      <Step n={4}>
        Confirm the name and tap <b>Add</b>.
      </Step>
    </ol>
  );
}

function AndroidSteps({ canOpen, onOpen, name }: { canOpen: boolean; onOpen: () => void; name: string }) {
  return (
    <ol className="flex flex-col gap-2.5 text-[13px] text-ink-700">
      <Step n={1}>
        <button
          type="button"
          onClick={onOpen}
          disabled={!canOpen}
          className="font-semibold text-brand-500 hover:text-brand-600 disabled:text-ink-400 underline"
        >
          Open {name}&apos;s NEX page
        </button>
        <span> in Chrome.</span>
      </Step>
      <Step n={2}>
        Tap the <b>⋮</b> menu in the top-right of Chrome.
      </Step>
      <Step n={3}>
        Tap <b>Add to Home screen</b> (or <b>Install app</b>).
      </Step>
      <Step n={4}>
        Confirm — the icon will appear with {name}&apos;s name and picture.
      </Step>
    </ol>
  );
}

function DesktopSteps({ name }: { name: string }) {
  return (
    <div className="text-[13px] text-ink-700">
      <p>
        Home-screen shortcuts are a phone feature. On a computer the usual
        way to keep {name} close is a bookmark in your browser.
      </p>
      <p className="mt-2 text-ink-400 text-[12px]">
        Open NEX on your phone to use Add to Home Screen.
      </p>
    </div>
  );
}

function GenericSteps({ canOpen, onOpen, name }: { canOpen: boolean; onOpen: () => void; name: string }) {
  return (
    <ol className="flex flex-col gap-2.5 text-[13px] text-ink-700">
      <Step n={1}>
        <button
          type="button"
          onClick={onOpen}
          disabled={!canOpen}
          className="font-semibold text-brand-500 hover:text-brand-600 disabled:text-ink-400 underline"
        >
          Open {name}&apos;s NEX page
        </button>
        <span>.</span>
      </Step>
      <Step n={2}>
        Open your browser&apos;s menu and look for <b>Add to Home Screen</b> or{' '}
        <b>Install</b>.
      </Step>
      <Step n={3}>
        Confirm to place {name} on your home screen.
      </Step>
    </ol>
  );
}

/* ------------------------------------------------------------------ */
/* Small presentational helpers                                         */
/* ------------------------------------------------------------------ */
function Step({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <li className="flex gap-2 items-start">
      <span className="shrink-0 w-5 h-5 rounded-full bg-brand-500 text-white text-[11px] font-bold grid place-items-center mt-0.5">
        {n}
      </span>
      <span>{children}</span>
    </li>
  );
}

function Dot() {
  return (
    <span aria-hidden className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" />
  );
}

function ShareBoxIcon() {
  return (
    <svg className="inline-block align-text-bottom mx-0.5" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 3v12" />
      <path d="M7 8l5-5 5 5" />
      <path d="M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4" />
    </svg>
  );
}

function ContactAvatar({ contact, size }: { contact: InviteContact; size: number }) {
  const px = `${size}px`;
  const initials = contact.displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?';
  if (contact.profileImage) {
    // eslint-disable-next-line @next/next/no-img-element
    return (
      <img
        src={contact.profileImage}
        alt=""
        style={{ width: px, height: px }}
        className="rounded-xl object-cover bg-ink-50 shrink-0"
      />
    );
  }
  return (
    <span
      style={{ width: px, height: px }}
      className="rounded-xl bg-brand-500 text-white grid place-items-center font-semibold shrink-0 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
    >
      {initials}
    </span>
  );
}
