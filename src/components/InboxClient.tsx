'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
import PhoneFrame from './PhoneFrame';
import CallCentre, { CallCentreTriggerButton } from './CallCentre';
import ContactsDrawer, { type ContactRow } from './ContactsDrawer';
import ContactsUnreadDot from './ContactsUnreadDot';
import { QuoteRequestCard, ConnectionRequestCard, ConnectionStatusCard, BubbleShell, DateSeparator, isSameDay } from './PersonalDestination';
import { useTranslatorActive } from './TranslatorDropdown';
import HeaderMenu from './HeaderMenu';
import {
  makeDemoContactRow,
  makeDemoInboxRow,
  makeDemoResponder,
  DEMO_CONVERSATION_ID,
} from '@/lib/data/demoContact';

interface MeLite { id: string; nexId: string; displayName: string; state: string }
interface Row {
  conversation: { id: string; ownerUserId: string; visitorUserId: string; status: string; firstMessagePreview: string; lastMessageAt: string };
  visitor: { nexId: string; displayName: string; state: string } | null;
  messages: { id: string; senderUserId: string; body: string; createdAt: string; readAt?: string }[];
}

/**
 * In-container extension props (owner-authorised 2026-12-19). Both are
 * optional — the standalone `/inbox` route passes neither and the
 * behaviour is identical to the historical implementation.
 *
 *  - `onOpenConversation` wires Decision 10, Option Ia: when supplied,
 *    tapping a conversation summary closes the containing MenuPage and
 *    switches the surrounding `PersonalDestination` container to its
 *    Chat tab instead of toggling inline expansion. The existing inline
 *    expansion is only suppressed when a callback is provided; the
 *    standalone route is unaffected.
 *  - `embedded` suppresses the outer `<main>` wrapper and the sticky
 *    inbox header. The in-container MenuPage overlay already renders a
 *    back-bar with the surface title, so the inner sticky header would
 *    double it. Content (requests / active / archived) renders
 *    identically either way.
 */
interface InboxClientExtras {
  onOpenConversation?: (row: Row) => void;
  embedded?: boolean;
}

