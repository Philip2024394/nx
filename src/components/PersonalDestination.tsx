'use client';
import { useEffect, useRef, useState, useTransition } from 'react';
import type { NexUser, Product } from '@/lib/types';
import Avatar from './Avatar';
import { flagEmoji } from '@/lib/flags';

type Tab = 'chat' | 'shop' | 'profile' | 'about' | 'location';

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
  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/${owner.slug}` : `/${owner.slug}`;

  return (
    <div className="min-h-screen max-w-md mx-auto flex flex-col bg-white">
      {/* HEADER */}
      <header className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-ink-100">
        <div className="flex items-center gap-3 px-3 py-2.5">
          <Avatar name={owner.displayName} src={owner.profileImage} size={44} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 text-ink-900">
              <span className="font-semibold truncate">{owner.displayName}</span>
              <span aria-label={`Country ${owner.country ?? ''}`}>{flagEmoji(owner.country)}</span>
            </div>
            <div className="text-xs text-ink-400 font-mono">@{owner.slug}</div>
          </div>
          <select
            aria-label="Display currency"
            value={currency}
            onChange={(e) => setCurrency(e.target.value)}
            className="text-xs border border-ink-200 rounded-md px-2 py-1 bg-white"
          >
            <option value="GBP">GBP</option>
            <option value="USD">USD</option>
            <option value="IDR">IDR</option>
            <option value="EUR">EUR</option>
          </select>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            aria-label="Menu"
            className="p-2 rounded-md hover:bg-ink-50"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <line x1="3" y1="6" x2="21" y2="6" /><line x1="3" y1="12" x2="21" y2="12" /><line x1="3" y1="18" x2="21" y2="18" />
            </svg>
          </button>
        </div>
        {menuOpen && <BurgerMenu shareUrl={shareUrl} owner={owner} visitor={visitor} onClose={() => setMenuOpen(false)} />}

        {/* 4 PRIMARY NAV ICONS (above the chat container) */}
        <nav className="grid grid-cols-4 border-t border-ink-100">
          <NavIcon label="SHOP" active={tab === 'shop'} onClick={() => setTab('shop')} icon="shop" />
          <NavIcon label="PROFILE" active={tab === 'profile'} onClick={() => setTab('profile')} icon="profile" />
          <NavIcon label="ABOUT" active={tab === 'about'} onClick={() => setTab('about')} icon="about" />
          <NavIcon label="LOCATION" active={tab === 'location'} onClick={() => setTab('location')} icon="location" />
        </nav>
      </header>

      {/* BODY */}
      <section className="flex-1 flex flex-col">
        {tab === 'chat' && <ChatView owner={owner} visitor={visitor} />}
        {tab === 'shop' && <ShopView products={products} currency={currency} owner={owner} visitor={visitor} />}
        {tab === 'profile' && <ProfileView owner={owner} />}
        {tab === 'about' && <AboutView owner={owner} />}
        {tab === 'location' && <LocationView owner={owner} />}
      </section>

      {/* Persistent "chat" switch so visitors can jump back to the conversation. */}
      {tab !== 'chat' && (
        <button
          className="fixed bottom-4 right-4 bg-brand-500 text-white rounded-full px-4 py-3 shadow-soft font-medium z-20"
          onClick={() => setTab('chat')}
        >
          Chat
        </button>
      )}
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
      className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold transition
        ${active ? 'text-brand-500 border-b-2 border-brand-500' : 'text-ink-400 hover:text-ink-700 border-b-2 border-transparent'}`}
      aria-current={active ? 'page' : undefined}
    >
      <IconGlyph kind={icon} />
      {label}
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
function ChatView({ owner, visitor }: { owner: NexUser; visitor: NexUser }) {
  const [messages, setMessages] = useState<{ id: string; mine: boolean; body: string; createdAt: string }[]>([]);
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [status, setStatus] = useState<'pending' | 'accepted' | 'declined' | 'blocked' | null>(null);
  const [text, setText] = useState('');
  const [isPending, startTransition] = useTransition();
  const [presence, setPresence] = useState<'online' | 'offline' | 'unknown'>('unknown');
  const scrollRef = useRef<HTMLDivElement | null>(null);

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

  function send() {
    if (!canSend) return;
    const body = text.trim();
    setText('');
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
      <div className={`flex-1 flex flex-col rounded-xl2 bg-ink-50 ${rimClass} min-h-[55vh]`}>
        <div ref={scrollRef} className="flex-1 overflow-y-auto chat-scroll p-4 flex flex-col gap-2">
          {messages.length === 0 && (
            <div className="text-center text-xs text-ink-400 mt-4">
              Say hi to {owner.displayName}. Your first message creates a request.
            </div>
          )}
          {messages.map((m) => (
            <div key={m.id} className={`max-w-[80%] px-3 py-2 rounded-2xl text-sm ${m.mine ? 'self-end bg-brand-500 text-white' : 'self-start bg-white border border-ink-100'}`}>
              {m.body}
            </div>
          ))}
          {status === 'pending' && messages.length > 0 && (
            <div className="self-center text-[11px] text-ink-400 mt-2">Waiting for {owner.displayName} to accept the request…</div>
          )}
          {status === 'declined' && <div className="self-center text-[11px] text-off">Your request was declined.</div>}
          {status === 'blocked' && <div className="self-center text-[11px] text-off">You cannot message this person.</div>}
        </div>
        <div className="p-2 border-t border-ink-100 bg-white rounded-b-xl2 flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
            placeholder={`Message ${owner.displayName}…`}
            className="flex-1 px-3 py-2 rounded-xl border border-ink-200 outline-none focus:border-brand-500"
          />
          <button
            onClick={send}
            disabled={!canSend}
            className="px-4 py-2 rounded-xl bg-brand-500 text-white font-medium disabled:opacity-40"
          >
            Send
          </button>
        </div>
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
// Shop / Profile / About / Location views
// ---------------------------------------------------------------------------
function ShopView({ products, currency, owner, visitor }: { products: Product[]; currency: string; owner: NexUser; visitor: NexUser }) {
  if (products.length === 0) {
    return <div className="p-6 text-sm text-ink-400">{owner.displayName} hasn&apos;t published any products yet.</div>;
  }
  return (
    <div className="p-3 grid grid-cols-2 gap-3">
      {products.map((p) => (
        <ProductCard key={p.id} product={p} currency={currency} ownerUserId={owner.id} visitorUserId={visitor.id} />
      ))}
    </div>
  );
}

function ProductCard({ product, currency, ownerUserId, visitorUserId }: { product: Product; currency: string; ownerUserId: string; visitorUserId: string }) {
  const price = (product.priceMinor / 100).toFixed(2);
  const sym = currency === 'GBP' ? '£' : currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '';
  async function enquire() {
    const body = `Hi, I'd like to ask about: ${product.name}`;
    await fetch('/api/messages', {
      method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ ownerUserId, body }),
    });
    alert('Message sent. The seller will see it in their inbox.');
  }
  const viewingOwn = visitorUserId === ownerUserId;
  return (
    <div className="rounded-xl bg-white border border-ink-100 overflow-hidden flex flex-col">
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
            <span className="text-[10px] text-ink-300 ml-1">{product.currency === currency ? '' : `· paid in ${product.currency}`}</span>
          </div>
          {!viewingOwn && (
            <button onClick={enquire} className="text-xs rounded-md bg-brand-500 text-white px-2 py-1">
              Ask
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ProfileView({ owner }: { owner: NexUser }) {
  return (
    <div className="p-5 flex flex-col items-center text-center gap-3">
      <Avatar name={owner.displayName} src={owner.profileImage} size={96} />
      <div>
        <div className="text-xl font-semibold">{owner.displayName}</div>
        <div className="text-sm text-ink-400 font-mono">{owner.nexId} · @{owner.slug}</div>
        <div className="text-sm mt-1">{flagEmoji(owner.country)} {owner.country ?? ''}</div>
      </div>
      {owner.about && <p className="text-sm text-ink-600 max-w-xs">{owner.about}</p>}
    </div>
  );
}

function AboutView({ owner }: { owner: NexUser }) {
  return (
    <div className="p-5">
      <h2 className="text-lg font-semibold">About {owner.displayName}</h2>
      <p className="mt-2 text-sm text-ink-600 whitespace-pre-wrap">
        {owner.about ?? 'No description yet.'}
      </p>
    </div>
  );
}

function LocationView({ owner }: { owner: NexUser }) {
  if (!owner.location?.enabled) {
    return <div className="p-5 text-sm text-ink-400">{owner.displayName} has not shared a location.</div>;
  }
  return (
    <div className="p-5 text-sm">
      <div className="font-semibold">Location</div>
      <div className="mt-1 text-ink-600">
        {owner.location.city ?? ''}{owner.location.city && owner.location.region ? ', ' : ''}{owner.location.region ?? ''}
      </div>
      <div className="mt-2 text-xs text-ink-400">Shared voluntarily by the account owner. No live or private address.</div>
    </div>
  );
}

function BurgerMenu({ shareUrl, owner, visitor, onClose }: { shareUrl: string; owner: NexUser; visitor: NexUser; onClose: () => void }) {
  async function copyShare() {
    try { await navigator.clipboard.writeText(shareUrl); alert('Link copied'); } catch { alert(shareUrl); }
    onClose();
  }
  function addToHomeScreen() {
    alert(
      'To add this NEX destination to your home screen:\n\n' +
      '· iOS Safari: Share → Add to Home Screen\n' +
      '· Android Chrome: Menu → Install app / Add to Home screen\n\n' +
      'The shortcut will open ' + shareUrl + ' directly.'
    );
    onClose();
  }
  return (
    <div className="absolute right-2 top-14 z-20 w-60 rounded-xl bg-white shadow-soft border border-ink-100 py-1 text-sm">
      <a className="block px-3 py-2 hover:bg-ink-50" href="/me">Account settings</a>
      <button className="w-full text-left block px-3 py-2 hover:bg-ink-50" onClick={copyShare}>Share this NEX link</button>
      <button className="w-full text-left block px-3 py-2 hover:bg-ink-50" onClick={addToHomeScreen}>Add to home screen</button>
      <a className="block px-3 py-2 hover:bg-ink-50" href="/inbox">Your inbox</a>
      {visitor.state === 'guest' && <a className="block px-3 py-2 hover:bg-ink-50 text-brand-500 font-medium" href="/claim">Claim my NEX ID</a>}
      <div className="border-t border-ink-100 my-1" />
      <div className="px-3 py-2 text-xs text-ink-400">
        Viewing: <span className="font-mono">{owner.nexId}</span>
      </div>
    </div>
  );
}
