'use client';

/**
 * ChatDemoClient — client-side chat preview for the Creator Services
 * demo handoff. Reads the handoff state from sessionStorage, renders:
 *
 *   - A service-context "pinned header" the chat opens on (reminds both
 *     parties of the package in play).
 *   - The customer's opener message.
 *   - An auto-generated creator reply ("Got it — let me take a look…")
 *     to make the conversation feel real.
 *   - A functional composer; new messages are appended to local state.
 *
 * Nothing persists past the tab lifetime. Nothing hits /api/messages.
 */
import { useEffect, useRef, useState } from 'react';
import {
  getDemoPackageById,
  formatDemoPrice,
  type DemoCreatorService,
  type DemoServicePackage,
} from '@/lib/demo/creator-services';

interface Props {
  conversationId: string;
}

interface Msg {
  id: string;
  from: 'customer' | 'creator';
  body: string;
  at: string;
}

interface HandoffState {
  serviceId: string;
  packageId: string;
  openerBody: string;
  createdAt: string;
}

export function ChatDemoClient({ conversationId }: Props) {
  const [state, setState] = useState<{
    service: DemoCreatorService;
    pkg: DemoServicePackage;
    opener: Msg;
    reply: Msg;
  } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [draft, setDraft] = useState('');
  const bottomRef = useRef<HTMLDivElement | null>(null);

  // Hydrate from sessionStorage
  useEffect(() => {
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(`nex:demo:conv:${conversationId}`);
    } catch {
      /* storage disabled */
    }
    if (!raw) {
      setNotFound(true);
      return;
    }
    const parsed = JSON.parse(raw) as HandoffState;
    const match = getDemoPackageById(parsed.serviceId, parsed.packageId);
    if (!match) {
      setNotFound(true);
      return;
    }
    const openerAt = new Date(parsed.createdAt).toISOString();
    const replyAt = new Date(new Date(parsed.createdAt).getTime() + 90_000).toISOString();
    const opener: Msg = {
      id: 'opener',
      from: 'customer',
      body: parsed.openerBody,
      at: openerAt,
    };
    const reply: Msg = {
      id: 'auto_reply',
      from: 'creator',
      body:
        `Hi — thanks for reaching out! Happy to take on the ${match.pkg.label}. ` +
        `Can you share the brief and your target delivery date so I can confirm the timeline?`,
      at: replyAt,
    };
    setState({ service: match.service, pkg: match.pkg, opener, reply });
    setMsgs([opener, reply]);
  }, [conversationId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs.length]);

  function handleSend() {
    const body = draft.trim();
    if (!body) return;
    const msg: Msg = {
      id: `m_${Date.now()}`,
      from: 'customer',
      body,
      at: new Date().toISOString(),
    };
    setMsgs((prev) => [...prev, msg]);
    setDraft('');
  }

  if (notFound) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-ink-600">
        <p>This demo chat link has expired (session storage was cleared).</p>
        <a
          href="/demo/creator-services"
          className="mt-3 inline-block text-brand-600 underline"
        >
          Return to the demo feed
        </a>
      </div>
    );
  }
  if (!state) {
    return (
      <div className="mx-auto max-w-xl px-4 py-10 text-center text-sm text-ink-500">
        Loading chat…
      </div>
    );
  }

  const { service, pkg } = state;

  return (
    <div className="mx-auto flex max-w-xl flex-1 flex-col">
      {/* Service-context header — the chat opens on this */}
      <section className="mx-4 mt-4 overflow-hidden rounded-2xl border border-ink-100 bg-white">
        <div className="flex items-center gap-3 border-b border-ink-100 bg-ink-50/40 px-4 py-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={service.creator.profileImage}
            alt=""
            className="h-10 w-10 rounded-full border border-ink-100 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold text-ink-900">
              {service.creator.displayName}
            </div>
            <div className="text-xs text-ink-500">{service.creator.handle}</div>
          </div>
        </div>
        <div className="px-4 py-3">
          <div className="text-[10px] font-bold uppercase tracking-wider text-brand-600">
            Hire enquiry opener
          </div>
          <div className="mt-0.5 text-sm font-semibold text-ink-900">
            {service.product.name}
          </div>
          <div className="mt-2 inline-flex items-center gap-2 rounded-full border border-brand-500/40 bg-brand-500/5 px-3 py-1 text-xs text-ink-700">
            <span className="font-semibold text-brand-600">{pkg.label}</span>
            <span aria-hidden>·</span>
            <span>{formatDemoPrice(pkg.priceMinor)}</span>
            <span aria-hidden>·</span>
            <span>{pkg.turnaround}</span>
          </div>
          <p className="mt-2 text-[11px] leading-snug text-ink-500">
            0% NEX commission · Agreement is direct between customer and creator
          </p>
        </div>
      </section>

      {/* Messages */}
      <section
        aria-label="Conversation"
        className="mt-3 flex-1 space-y-2 overflow-y-auto px-4 pb-4"
      >
        {msgs.map((m) => (
          <MessageBubble key={m.id} msg={m} creatorName={service.creator.displayName} />
        ))}
        <div ref={bottomRef} />
      </section>

      {/* Composer */}
      <footer className="sticky bottom-0 border-t border-ink-100 bg-white">
        <div className="mx-auto flex max-w-xl items-end gap-2 px-4 py-3">
          <textarea
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
              }
            }}
            placeholder="Reply…"
            rows={1}
            className="flex-1 resize-none rounded-full border border-ink-100 px-4 py-2 text-sm outline-none focus:border-brand-500"
            aria-label="Message composer"
          />
          <button
            type="button"
            onClick={handleSend}
            disabled={!draft.trim()}
            data-testid="chat-send"
            className="rounded-full bg-brand-500 px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.3)] disabled:opacity-50"
          >
            Send
          </button>
        </div>
        <p className="pb-3 text-center text-[10px] text-ink-400">
          Demo chat · messages are not saved
        </p>
      </footer>
    </div>
  );
}

function MessageBubble({ msg, creatorName }: { msg: Msg; creatorName: string }) {
  const mine = msg.from === 'customer';
  return (
    <div className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
      <div className="max-w-[75%]">
        {!mine && (
          <div className="mb-0.5 text-[10px] font-medium text-ink-500">{creatorName}</div>
        )}
        <div
          className={[
            'rounded-2xl px-3 py-2 text-sm leading-snug',
            mine
              ? 'bg-brand-500 text-white rounded-br-md'
              : 'bg-white border border-ink-100 text-ink-900 rounded-bl-md',
          ].join(' ')}
        >
          {msg.body}
        </div>
        <div className="mt-0.5 text-right text-[10px] text-ink-400">
          {new Date(msg.at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </div>
      </div>
    </div>
  );
}
