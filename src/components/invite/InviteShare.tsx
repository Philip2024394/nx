'use client';

/**
 * InviteShare — guest invitation + connect-by-ID surface at /invite.
 *
 * Reached from the "Invite your friends" row on /how-nex-works. Two
 * jobs on one surface:
 *
 *   1. Show the visitor THEIR NEX ID (with Copy) so they can hand it
 *      to a friend. This is the share handle — no phone number, no
 *      email, no contact scraping. Totally private.
 *
 *   2. Give the visitor a single text field where they can enter a
 *      FRIEND'S NEX ID to send a connection request. This uses the
 *      existing POST /api/contacts endpoint (validates NX-######/
 *      NG-######, rate-limited server-side, delivers the connection
 *      request as a chat bubble in the recipient's inbox).
 *
 * How the flow reads top-to-bottom:
 *   • Your NEX ID (prominent, copyable)
 *   • How it works (3 numbered steps)
 *   • Enter your friend's NEX ID → Connect
 *   • Share NEX via (WhatsApp / Facebook / Email / native share)
 *   • Privacy footer
 *
 * Visual language: dark ink gradient, brand-500 orange, rounded-2xl
 * brand-500/80-bordered cards, silver-chrome back pill. Same as the
 * other recently-redesigned NEX surfaces (Settings, /install,
 * CategoryContainer, NexDirectory).
 */

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import {
  canUseNativeShare,
  emailPlan,
  facebookPlan,
  whatsAppPlan,
} from '@/lib/share/destinations';

interface Props {
  nexId: string;
  displayName: string;
  /** True when the visitor has claimed an identity (slug is set). */
  claimed: boolean;
  /** The share URL used by WhatsApp / Facebook / Email / native share.
   *  Points at the visitor's canonical NEX destination when claimed,
   *  or at the public NEX welcome URL when still a guest. Resolved on
   *  the server using the same baseUrl() helper every other NEX share
   *  producer uses — we never share a session-scoped URL. */
  shareUrl: string;
}

type ConnectResult =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'ok'; message: string }
  | { kind: 'error'; message: string };

const NEX_ID_RX = /^(NX|NG)-\d{6}$/i;

