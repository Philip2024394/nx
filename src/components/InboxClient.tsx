'use client';
import { useEffect, useMemo, useRef, useState, useTransition } from 'react';
import Link from 'next/link';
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
  const Wrapper = embedded
    ? ({ children }: { children: React.ReactNode }) => <>{children}</>
    : ({ children }: { children: React.ReactNode }) => (
        <main className="min-h-screen max-w-md mx-auto bg-white/60 backdrop-blur-sm">
          {children}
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
  onOpenConversation,
}: {
  row: Row;
  meId: string;
  meDisplayName: string;
  onBlock: () => void;
  detailsRef?: (el: HTMLDetailsElement | null) => void;
  isDemo?: boolean;
  /**
   * Decision 10, Option Ia. When provided, tapping the <summary>
   * intercepts the default <details> toggle and routes to the
   * surrounding container's Chat tab instead. When omitted
   * (standalone `/inbox` route), the inline <details> expansion
   * remains the historical behaviour.
   */
  onOpenConversation?: (row: Row) => void;
}) {
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState(row.messages);
  const [isPending, startTransition] = useTransition();
  const [callOpen, setCallOpen] = useState(false);
  function send(bodyOverride?: string) {
    const body = (bodyOverride ?? text).trim();
    if (!body) return;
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
    startTransition(async () => {
      // Owner reply: simulate by hitting the messages endpoint as the owner.
      // Since our API uses the visitor (= caller) as sender, this works when
      // the owner is logged in; their id becomes the sender, and the
      // conversation already exists.
      const r = await fetch('/api/messages', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ ownerUserId: row.conversation.visitorUserId, body }),
      });
      if (r.ok) {
        const data = await r.json() as { message: { id: string; senderUserId: string; body: string; createdAt: string; readAt?: string } };
        setMsgs((prev) => [...prev, data.message]);
      }
    });
  }
  const photoPrefix = '[📷 photo]\n';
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
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply…" className="flex-1 px-2 py-2 rounded-md border border-ink-200 text-sm" />
        <button onClick={() => send()} disabled={isPending || !text.trim()} className="px-3 py-1 rounded-md bg-brand-500 text-white text-sm disabled:opacity-40">Send</button>
        <button onClick={onBlock} className="px-2 py-1 rounded-md border border-ink-200 text-xs text-off">Block</button>
      </div>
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