export default function InboxClient({
  me,
  rows,
  onOpenConversation,
  embedded = false,
}: { me: MeLite; rows: Row[] } & InboxClientExtras) {
  const [state, setState] = useState<Row[]>(rows);
  const [contactsOpen, setContactsOpen] = useState(false);
  const [contactsRefreshKey, setContactsRefreshKey] = useState(0);

  // ─── Phase C: bounded inbox polling (owner-authorised 2026-12-28) ──
  // "New messages must appear without manual page refresh" without
  // introducing SSE/WebSockets. We poll `/api/inbox` while the page is
  // visible, merge any deltas into existing rows (preserving React keys
  // so open threads do not remount), and append genuinely new
  // conversations. Polling halts entirely when the tab is hidden so
  // backgrounded tabs do not burn battery or hit rate limits.
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const POLL_MS = 6000;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function tick() {
      if (cancelled || document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/api/inbox', {
          credentials: 'include',
          cache: 'no-store',
        });
        if (!r.ok) return;
        const data = (await r.json()) as { rows: Row[] };
        if (cancelled) return;
        setState((prev) => mergeInbox(prev, data.rows));
      } catch {
        // Polling is best-effort; swallow network blips so the next
        // tick retries. Never surface transient errors to the user.
      } finally {
        if (!cancelled && document.visibilityState === 'visible') {
          timer = setTimeout(tick, POLL_MS);
        }
      }
    }

    function onVisibility() {
      if (document.visibilityState === 'visible') {
        // Resume: fire a tick immediately so returning users see the
        // latest state without waiting for the interval.
        if (timer) { clearTimeout(timer); timer = null; }
        void tick();
      } else if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    }

    document.addEventListener('visibilitychange', onVisibility);
    // Kick off the first poll one interval in so the server-hydrated
    // snapshot is not immediately re-fetched on mount.
    timer = setTimeout(tick, POLL_MS);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, []);
  // Preview-mode demo contact (only active when URL carries `?demo=1`).
  // Nothing here touches the server store.
  const [demoOn, setDemoOn] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('demo') === '1') {
      setDemoOn(true);
      // Inject the demo conversation into local state so clicking the
      // drawer row can open and scroll to a real Thread.
      setState((prev) => (
        prev.some((r) => r.conversation.id === DEMO_CONVERSATION_ID)
          ? prev
          : [makeDemoInboxRow(me.id), ...prev]
      ));
    }
  }, [me.id]);
  const demoContactRow = demoOn ? makeDemoContactRow() : null;
  function removeDemo() {
    const sp = new URLSearchParams(window.location.search);
    sp.delete('demo');
    const clean = window.location.pathname + (sp.toString() ? `?${sp}` : '');
    window.history.replaceState({}, '', clean);
    setDemoOn(false);
    setState((prev) => prev.filter((r) => r.conversation.id !== DEMO_CONVERSATION_ID));
  }
  const threadRefs = useRef<Record<string, HTMLDetailsElement | null>>({});
  const [, , translatorHook] = useTranslatorActive();
  const [translatorToast, setTranslatorToast] = useState(false);

  // Returning from the NEX universal Stripe checkout: the checkout
  // success page sets ?checkout=translator_monthly. We DO NOT flip
  // any client state from the URL — the entitlement is granted only
  // by the signature-verified webhook. We just re-query the server
  // so the UI reflects the (now active) grant without requiring a
  // manual refresh, and surface a toast when the server confirms
  // the active state.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const sp = new URLSearchParams(window.location.search);
    if (sp.get('checkout') === 'translator_monthly') {
      sp.delete('checkout');
      const clean = window.location.pathname + (sp.toString() ? `?${sp}` : '');
      window.history.replaceState({}, '', clean);
      void translatorHook.refresh().then(() => {
        // Only flash the toast if the server confirms active.
        if (translatorHook.state === 'active') {
          setTranslatorToast(true);
          setTimeout(() => setTranslatorToast(false), 3200);
        }
      });
    }
  }, [translatorHook]);

  function closeContacts() {
    setContactsOpen(false);
    setContactsRefreshKey((k) => k + 1);
  }
  const pending = useMemo(() => state.filter((r) => r.conversation.status === 'pending'), [state]);
  const active = useMemo(() => state.filter((r) => r.conversation.status === 'accepted'), [state]);
  const archived = useMemo(() => state.filter((r) => ['declined', 'blocked'].includes(r.conversation.status)), [state]);

  function openChatWithContact(c: ContactRow) {
    // If an existing conversation is in our inbox with this contact,
    // scroll to it and ensure it's expanded. Otherwise close the drawer
    // (we don't fabricate a conversation — Stage 1 scope).
    const row = state.find(
      (r) => r.visitor?.nexId === c.nexId ||
             r.conversation.visitorUserId === c.userId ||
             r.conversation.ownerUserId === c.userId
    );
    closeContacts();
    if (row) {
      const el = threadRefs.current[row.conversation.id];
      if (el) {
        el.open = true;
        el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }

  function updateStatus(id: string, next: 'accepted' | 'declined' | 'blocked') {
    fetch(`/api/conversations/${id}/status`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ status: next }),
    }).then((r) => r.ok && r.json()).then((d) => {
      if (!d) return;
      setState((prev) => prev.map((r) => (r.conversation.id === id ? { ...r, conversation: { ...r.conversation, status: next } } : r)));
    });
  }

  // Embedded mode drops the outer `<main>` shell + sticky header so the
  // MenuPage overlay can render the body inside its own scroll pane.
  // We keep the remaining markup untouched so any future refactor of
  // the inbox body does not have to be duplicated.
  //
  // Layout policy (owner directive, sealed): on desktop the standalone
  // wrapper renders inside the iPhone chassis via <PhoneFrame/> with
  // its own internal scroll pane (so the long inbox lists scroll
  // inside the frame rather than spilling past the chassis). On
  // mobile the chassis is dropped; the layout is the historical
  // `min-h-screen` container so phone users keep the full viewport.
  const Wrapper = embedded
    ? ({ children }: { children: React.ReactNode }) => <>{children}</>
    : ({ children }: { children: React.ReactNode }) => (
        <main className="min-h-screen bg-white/60 backdrop-blur-sm sm:bg-ink-100/40">
          <PhoneFrame ariaLabel="Inbox — mobile preview" transparentInner>
            <div className="bg-white/60 backdrop-blur-sm sm:h-[760px] sm:overflow-y-auto">
              {children}
            </div>
          </PhoneFrame>
        </main>
      );

  return (
    <Wrapper>
      {translatorToast && (
        <div
          role="status"
          className="fixed top-3 left-1/2 -translate-x-1/2 z-50 rounded-full bg-ok text-white px-4 py-2 text-sm font-semibold shadow-lg flex items-center gap-2"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <circle cx="12" cy="12" r="10" />
            <path d="M2 12h20" />
            <path d="M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" />
          </svg>
          Translator is active
        </div>
      )}
      {!embedded && (
      <header className="sticky top-0 bg-white border-b border-ink-100 px-4 py-3 z-30">
        <div className="flex items-center justify-between">
          <h1 className="text-lg font-bold">Your inbox</h1>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setContactsOpen(true)}
              aria-label="Open contacts"
              title="Contacts"
              className="relative w-9 h-9 grid place-items-center rounded-full bg-brand-500 hover:bg-brand-600 text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M16 11a4 4 0 1 0-8 0 4 4 0 0 0 8 0Z" />
                <path d="M4 21v-1a6 6 0 0 1 6-6h4a6 6 0 0 1 6 6v1" />
              </svg>
              <ContactsUnreadDot refreshKey={contactsRefreshKey} />
            </button>
            <Link href="/" className="text-xs text-brand-700">Home</Link>
            <HeaderMenu returnTo="/inbox" />
          </div>
        </div>
        <div className="mt-1 text-xs text-ink-400 font-mono">{me.nexId} · {me.state === 'guest' ? 'NEX Guest' : me.displayName}</div>
      </header>
      )}

      <ContactsDrawer
        open={contactsOpen}
        onClose={closeContacts}
        onOpenChat={openChatWithContact}
        demoContact={demoContactRow}
      />

      {pending.length > 0 && (
        <Section title={`New requests (${pending.length})`}>
          {pending.map((r) => (
            <RequestBanner key={r.conversation.id} row={r} meId={me.id} onAccept={() => updateStatus(r.conversation.id, 'accepted')} onDecline={() => updateStatus(r.conversation.id, 'declined')} onBlock={() => updateStatus(r.conversation.id, 'blocked')} />
          ))}
        </Section>
      )}

      {demoOn && (
        <div className="mx-3 mt-3 rounded-xl border border-brand-500/40 bg-brand-500/10 px-3 py-2 text-[12px] text-ink-900">
          <div className="flex items-start justify-between gap-3">
            <div>
              <b>Preview mode:</b> Nova Chen is a local mock contact — nothing is sent or stored.
              <div className="mt-1 text-[11px] text-ink-700">
                Try these in the composer: <code className="font-mono">/photo</code>, <code className="font-mono">/quote</code>, <code className="font-mono">/connect</code>, <code className="font-mono">/status</code>, <code className="font-mono">/help</code>.
              </div>
            </div>
            <button
              type="button"
              onClick={removeDemo}
              className="shrink-0 text-[11px] font-semibold text-brand-500 hover:text-brand-600 underline"
            >
              Remove demo
            </button>
          </div>
        </div>
      )}
      <Section title="Active conversations">
        {active.length === 0 ? <Empty text="No accepted conversations yet." /> : active.map((r) => (
          <Thread
            key={r.conversation.id}
            row={r}
            meId={me.id}
            meDisplayName={me.displayName}
            isDemo={r.conversation.id === DEMO_CONVERSATION_ID}
            unread={computeUnread(r, me.id)}
            onBlock={() => updateStatus(r.conversation.id, 'blocked')}
            detailsRef={(el) => { threadRefs.current[r.conversation.id] = el; }}
            onOpenConversation={onOpenConversation}
          />
        ))}
      </Section>

      {archived.length > 0 && (
        <Section title="Declined / Blocked">
          {archived.map((r) => (
            <div key={r.conversation.id} className="px-4 py-3 border-b border-ink-100 text-sm text-ink-400">
              <span className="font-mono">{r.visitor?.nexId ?? ''}</span> — {r.conversation.status}
            </div>
          ))}
        </Section>
      )}
    </Wrapper>
  );
}