export default function InviteShare({
  nexId,
  displayName,
  claimed,
  shareUrl,
}: Props) {
  const [copied, setCopied] = useState(false);
  const [friendId, setFriendId] = useState('');
  const [connect, setConnect] = useState<ConnectResult>({ kind: 'idle' });

  const message =
    `Join me on NEX — chatting and shopping without phone numbers. ` +
    `My NEX ID is ${nexId}. Open ${shareUrl} to create your free NEX ` +
    `account, then send me your NEX ID to connect.`;
  const title = `${displayName} on NEX`;
  const intent = { url: shareUrl, text: message, title };

  async function handleCopyId() {
    try {
      await navigator.clipboard.writeText(nexId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard denied — the ID is displayed selectable below.
    }
  }

  async function handleNativeShare() {
    try {
      if (canUseNativeShare()) {
        await navigator.share({ title, text: message, url: shareUrl });
      }
    } catch {
      // Share cancelled or unsupported — no error state needed.
    }
  }

  function openPlan(plan: ReturnType<typeof whatsAppPlan>) {
    if (plan.mode === 'open') {
      window.open(plan.href, '_blank', 'noopener,noreferrer');
    }
  }

  async function handleConnect(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = friendId.trim().toUpperCase();
    if (!NEX_ID_RX.test(trimmed)) {
      setConnect({
        kind: 'error',
        message: 'That doesn\u2019t look like a NEX ID. The format is NX-123456 or NG-123456.',
      });
      return;
    }
    if (trimmed === nexId.toUpperCase()) {
      setConnect({ kind: 'error', message: 'That\u2019s your own NEX ID.' });
      return;
    }
    setConnect({ kind: 'loading' });
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ nexId: trimmed }),
      });
      const data: {
        error?: string;
        outcome?: 'invitation_sent' | 'auto_accepted' | 'already_pending' | 'already_contacts';
        contact?: { displayName: string };
      } = await res.json().catch(() => ({}));
      if (!res.ok) {
        const map: Record<string, string> = {
          invalid_nex_id: 'That NEX ID is not valid.',
          not_found: 'No NEX user matches that ID. Ask your friend to double-check.',
          self: 'That\u2019s your own NEX ID.',
          blocked: 'You cannot connect with this user.',
          rate_limited: 'Too many requests. Please wait a moment and try again.',
          forbidden_origin: 'Security check failed. Reload the page and try again.',
        };
        setConnect({
          kind: 'error',
          message: map[data.error ?? ''] ?? 'Could not send the connection request.',
        });
        return;
      }
      const name = data.contact?.displayName ?? 'your friend';
      const messages: Record<NonNullable<typeof data.outcome>, string> = {
        invitation_sent: `Connection request sent to ${name}. They\u2019ll see it in their NEX inbox.`,
        auto_accepted: `You\u2019re now connected with ${name}.`,
        already_pending: 'You\u2019ve already sent a request to this NEX ID.',
        already_contacts: 'You\u2019re already connected with this NEX ID.',
      };
      setConnect({
        kind: 'ok',
        message: messages[data.outcome ?? 'invitation_sent'],
      });
      setFriendId('');
    } catch {
      setConnect({
        kind: 'error',
        message: 'Network error. Please try again.',
      });
    }
  }

  return (
    <div
      className="px-3 py-4 bg-gradient-to-b from-ink-900 via-black to-ink-900 min-h-[760px]"
      data-testid="invite-root"
    >
      {/* Silver-chrome back pill */}
      <div className="mb-3 flex items-center gap-2">
        <Link
          href="/welcome"
          aria-label="Back to the welcome screen"
          data-testid="invite-back"
          className="p-2 rounded-full border border-slate-400 text-slate-900 bg-gradient-to-b from-slate-100 via-slate-300 to-slate-500 shadow-[inset_0_1px_0_rgba(255,255,255,0.6)] hover:from-white hover:to-slate-400 active:translate-y-px transition"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </Link>
        <div className="flex-1 min-w-0">
          <p className="text-sm font-black uppercase tracking-wider text-brand-500 truncate">
            Invite your friends
          </p>
          <p className="text-[11px] text-ink-300 truncate">
            No phone numbers. Just share your NEX ID.
          </p>
        </div>
      </div>

      {/* Your NEX ID — the share handle. Big + copyable. */}
      <section
        className="mb-3 rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)]"
        data-testid="invite-identity"
      >
        <div className="flex items-center gap-3">
          <div
            className="shrink-0 w-11 h-11 rounded-2xl bg-gradient-to-b from-brand-500 to-brand-600 grid place-items-center text-white font-black text-lg shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_6px_rgba(255,114,0,0.4)]"
            aria-hidden="true"
          >
            N
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-400">
              Your NEX ID
            </p>
            <p
              className="text-lg font-black text-white tracking-tight select-all"
              data-testid="invite-nex-id"
            >
              {nexId}
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyId}
            data-testid="invite-copy-id"
            aria-live="polite"
            className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-black uppercase tracking-wider bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_6px_rgba(255,114,0,0.4)] hover:from-brand-400 hover:to-brand-500 active:translate-y-px transition"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <p className="mt-2 text-[11px] text-ink-300 leading-snug">
          Send this ID to anyone you&apos;d like to connect with. It&apos;s the
          only thing they need from you.
        </p>
      </section>

      {/* How it works — 3 steps */}
      <section
        className="mb-3 rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)]"
        aria-labelledby="invite-how-heading"
        data-testid="invite-how"
      >
        <h2
          id="invite-how-heading"
          className="px-1 pb-2 text-[11px] font-black uppercase tracking-wider text-brand-500"
        >
          How it works
        </h2>
        <ol className="flex flex-col gap-2">
          <HowStep
            n={1}
            title="Share your NEX ID"
            body="Send your NEX ID to a friend by message, in person, or any way you like."
          />
          <HowStep
            n={2}
            title="They create a free NEX account"
            body={
              <>
                Ask them to open{' '}
                <span className="font-semibold text-white">nexapp.id</span>{' '}
                and create their free NEX account. It takes a few seconds and
                no phone number is required.
              </>
            }
          />
          <HowStep
            n={3}
            title="Enter their NEX ID below to connect"
            body="Once they have an account and share their NEX ID back with you, drop it in the field below. You&rsquo;ll be connected and can start chatting straight away."
          />
        </ol>
      </section>

      {/* Connect by NEX ID — real form, wired to POST /api/contacts */}
      <section
        className="mb-3 rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)]"
        aria-labelledby="invite-connect-heading"
        data-testid="invite-connect"
      >
        <h2
          id="invite-connect-heading"
          className="px-1 pb-2 text-[11px] font-black uppercase tracking-wider text-brand-500"
        >
          Connect with a friend
        </h2>
        <form onSubmit={handleConnect} className="flex flex-col gap-2">
          <label
            htmlFor="invite-friend-id"
            className="text-[11px] text-ink-300 px-1"
          >
            Enter your friend&apos;s NEX ID
          </label>
          <div className="flex items-center gap-2">
            <input
              id="invite-friend-id"
              type="text"
              inputMode="text"
              autoComplete="off"
              autoCapitalize="characters"
              spellCheck={false}
              placeholder="NX-123456"
              value={friendId}
              onChange={(e) => {
                setFriendId(e.target.value);
                if (connect.kind !== 'idle' && connect.kind !== 'loading') {
                  setConnect({ kind: 'idle' });
                }
              }}
              aria-invalid={connect.kind === 'error'}
              data-testid="invite-friend-id"
              className="flex-1 min-w-0 bg-black/40 border border-ink-700 rounded-lg px-3 py-2 text-sm text-white font-mono tracking-wider placeholder:text-ink-500 focus:outline-none focus:ring-2 focus:ring-brand-500/60 focus:border-brand-500"
            />
            <button
              type="submit"
              disabled={connect.kind === 'loading'}
              data-testid="invite-connect-submit"
              className={
                'shrink-0 rounded-full px-4 py-2 text-[11px] font-black uppercase tracking-wider transition ' +
                (connect.kind === 'loading'
                  ? 'bg-ink-800 text-ink-400 border border-ink-700 cursor-wait'
                  : 'bg-gradient-to-b from-brand-500 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.3),0_2px_6px_rgba(255,114,0,0.4)] hover:from-brand-400 hover:to-brand-500 active:translate-y-px')
              }
            >
              {connect.kind === 'loading' ? 'Sending\u2026' : 'Connect'}
            </button>
          </div>
          <p
            className={
              'min-h-[1.25rem] text-[11px] px-1 leading-snug ' +
              (connect.kind === 'error'
                ? 'text-red-400'
                : connect.kind === 'ok'
                  ? 'text-emerald-400'
                  : 'text-ink-400')
            }
            role="status"
            aria-live="polite"
            data-testid="invite-connect-status"
          >
            {connect.kind === 'error' && connect.message}
            {connect.kind === 'ok' && connect.message}
            {(connect.kind === 'idle' || connect.kind === 'loading') &&
              'They\u2019ll see your request in their NEX inbox and can accept to start chatting.'}
          </p>
        </form>
      </section>

      {/* Share NEX itself (for friends who don't have an account yet). */}
      <section
        className="rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)]"
        aria-labelledby="invite-share-heading"
      >
        <h2
          id="invite-share-heading"
          className="px-1 pb-2 text-[11px] font-black uppercase tracking-wider text-brand-500"
        >
          Or send a friend to NEX
        </h2>
        <ul className="flex flex-col gap-2" role="list" data-testid="invite-destinations">
          <DestinationRow
            testId="invite-dest-native"
            label="Share via your phone"
            description="Open your device\u2019s share sheet."
            onClick={handleNativeShare}
            disabled={!canUseNativeShare()}
            icon={
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="18" cy="5" r="3" />
                <circle cx="6" cy="12" r="3" />
                <circle cx="18" cy="19" r="3" />
                <path d="M8.6 10.5l6.8-4M8.6 13.5l6.8 4" />
              </svg>
            }
          />
          <DestinationRow
            testId="invite-dest-whatsapp"
            label="WhatsApp"
            description="Send your invite in a chat."
            onClick={() => openPlan(whatsAppPlan(intent))}
            icon={
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M21 12a9 9 0 1 1-4.55-7.83L21 3l-1.08 4.42A9 9 0 0 1 21 12z" />
                <path d="M8 10.5c0 3 2.5 5.5 5.5 5.5l1.5-1.5-2-1a4 4 0 0 1-2-2l-1-2z" />
              </svg>
            }
          />
          <DestinationRow
            testId="invite-dest-facebook"
            label="Facebook"
            description="Post the invite to your timeline."
            onClick={() => openPlan(facebookPlan(intent))}
            icon={
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
              </svg>
            }
          />
          <DestinationRow
            testId="invite-dest-email"
            label="Email"
            description="Open your mail app with the invite filled in."
            onClick={() => openPlan(emailPlan(intent))}
            icon={
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="M3 7l9 6 9-6" />
              </svg>
            }
          />
        </ul>
      </section>

      {/* Privacy reassurance */}
      <div
        className="mt-3 rounded-2xl border border-emerald-500/40 bg-black/40 px-3 py-2.5 text-[11px] text-ink-300 leading-relaxed"
        data-testid="invite-privacy"
      >
        <p className="flex items-center gap-2 font-black uppercase tracking-wider text-emerald-400">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2l8 4v6c0 5-3.5 9-8 10-4.5-1-8-5-8-10V6z" />
            <path d="M9 12l2 2 4-4" />
          </svg>
          Private by design
        </p>
        <p className="mt-1">
          NEX never asks for or displays phone numbers. Your NEX ID is the only
          thing you share &mdash; which keeps your network private and cuts out
          unwanted invites.
        </p>
      </div>

      {!claimed && (
        <p className="mt-3 text-[11px] text-ink-400 leading-relaxed text-center">
          Claim your NEX ID to lock it to your account so it never changes.
        </p>
      )}
    </div>
  );
}

