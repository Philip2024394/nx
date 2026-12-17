'use client';
import { useMemo, useState, useTransition } from 'react';

interface MeLite { id: string; nexId: string; displayName: string; state: string }
interface Row {
  conversation: { id: string; ownerUserId: string; visitorUserId: string; status: string; firstMessagePreview: string; lastMessageAt: string };
  visitor: { nexId: string; displayName: string; state: string } | null;
  messages: { id: string; senderUserId: string; body: string; createdAt: string }[];
}

export default function InboxClient({ me, rows }: { me: MeLite; rows: Row[] }) {
  const [state, setState] = useState<Row[]>(rows);
  const pending = useMemo(() => state.filter((r) => r.conversation.status === 'pending'), [state]);
  const active = useMemo(() => state.filter((r) => r.conversation.status === 'accepted'), [state]);
  const archived = useMemo(() => state.filter((r) => ['declined', 'blocked'].includes(r.conversation.status)), [state]);

  function updateStatus(id: string, next: 'accepted' | 'declined' | 'blocked') {
    fetch(`/api/conversations/${id}/status`, {
      method: 'PATCH', headers: { 'content-type': 'application/json' }, credentials: 'include',
      body: JSON.stringify({ status: next }),
    }).then((r) => r.ok && r.json()).then((d) => {
      if (!d) return;
      setState((prev) => prev.map((r) => (r.conversation.id === id ? { ...r, conversation: { ...r.conversation, status: next } } : r)));
    });
  }

  return (
    <main className="min-h-screen max-w-md mx-auto bg-white">
      <header className="sticky top-0 bg-white border-b border-ink-100 px-4 py-3">
        <div className="flex items-baseline justify-between">
          <h1 className="text-lg font-bold">Your inbox</h1>
          <a href="/" className="text-xs text-brand-500">Home</a>
        </div>
        <div className="text-xs text-ink-400 font-mono">{me.nexId} · {me.state === 'guest' ? 'NEX Guest' : me.displayName}</div>
      </header>

      {pending.length > 0 && (
        <Section title={`New requests (${pending.length})`}>
          {pending.map((r) => (
            <RequestBanner key={r.conversation.id} row={r} meId={me.id} onAccept={() => updateStatus(r.conversation.id, 'accepted')} onDecline={() => updateStatus(r.conversation.id, 'declined')} onBlock={() => updateStatus(r.conversation.id, 'blocked')} />
          ))}
        </Section>
      )}

      <Section title="Active conversations">
        {active.length === 0 ? <Empty text="No accepted conversations yet." /> : active.map((r) => <Thread key={r.conversation.id} row={r} meId={me.id} onBlock={() => updateStatus(r.conversation.id, 'blocked')} />)}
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
    </main>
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

function Thread({ row, meId, onBlock }: { row: Row; meId: string; onBlock: () => void }) {
  const [text, setText] = useState('');
  const [msgs, setMsgs] = useState(row.messages);
  const [isPending, startTransition] = useTransition();
  function send() {
    if (!text.trim()) return;
    const body = text.trim();
    setText('');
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
        const data = await r.json() as { message: { id: string; senderUserId: string; body: string; createdAt: string } };
        setMsgs((prev) => [...prev, data.message]);
      }
    });
  }
  return (
    <details className="px-4 py-3 border-b border-ink-100" open>
      <summary className="cursor-pointer text-sm">
        <span className="font-semibold">{row.visitor?.displayName ?? 'NEX Guest'}</span>
        <span className="text-ink-400 ml-2 font-mono text-xs">{row.visitor?.nexId}</span>
      </summary>
      <div className="mt-2 flex flex-col gap-1 bg-ink-50 rounded-lg p-2 max-h-72 overflow-y-auto">
        {msgs.map((m) => (
          <div key={m.id} className={`max-w-[80%] px-2 py-1 rounded-lg text-sm ${m.senderUserId === meId ? 'self-end bg-brand-500 text-white' : 'self-start bg-white border border-ink-100'}`}>
            {m.body}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-2">
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply…" className="flex-1 px-2 py-1 rounded-md border border-ink-200 text-sm" />
        <button onClick={send} disabled={isPending || !text.trim()} className="px-3 py-1 rounded-md bg-brand-500 text-white text-sm disabled:opacity-40">Send</button>
        <button onClick={onBlock} className="px-2 py-1 rounded-md border border-ink-200 text-xs text-off">Block</button>
      </div>
    </details>
  );
}