/**
 * Merge a freshly-polled inbox snapshot into the current state.
 *
 * - Existing rows are updated in place (React keys preserved so any
 *   `<details open>` thread does not remount and collapse).
 * - Genuinely new conversations are appended at the top (server
 *   already sorts by lastMessageAt desc).
 * - The demo preview row (if active) is preserved untouched — it
 *   never exists on the server.
 * - Rows whose server-side status moved to blocked/declined still
 *   show up in the archived section; we never silently drop a row
 *   the user was reading.
 *
 * The merged `messages` list uses the incoming server list as
 * authoritative. Local optimistic appends written by the Thread
 * composer are keyed by server ids after the POST returns, so the
 * next poll naturally converges without flicker.
 */
function mergeInbox(prev: Row[], next: Row[]): Row[] {
  const demoRows = prev.filter((r) => r.conversation.id.startsWith('demo_conv_'));
  const byId = new Map<string, Row>();
  for (const r of prev) byId.set(r.conversation.id, r);
  const merged: Row[] = [];
  for (const row of next) {
    const existing = byId.get(row.conversation.id);
    if (existing) {
      // Merge: keep the visitor reference stable; overwrite conversation
      // + messages from the server (truth).
      merged.push({
        conversation: row.conversation,
        visitor: row.visitor ?? existing.visitor,
        messages: row.messages,
      });
    } else {
      merged.push(row);
    }
  }
  // Preserve demo preview rows at the front if they were present.
  return demoRows.length > 0 ? [...demoRows, ...merged] : merged;
}