function HowStep({
  n,
  title,
  body,
}: {
  n: number;
  title: string;
  body: ReactNode;
}) {
  return (
    <li className="flex items-start gap-3 rounded-xl border border-brand-500/30 bg-black/30 px-3 py-2.5">
      <span
        className="shrink-0 grid place-items-center w-7 h-7 rounded-full bg-gradient-to-b from-amber-300 to-brand-600 text-white font-black text-[12px] shadow-[inset_0_1px_0_rgba(255,255,255,0.45),0_1px_3px_rgba(255,114,0,0.4)]"
        aria-hidden="true"
      >
        {n}
      </span>
      <div className="flex-1 min-w-0">
        <p className="text-[13px] font-semibold text-white leading-tight">
          {title}
        </p>
        <p className="mt-0.5 text-[11px] text-ink-300 leading-snug">{body}</p>
      </div>
    </li>
  );
}

function DestinationRow({
  testId,
  label,
  description,
  onClick,
  disabled,
  icon,
}: {
  testId: string;
  label: string;
  description: string;
  onClick: () => void;
  disabled?: boolean;
  icon: ReactNode;
}) {
  return (
    <li>
      <button
        type="button"
        onClick={onClick}
        disabled={disabled}
        data-testid={testId}
        className={
          'w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ' +
          'border border-brand-500/40 bg-black/30 ' +
          (disabled
            ? 'opacity-50 cursor-not-allowed'
            : 'hover:border-brand-500 hover:bg-black/50 active:translate-y-px')
        }
      >
        <span
          className="shrink-0 grid place-items-center w-9 h-9 rounded-xl bg-gradient-to-b from-amber-300 to-brand-600 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4),0_1px_3px_rgba(255,114,0,0.4)]"
          aria-hidden="true"
        >
          {icon}
        </span>
        <span className="flex-1 min-w-0">
          <span className="block text-[13px] font-bold text-white leading-tight">
            {label}
          </span>
          <span className="mt-0.5 block text-[11px] text-ink-300 leading-snug">
            {description}
          </span>
        </span>
        <svg
          width="14"
          height="14"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
          className="shrink-0 text-brand-500"
        >
          <path d="M9 18l6-6-6-6" />
        </svg>
      </button>
    </li>
  );
}
