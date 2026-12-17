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

type Tab = 'chat' | 'shop' | 'profile' | 'about' | 'location' | 'translator';

interface Props {
  owner: NexUser;
  visitor: NexUser;
  products: Product[];
}

/**
 * Personal destination — the shared header + 4 navigation icons + tab body.
 * The chat tab is the default. SHOP / PROFILE / ABOUT / LOCATION switch the
 * body only; the header and the owner's identity stay fixed.
 */
export default function PersonalDestination({ owner, visitor, products }: Props) {
  const [tab, setTab] = useState<Tab>('chat');
  const [currency, setCurrency] = useState<string>(owner.currencyPref);
  const [menuOpen, setMenuOpen] = useState(false);
  // Incremented every time the SHOP nav icon is clicked; passed to ShopView
  // so a tap on SHOP while cart/detail/form is open reliably returns to the
  // product list.
  const [shopResetKey, setShopResetKey] = useState(0);
  const [, setTranslatorActive] = useTranslatorActive();
  const [translatorToast, setTranslatorToast] = useState(false);
  // Home-screen shortcut modal — opened from BurgerMenu for this owner.
  const [hsInvite, setHsInvite] = useState<InviteContact | null>(null);
  // Contacts drawer — floating 3-dot button on the chat view opens it.
  const [contactsOpen, setContactsOpen] = useState(false);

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
    <div className="min-h-screen max-w-md mx-auto flex flex-col md:min-h-[calc(100vh-3rem)] md:my-6 md:rounded-2xl md:overflow-hidden md:shadow-2xl">
      {/* HEADER — transparent so the body wallpaper reaches the very top of
          the app; header controls carry their own opaque pills/buttons so
          they remain legible against the image. */}
      <header className="sticky top-0 z-10">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <Avatar name={owner.displayName} src={owner.profileImage} size={44} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-ink-900">
              <span className="font-semibold truncate">{owner.displayName}</span>
              <span aria-label={`Country ${owner.country ?? ''}`}>{flagEmoji(owner.country)}</span>
            </div>
            {(() => {
              // Header shows the country only (no city/region) — the
              // profile page carries the full area, region and country.
              if (!owner.country) return null;
              let name = owner.country;
              try {
                name = new Intl.DisplayNames(['en'], { type: 'region' }).of(owner.country) || owner.country;
              } catch { /* fall back to code */ }
              return (
                <div className="flex items-center gap-1 text-xs text-ink-400">
                  <span className="relative inline-grid place-items-center w-4 h-4">
                    <span className="absolute inset-0 rounded-full border-2 border-off animate-ping" aria-hidden="true" />
                    <span className="absolute inset-0 rounded-full border-2 border-off opacity-60 animate-ping" style={{ animationDelay: '0.6s' }} aria-hidden="true" />
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="#EF4444" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="relative">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" fill="#ffffff" stroke="#ffffff" />
                    </svg>
                  </span>
                  <span className="truncate">{name}</span>
                </div>
              );
            })()}
          </div>
          <select
            aria-label="Display currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="text-xs border border-ink-200 rounded-md px-2 py-1 bg-white outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20 transition"
          >
            <option value="GBP">GBP</option>
            <option value="USD">USD</option>
            <option value="IDR">IDR</option>
            <option value="EUR">EUR</option>
          </select>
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
      </header>

      {/* BODY */}
      <section className="flex-1 flex flex-col">
        {tab === 'chat' && <ChatView owner={owner} visitor={visitor} onOpenContacts={() => setContactsOpen(true)} />}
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

      {/* Persistent "chat" switch so visitors can jump back to the conversation. */}
      {tab !== 'chat' && (
        <button
          className="fixed bottom-4 right-4 bg-brand-500 text-white rounded-full px-4 py-3 shadow-soft font-medium z-20 hover:bg-brand-600 active:scale-[0.97] transition"
          onClick={() => setTab('chat')}
        >
          Chat
        </button>
      )}

      <ContactsDrawer open={contactsOpen} onClose={() => setContactsOpen(false)} />

      <AddToHomeScreenModal contact={hsInvite} onClose={() => setHsInvite(null)} />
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
function ChatView({ owner, visitor, onOpenContacts }: { owner: NexUser; visitor: NexUser; onOpenContacts: () => void }) {
  const [messages, setMessages] = useState<{ id: string; mine: boolean; body: string; createdAt: string }[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [status, setStatus] = useState<'pending' | 'accepted' | 'declined' | 'blocked' | null>(null);
  const [text, setText] = useState('');
  const [isPending, startTransition] = useTransition();
  const [presence, setPresence] = useState<'online' | 'offline' | 'unknown'>('unknown');
  const [callCentreOpen, setCallCentreOpen] = useState(false);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const viewingOwnDestination = visitor.id === owner.id;

  // Load existing conversation state + presence.
  useEffect(() => {
    if (viewingOwnDestination) return;
    (async () => {
      const r = await fetch(`/api/conversations/for-owner/${owner.id}`, { credentials: 'include' });
      if (r.ok) {
        const data = await r.json() as { conversation: { id: string; status: string } | null; messages: { id: string; senderUserId: string; body: string; createdAt: string }[] };
        if (data.conversation) {
          setConversationId(data.conversation.id);
          setStatus(data.conversation.status as 'pending' | 'accepted' | 'declined' | 'blocked');
          setMessages(data.messages.map((m) => ({ id: m.id, mine: m.senderUserId === visitor.id, body: m.body, createdAt: m.createdAt })));
        }
      }
      const p = await fetch(`/api/presence/${owner.id}`, { credentials: 'include' });
      if (p.ok) {
        const pd = await p.json() as { state: 'online' | 'offline' | 'unknown' };
        setPresence(pd.state);
      }
    })();
  }, [owner.id, visitor.id, viewingOwnDestination]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length]);

  const canSend = text.trim().length > 0 && !isPending && status !== 'blocked' && status !== 'declined' && !viewingOwnDestination;

  function send(bodyOverride?: string) {
    const body = (bodyOverride ?? text).trim();
    if (!body) return;
    if (!bodyOverride && (!canSend)) return;
    if (!bodyOverride) setText('');
    startTransition(async () => {
      const r = await fetch('/api/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ ownerUserId: owner.id, body }),
      });
      if (!r.ok) return;
      const data = await r.json() as { conversation: { id: string; status: string }; message: { id: string; senderUserId: string; body: string; createdAt: string } };
      setConversationId(data.conversation.id);
      setStatus(data.conversation.status as 'pending' | 'accepted' | 'declined' | 'blocked');
      setMessages((prev) => [...prev, { id: data.message.id, mine: data.message.senderUserId === visitor.id, body: data.message.body, createdAt: data.message.createdAt }]);
    });
  }

  function sendCapturedPhoto(dataUrl: string) {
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

  const rimClass = owner.hideOnline ? 'rim-unknown' : presence === 'online' ? 'rim-online' : presence === 'offline' ? 'rim-offline' : 'rim-unknown';

  if (viewingOwnDestination) {
    return (
      <div className="p-6 text-sm text-ink-400">
        This is your own NEX destination. Share your link with people and messages will appear in your{' '}
        <a href="/inbox" className="text-brand-500 underline">inbox</a>.
      </div>
    );
  }

  return (
    <div className="flex-1 flex flex-col p-3 gap-3">
      <div className={`relative flex-1 flex flex-col rounded-xl2 bg-ink-50 ${rimClass} min-h-[55vh] overflow-hidden`}>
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
          {messages.map((m) => (
            <MessageBubble key={m.id} mine={m.mine} body={m.body} />
          ))}
          {status === 'pending' && messages.length > 0 && (
            <div className="self-center text-[11px] text-ink-400 mt-2">Waiting for {owner.displayName} to accept the request…</div>
          )}
          {status === 'declined' && <div className="self-center text-[11px] text-off">Your request was declined.</div>}
          {status === 'blocked' && <div className="self-center text-[11px] text-off">You cannot message this person.</div>}
        </div>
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
            onChange={(e) => setText(e.target.value)}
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
      <div className="text-[11px] text-ink-400 text-center">
        You are <span className="font-mono">{visitor.nexId}</span> · {visitor.state === 'guest' ? 'NEX Guest' : visitor.displayName}
        {visitor.state === 'guest' && (
          <>
            {' · '}
            <a href="/claim" className="text-brand-500 underline">Claim my NEX ID</a>
          </>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// MessageBubble — renders inline photo attachments captured by CallCentre,
// otherwise plain text. Photo messages start with "[📷 photo]\n<dataUrl>".
// ---------------------------------------------------------------------------
function MessageBubble({ mine, body }: { mine: boolean; body: string }) {
  const photoPrefix = '[📷 photo]\n';
  if (body.startsWith(photoPrefix)) {
    const dataUrl = body.slice(photoPrefix.length);
    if (dataUrl.startsWith('data:image/')) {
      return (
        <div className={`max-w-[80%] rounded-2xl overflow-hidden ${mine ? 'self-end' : 'self-start'}`}>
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
    <div className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm whitespace-pre-wrap ${mine ? 'self-end bg-brand-500 text-white' : 'self-start bg-white border border-ink-100'}`}>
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

  const [resolved, setResolved] = useState<null | 'accepted' | 'rejected' | 'failed'>(null);
  const [busy, setBusy] = useState(false);

  async function act(action: 'accept' | 'reject') {
    if (!payload.invitationId || busy) return;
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
  useEffect(() => {
    if (viewingOwn) return;
    (async () => {
      const r = await fetch(`/api/basket/${owner.id}`, { credentials: 'include' });
      if (r.ok) {
        const d = await r.json() as { hydrated: HydratedBasket };
        setBasket(d.hydrated);
      }
    })();
  }, [owner.id, viewingOwn]);

  async function refreshBasket() {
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
  async function updateQty(itemId: string, qty: number) {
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
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 rim-unknown min-h-[55vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
          <Avatar name={owner.displayName} src={owner.profileImage} size={112} />
          <div>
            <div className="text-xl font-semibold">{owner.displayName}</div>
            <div className="text-sm text-ink-400 font-mono">
              {owner.nexId}{owner.slug ? ` · @${owner.slug}` : ''}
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
                <div className="mt-1 flex items-center justify-center gap-1.5 text-sm text-ink-700">
                  <span className="relative inline-grid place-items-center w-5 h-5">
                    <span className="absolute inset-0 rounded-full border-2 border-off animate-ping" aria-hidden="true" />
                    <span className="absolute inset-0 rounded-full border-2 border-off opacity-60 animate-ping" style={{ animationDelay: '0.6s' }} aria-hidden="true" />
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="#EF4444" stroke="#EF4444" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="relative">
                      <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0118 0z" />
                      <circle cx="12" cy="10" r="3" fill="#ffffff" stroke="#ffffff" />
                    </svg>
                  </span>
                  <span>{parts.join(', ')}</span>
                  <span aria-hidden="true">{flagEmoji(owner.country)}</span>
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
 * Icons are inline SVGs on tinted brand pills; they sit on a single
 * horizontal line that wraps if necessary.
 */
function SocialIconRow({ socials, displayName }: { socials: NonNullable<NexUser['socials']>; displayName: string }) {
  const entries: Array<{ key: string; url: string; label: string; icon: React.ReactNode }> = [];
  if (socials.instagram) entries.push({ key: 'instagram', url: socials.instagram, label: 'Instagram', icon: <InstagramGlyph /> });
  if (socials.tiktok)    entries.push({ key: 'tiktok',    url: socials.tiktok,    label: 'TikTok',    icon: <TikTokGlyph /> });
  if (socials.x)         entries.push({ key: 'x',         url: socials.x,         label: 'X',         icon: <XGlyph /> });
  if (socials.facebook)  entries.push({ key: 'facebook',  url: socials.facebook,  label: 'Facebook',  icon: <FacebookGlyph /> });
  if (socials.youtube)   entries.push({ key: 'youtube',   url: socials.youtube,   label: 'YouTube',   icon: <YouTubeGlyph /> });
  if (entries.length === 0) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-2 justify-center">
      {entries.map((e) => (
        <a
          key={e.key}
          href={e.url}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`${displayName} on ${e.label}`}
          title={`${displayName} on ${e.label}`}
          className="w-10 h-10 grid place-items-center rounded-full bg-brand-500 text-white hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition"
        >
          {e.icon}
        </a>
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
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 rim-unknown min-h-[55vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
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
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 rim-unknown min-h-[55vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-5 flex flex-col items-center text-center gap-3 justify-center">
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
      <div className="relative flex-1 flex flex-col rounded-xl2 bg-ink-50 rim-unknown min-h-[55vh] overflow-hidden">
        <div className="flex-1 overflow-y-auto p-3">
          <TranslatorPanel onClose={onClose} returnTo={returnTo} />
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
}: {
  owner: NexUser;
  visitor: NexUser;
  onClose: () => void;
  onAddToHomeScreen: () => void;
  onOpenTranslator: () => void;
}) {
  const [translatorActive] = useTranslatorActive();
  // Computed at click-time so this never participates in SSR/hydration.
  function getShareUrl() {
    return `${window.location.origin}/${owner.slug}`;
  }
  async function copyShare() {
    const url = getShareUrl();
    try { await navigator.clipboard.writeText(url); alert('Link copied'); } catch { alert(url); }
    onClose();
  }
  return (
    <div className="absolute right-2 top-14 z-20 w-60 rounded-xl bg-white shadow-soft border border-ink-100 py-1 text-sm">
      <a className="block px-3 py-2 hover:bg-ink-50" href="/me">Account settings</a>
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
      <a className="block px-3 py-2 hover:bg-ink-50" href="/inbox">Your inbox</a>
      {visitor.state === 'guest' && <a className="block px-3 py-2 hover:bg-ink-50 text-brand-500 font-medium" href="/claim">Claim my NEX ID</a>}
      <div className="border-t border-ink-100 my-1" />
      <div className="px-3 py-2 text-xs text-ink-400">
        Viewing: <span className="font-mono">{owner.nexId}</span>
      </div>
    </div>
  );
}