function computeUnread(row: Row, meId: string): number {
  // "Unread" = messages addressed TO me that have no readAt stamp.
  // The owner's existing message schema carries readAt?: string | null;
  // treat both unset and null as unread.
  let n = 0;
  for (const m of row.messages) {
    if (m.senderUserId === meId) continue;
    if (!m.readAt) n += 1;
  }
  return n;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h2 className="px-4 pt-4 pb-1 text-xs uppercase tracking-wide text-ink-400">{title}</h2>
      <div>{children}</div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <div className="px-4 py-6 text-sm text-ink-400">{text}</div>;
}

function RequestBanner({ row, meId, onAccept, onDecline, onBlock }: { row: Row; meId: string; onAccept: () => void; onDecline: () => void; onBlock: () => void }) {
  const time = new Date(row.conversation.lastMessageAt).toLocaleString();
  return (
    <div className="mx-3 my-2 rounded-xl border border-brand-500/30 bg-brand-500/5 p-3">
      <div className="text-xs font-semibold text-brand-500 uppercase tracking-wide">New chat request</div>
      <div className="mt-1 text-sm">
        <span className="font-semibold">{row.visitor?.displayName ?? 'NEX Guest'}</span>
        <span className="text-ink-400 ml-2 font-mono text-xs">{row.visitor?.nexId}</span>
      </div>
      <div className="mt-1 text-sm text-ink-700 line-clamp-3">&ldquo;{row.conversation.firstMessagePreview}&rdquo;</div>
      <div className="mt-1 text-[11px] text-ink-400">{time}</div>
      <div className="mt-2 flex gap-2">
        <button onClick={onAccept} className="rounded-md bg-brand-500 text-white px-3 py-1 text-sm font-medium">Accept</button>
        <button onClick={onDecline} className="rounded-md border border-ink-200 px-3 py-1 text-sm">Decline</button>
        <button onClick={onBlock} className="rounded-md border border-ink-200 px-3 py-1 text-sm text-off">Block</button>
      </div>
      <div className="sr-only">(viewer: {meId})</div>
    </div>
  );
}

function Thread({
  row,
  meId,
  meDisplayName,
  onBlock,
  detailsRef,
  isDemo = false,
  unread = 0,
  onOpenConversation,
}: {
  row: Row;
  meId: string;
  meDisplayName: string;
  onBlock: () => void;
  detailsRef?: (el: HTMLDetailsElement | null) => void;
  isDemo?: boolean;
  /**
   * Unread message count addressed to `meId` and not yet marked read.
   * Optional so container embeddings can omit it; defaults to 0.
   * Owner-authorised Phase C 2026-12-28.
   */
  unread?: number;
  /**
   * Decision 10, Option Ia. When provided, tapping the <summary>
   * intercepts the default <details> toggle and routes to the
   * surrounding container's Chat tab instead. When omitted
   * (standalone `/inbox` route), the inline <details> expansion
   * remains the historical behaviour.
   */
  onOpenConversation?: (row: Row) => void;
}) {
  // Draft persistence (Phase D2, owner-authorised 2026-12-28). Per-conversation
  // localStorage key — survives refresh but stays device-local. Demo rows
  // never persist (prefix guard). Guard every window access so SSR is safe.
  const draftKey = `nex:chat:draft:${row.conversation.id}`;
  const [text, setText] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    if (row.conversation.id.startsWith('demo_conv_') || isDemo) return '';
    try { return window.localStorage.getItem(draftKey) ?? ''; } catch { return ''; }
  });
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (isDemo || row.conversation.id.startsWith('demo_conv_')) return;
    try {
      if (text.length === 0) window.localStorage.removeItem(draftKey);
      else window.localStorage.setItem(draftKey, text);
    } catch {
      /* quota exhausted or storage disabled — fail silently */
    }
  }, [text, draftKey, isDemo, row.conversation.id]);

  const [msgs, setMsgs] = useState(row.messages);
  // Reflect polled server updates into the thread's local message list
  // whenever the parent passes a refreshed row (poll merge). We trust
  // the server order; local optimistic appends have already been
  // reconciled by a previous poll before this effect fires.
  useEffect(() => {
    setMsgs(row.messages);
  }, [row.messages]);
  const [isPending, startTransition] = useTransition();
  const [callOpen, setCallOpen] = useState(false);
  const [attachBusy, setAttachBusy] = useState(false);
  const [attachError, setAttachError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Mint a stable client-side idempotency token per POST. Format is a
  // low-collision random string — we only need per-conversation uniqueness
  // for the dedup window on the server. Owner-authorised Phase B 2026-12-28.
  function mintClientMessageId(): string {
    const rnd = (typeof crypto !== 'undefined' && 'randomUUID' in crypto)
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
    return `cmid_${rnd}`;
  }

  function send(bodyOverride?: string, attachment?: { kind: 'image'; url: string; mimeType?: string; width?: number; height?: number; sizeBytes?: number }) {
    const body = (bodyOverride ?? text).trim();
    if (!body && !attachment) return;
    if (!bodyOverride) setText('');
    // Preview-mode: echo locally only; never hit the server. After a
    // short beat, append a demo reply (slash commands trigger the
    // matching message type so the admin can exercise each renderer).
    if (isDemo) {
      const mineMsg = {
        id: `demo-local-${Date.now()}`,
        senderUserId: meId,
        body,
        createdAt: new Date().toISOString(),
      };
      setMsgs((prev) => [...prev, mineMsg]);
      setTimeout(() => {
        const reply = makeDemoResponder(body, `demo-reply-${Date.now()}`, new Date().toISOString());
        setMsgs((prev) => [...prev, reply]);
      }, 900);
      return;
    }
    const clientMessageId = mintClientMessageId();
    startTransition(async () => {
      // Owner reply: simulate by hitting the messages endpoint as the owner.
      // Since our API uses the visitor (= caller) as sender, this works when
      // the owner is logged in; their id becomes the sender, and the
      // conversation already exists. clientMessageId lets the server
      // dedup a retry of the exact same POST.
      const r = await fetch('/api/messages', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({
          ownerUserId: row.conversation.visitorUserId,
          body: body || ' ', // The API requires body.min(1); whitespace stands in for pure-attachment sends.
          clientMessageId,
          ...(attachment ? { attachment } : {}),
        }),
      });
      if (r.ok) {
        const data = await r.json() as { message: { id: string; senderUserId: string; body: string; createdAt: string; readAt?: string } };
        setMsgs((prev) => [...prev, data.message]);
      }
    });
  }

  async function handleAttachmentPick(ev: React.ChangeEvent<HTMLInputElement>) {
    const file = ev.target.files?.[0];
    // Always reset the input so picking the same file twice still fires change.
    ev.target.value = '';
    if (!file) return;
    setAttachError(null);
    setAttachBusy(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const up = await fetch('/api/upload/live-media', {
        method: 'POST',
        credentials: 'include',
        body: form,
      });
      if (!up.ok) {
        const j = await up.json().catch(() => ({ error: 'upload_failed' }));
        setAttachError(typeof j.error === 'string' ? j.error : 'upload_failed');
        return;
      }
      const data = await up.json() as {
        ok: boolean;
        src: string;
        mimeType?: string;
        kind?: 'image' | 'video';
        width?: number;
        height?: number;
        sizeBytes?: number;
      };
      if (!data.ok || !data.src) {
        setAttachError('upload_failed');
        return;
      }
      // /api/messages only accepts image attachments today (see route
      // comments). Reject videos at the UI with an honest message rather
      // than letting the API 415 after the upload has already succeeded.
      if (data.kind && data.kind !== 'image') {
        setAttachError('videos_not_supported_yet');
        return;
      }
      send('', {
        kind: 'image',
        url: data.src,
        mimeType: data.mimeType,
        width: data.width,
        height: data.height,
        sizeBytes: data.sizeBytes,
      });
    } catch {
      setAttachError('network_error');
    } finally {
      setAttachBusy(false);
    }
  }

  // Server stores attachments as a sentinel on the message body:
  // "<text>\n[📷 photo] /uploads/live-media/..."  — we need to split
  // the trailing URL off and render it as an image. Legacy inline-data
  // photos (data: URLs) are still supported via the dataPrefix branch.
  const photoPrefix = '[📷 photo]\n';
  const photoUrlSentinel = '\n[📷 photo] ';
  function splitAttachment(body: string): { text: string; imgUrl: string | null } {
    const idx = body.lastIndexOf(photoUrlSentinel);
    if (idx === -1) return { text: body, imgUrl: null };
    const url = body.slice(idx + photoUrlSentinel.length).trim();
    if (!url.startsWith('/uploads/live-media/')) return { text: body, imgUrl: null };
    return { text: body.slice(0, idx), imgUrl: url };
  }
  return (
    <details ref={detailsRef} className="px-4 py-3 border-b border-ink-100" open>
      <summary
        className="cursor-pointer text-sm"
        onClick={onOpenConversation ? (e) => { e.preventDefault(); onOpenConversation(row); } : undefined}
      >
        <span className="font-semibold">{row.visitor?.displayName ?? 'NEX Guest'}</span>
        {isDemo && (
          <span className="ml-2 inline-block align-middle text-[9px] font-bold uppercase tracking-wide rounded-full bg-brand-500 text-white px-1.5 py-0.5">Demo</span>
        )}
        <span className="text-ink-400 ml-2 font-mono text-xs">{row.visitor?.nexId}</span>
        {unread > 0 && (
          <span
            aria-label={`${unread} unread`}
            data-testid="inbox-unread-count"
            className="ml-2 inline-flex items-center justify-center min-w-[18px] h-[18px] rounded-full bg-brand-500 text-white text-[10px] font-bold px-1.5 align-middle"
          >
            {unread > 99 ? '99+' : unread}
          </span>
        )}
      </summary>
      <div className="mt-2 flex flex-col bg-white rounded-lg max-h-72 overflow-y-auto">
        {msgs.map((m, i) => {
          const mine = m.senderUserId === meId;
          const prev = i > 0 ? msgs[i - 1] : undefined;
          const next = i < msgs.length - 1 ? msgs[i + 1] : undefined;
          const showDate = !prev || !isSameDay(prev.createdAt, m.createdAt);
          const sameAsPrev = !!prev && prev.senderUserId === m.senderUserId && !showDate;
          const sameAsNext = !!next && next.senderUserId === m.senderUserId && isSameDay(next.createdAt, m.createdAt);
          const isFirstOfGroup = !sameAsPrev;
          const isLastOfGroup = !sameAsNext;

          // Bubble-free inline inner: only structured cards (quote /
          // connection) and photo keep their own containers; plain
          // text renders as a clean paragraph inside the row.
          let inner: React.ReactNode;
          if (m.body.startsWith(photoPrefix)) {
            const dataUrl = m.body.slice(photoPrefix.length);
            if (dataUrl.startsWith('data:image/')) {
              inner = (
                <div className="mt-1 rounded-lg overflow-hidden max-w-[260px]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={dataUrl} alt="Shared photo" className="block w-full h-auto" />
                </div>
              );
            }
          }
          if (!inner) {
            // URL-reference photo sentinel (owner-authorised Phase D 2026-12-28).
            // The server packs `attachment.url` as a trailing newline-prefixed
            // sentinel so the sidecar JSON model stays one string per message.
            const { text, imgUrl } = splitAttachment(m.body);
            if (imgUrl) {
              inner = (
                <div className="mt-1 space-y-1">
                  {text && (
                    <div className="whitespace-pre-wrap break-words text-[15px]">{text}</div>
                  )}
                  <div className="rounded-lg overflow-hidden max-w-[260px]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imgUrl} alt="Shared photo" className="block w-full h-auto" />
                  </div>
                </div>
              );
            }
          }
          if (!inner && m.body.startsWith('[QUOTE_REQUEST]')) {
            inner = <QuoteRequestCard mine={mine} body={m.body} />;
          }
          if (!inner && m.body.startsWith('[CONNECTION_REQUEST]')) {
            inner = <ConnectionRequestCard mine={mine} body={m.body} />;
          }
          if (!inner && m.body.startsWith('[CONNECTION_STATUS]')) {
            inner = <ConnectionStatusCard mine={mine} body={m.body} />;
          }
          if (!inner) {
            inner = (
              <div className="whitespace-pre-wrap break-words text-[15px]">
                {m.body}
              </div>
            );
          }

          return (
            <div key={m.id} className="contents">
              {showDate && <DateSeparator iso={m.createdAt} />}
              <BubbleShell
                mine={mine}
                createdAt={m.createdAt}
                readAt={m.readAt}
                isFirstOfGroup={isFirstOfGroup}
                isLastOfGroup={isLastOfGroup}
                showSender={isFirstOfGroup}
                senderName={mine ? meDisplayName : (row.visitor?.displayName ?? 'NEX Guest')}
              >
                {inner}
              </BubbleShell>
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex items-center gap-2">
        <CallCentreTriggerButton onClick={() => setCallOpen(true)} />
        {/* Attachment picker (Phase D1, owner-authorised 2026-12-28). Posts
            to /api/upload/live-media which enforces the claimed-user +
            MIME + size gates; we then send a message whose attachment
            field names the returned URL. Hidden input keeps the chrome
            tidy on mobile. */}
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="hidden"
          data-testid="chat-attach-input"
          onChange={handleAttachmentPick}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          disabled={attachBusy || isDemo}
          aria-label="Attach image"
          title="Attach image"
          data-testid="chat-attach-button"
          className="px-2 py-2 rounded-md border border-ink-200 text-ink-700 text-xs disabled:opacity-40"
        >
          {attachBusy ? '…' : '📎'}
        </button>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply…" className="flex-1 px-2 py-2 rounded-md border border-ink-200 text-sm" />
        <button onClick={() => send()} disabled={isPending || !text.trim()} className="px-3 py-1 rounded-md bg-brand-500 text-white text-sm disabled:opacity-40">Send</button>
        <button onClick={onBlock} className="px-2 py-1 rounded-md border border-ink-200 text-xs text-off">Block</button>
      </div>
      {attachError && (
        <div role="status" aria-live="polite" className="mt-1 text-[11px] text-off">
          Could not attach image: {attachError}
        </div>
      )}
      {/* Inbox has multiple threads stacked, so render the panel as a fixed
          overlay bound to this thread. Preserves the open conversation
          underneath — thread state is retained in React state. */}
      {callOpen && (
        <div className="fixed inset-0 z-40 bg-black/30 grid place-items-stretch">
          <div className="relative max-w-md w-full h-full mx-auto bg-white">
            <CallCentre
              open
              onClose={() => setCallOpen(false)}
              onCapture={(dataUrl) => { setCallOpen(false); send(`[📷 photo]\n${dataUrl}`); }}
              peerName={row.visitor?.displayName ?? 'NEX Guest'}
            />
          </div>
        </div>
      )}
    </details>
  );
}
