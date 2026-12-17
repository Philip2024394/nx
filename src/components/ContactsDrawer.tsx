'use client';
/**
 * ContactsDrawer — saved-contacts panel with mutual-consent invitations.
 *
 * Preserves Stage 1 look & interactions (Call-Centre palette, right-side
 * slide-in, search, Add-by-NEX-ID, Remove, tap-to-open-chat, Escape to
 * close). Adds:
 *
 *  - Incoming invitation section with Accept / Decline
 *  - Outgoing-pending section with Cancel
 *  - handleAdd branches on server outcome ('invitation_sent' |
 *    'auto_accepted' | 'already_pending' | 'already_contacts')
 *
 * Messaging permissions are untouched — accept/decline only controls the
 * saved-contact list visibility.
 */
import { useEffect, useRef, useState, useTransition } from 'react';
import AddToHomeScreenModal, { type InviteContact } from './AddToHomeScreenModal';
import { shouldInvite } from '@/lib/homescreen';

/**
 * Canonical NEX IDs — kept in sync with the server regex in /api/contacts.
 * NX = claimed, NG = guest. Six digits. No other codes are valid today.
 */
const NEX_ID_RX = /^(NX|NG)-\d{6}$/;

export interface ContactRow {
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  state: string;
  profileImage: string | null;
  acceptedAt: string;
}

export interface PendingRow {
  invitationId: string;
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  state: string;
  profileImage: string | null;
  createdAt: string;
}

interface ContactsPayload {
  contacts: ContactRow[];
  incoming: PendingRow[];
  outgoing: PendingRow[];
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called when the user taps an accepted contact row. */
  onOpenChat?: (c: ContactRow) => void;
}

export default function ContactsDrawer({ open, onClose, onOpenChat }: Props) {
  const [loaded, setLoaded] = useState(false);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [incoming, setIncoming] = useState<PendingRow[]>([]);
  const [outgoing, setOutgoing] = useState<PendingRow[]>([]);
  const [query, setQuery] = useState('');
  const [addValue, setAddValue] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addInfo, setAddInfo] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  // Home-screen invite — populated after a successful accept (either
  // incoming-accept or mutual auto-accept) or when the user picks
  // "Add to home screen" from a saved-contact row. Cleared on close.
  const [hsInvite, setHsInvite] = useState<InviteContact | null>(null);

  function openInviteFor(c: { userId: string; slug: string | null; displayName: string; profileImage: string | null }) {
    if (!shouldInvite(c.userId)) return;
    setHsInvite({
      userId: c.userId,
      slug: c.slug,
      displayName: c.displayName,
      profileImage: c.profileImage,
    });
  }

  // Load on first open.
  useEffect(() => {
    if (!open || loaded) return;
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch('/api/contacts', { credentials: 'include' });
        if (!r.ok) throw new Error('fetch_failed');
        const data = (await r.json()) as ContactsPayload;
        if (!cancelled) {
          setContacts(data.contacts ?? []);
          setIncoming(data.incoming ?? []);
          setOutgoing(data.outgoing ?? []);
          setLoaded(true);
        }
      } catch {
        if (!cancelled) setLoaded(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, loaded]);

  // Escape to close; focus search on open.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    const t = setTimeout(() => firstFieldRef.current?.focus(), 120);
    return () => {
      window.removeEventListener('keydown', onKey);
      clearTimeout(t);
    };
  }, [open, onClose]);

  const filtered = contacts.filter((c) => {
    if (!query.trim()) return true;
    const q = query.trim().toLowerCase();
    return c.displayName.toLowerCase().includes(q) || c.nexId.toLowerCase().includes(q);
  });

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    const nexId = addValue.trim().toUpperCase();
    if (!nexId) return;
    setAddError(null);
    setAddInfo(null);
    if (!NEX_ID_RX.test(nexId)) {
      setAddError('NEX IDs look like NX-123456 or NG-123456.');
      return;
    }
    startTransition(async () => {
      try {
        const r = await fetch('/api/contacts', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({ nexId }),
        });
        const data = await r.json().catch(() => null);
        if (!r.ok) {
          const code = (data as { error?: string } | null)?.error ?? 'error';
          setAddError(
            code === 'not_found'      ? `No NEX user with ID ${nexId}.` :
            code === 'invalid_nex_id' ? 'NEX IDs look like NX-123456 or NG-123456.' :
            code === 'self'           ? `You can't add yourself.` :
            code === 'blocked'        ? `You can't add someone you've blocked.` :
            code === 'rate_limited'   ? `Too many changes — pause a moment.` :
            `Couldn't add contact (${code}).`
          );
          return;
        }
        const payload = data as {
          outcome: 'invitation_sent' | 'auto_accepted' | 'already_pending' | 'already_contacts';
          contact: Omit<ContactRow, 'acceptedAt'>;
          invitation: { id: string; status: 'pending' | 'accepted'; createdAt: string; acceptedAt: string | null };
        };
        applyOutcome(payload);
        setAddValue('');
      } catch {
        setAddError('Network error — try again.');
      }
    });

    function applyOutcome(payload: {
      outcome: 'invitation_sent' | 'auto_accepted' | 'already_pending' | 'already_contacts';
      contact: Omit<ContactRow, 'acceptedAt'>;
      invitation: { id: string; status: 'pending' | 'accepted'; createdAt: string; acceptedAt: string | null };
    }) {
      const { outcome, contact, invitation } = payload;
      if (outcome === 'invitation_sent') {
        const row: PendingRow = { ...contact, invitationId: invitation.id, createdAt: invitation.createdAt };
        setOutgoing((prev) => (prev.some((r) => r.userId === row.userId) ? prev : [row, ...prev]));
        setAddInfo(`Invitation sent to ${contact.displayName}.`);
      } else if (outcome === 'auto_accepted') {
        const row: ContactRow = { ...contact, acceptedAt: invitation.acceptedAt ?? new Date().toISOString() };
        setContacts((prev) => (prev.some((c) => c.userId === row.userId) ? prev : [row, ...prev]));
        setIncoming((prev) => prev.filter((p) => p.userId !== contact.userId));
        setAddInfo(`${contact.displayName} already wanted to connect — you're now contacts.`);
        // Fresh connection → offer home-screen shortcut.
        openInviteFor(contact);
      } else if (outcome === 'already_contacts') {
        setAddInfo(`${contact.displayName} is already in your contacts.`);
      } else {
        setAddInfo(`Already awaiting ${contact.displayName}'s reply.`);
      }
    }
  }

  function handleRemove(userId: string) {
    const prev = contacts;
    setContacts((cs) => cs.filter((c) => c.userId !== userId));
    fetch(`/api/contacts?userId=${encodeURIComponent(userId)}`, {
      method: 'DELETE',
      credentials: 'include',
    }).then((r) => {
      if (!r.ok) setContacts(prev);
    }).catch(() => setContacts(prev));
  }

  function handleCancelOutgoing(row: PendingRow) {
    const prev = outgoing;
    setOutgoing((cs) => cs.filter((c) => c.userId !== row.userId));
    fetch(`/api/contacts?userId=${encodeURIComponent(row.userId)}`, {
      method: 'DELETE',
      credentials: 'include',
    }).then((r) => {
      if (!r.ok) setOutgoing(prev);
    }).catch(() => setOutgoing(prev));
  }

  function handleAcceptIncoming(row: PendingRow) {
    const prevIn = incoming;
    setIncoming((cs) => cs.filter((c) => c.invitationId !== row.invitationId));
    fetch(`/api/contacts/requests/${encodeURIComponent(row.invitationId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'accept' }),
    }).then(async (r) => {
      if (!r.ok) {
        setIncoming(prevIn);
        return;
      }
      const data = await r.json().catch(() => null) as {
        contact: Omit<ContactRow, 'acceptedAt'>;
        invitation: { acceptedAt: string | null };
      } | null;
      if (!data) return;
      const newRow: ContactRow = { ...data.contact, acceptedAt: data.invitation.acceptedAt ?? new Date().toISOString() };
      setContacts((prev) => (prev.some((c) => c.userId === newRow.userId) ? prev : [newRow, ...prev]));
      // Fresh connection → offer home-screen shortcut.
      openInviteFor(data.contact);
    }).catch(() => setIncoming(prevIn));
  }

  function handleDeclineIncoming(row: PendingRow) {
    const prev = incoming;
    setIncoming((cs) => cs.filter((c) => c.invitationId !== row.invitationId));
    fetch(`/api/contacts/requests/${encodeURIComponent(row.invitationId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'decline' }),
    }).then((r) => {
      if (!r.ok) setIncoming(prev);
    }).catch(() => setIncoming(prev));
  }

  return (
    <>
      {/* Scrim */}
      <div
        className={`fixed inset-0 z-40 bg-black/50 transition-opacity ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        onClick={onClose}
        aria-hidden="true"
      />
      {/* Panel */}
      <aside
        role="dialog"
        aria-label="Saved contacts"
        aria-hidden={!open}
        className={`fixed top-0 right-0 bottom-0 z-50 w-full max-w-md bg-surface-dark text-white shadow-2xl flex flex-col transition-transform duration-200 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
      >
        {/* Header */}
        <header className="shrink-0 px-4 py-3 flex items-center justify-between border-b border-white/10">
          <div>
            <h2 className="text-base font-semibold">Contacts</h2>
            <p className="text-xs text-surface-fog mt-0.5">Saved NEX people</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close contacts"
            className="w-9 h-9 grid place-items-center rounded-full bg-white/10 hover:bg-white/15 text-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </header>

        {/* Search */}
        <div className="shrink-0 px-4 pt-3 pb-2">
          <label className="relative block">
            <span className="sr-only">Search contacts</span>
            <input
              ref={firstFieldRef}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by name or NEX ID"
              className="w-full h-10 pl-9 pr-3 rounded-full bg-white/10 text-sm placeholder:text-white/50 focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
            <svg
              aria-hidden="true"
              width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round"
              className="absolute left-3 top-1/2 -translate-y-1/2 text-white/60"
            >
              <circle cx="11" cy="11" r="7" />
              <line x1="20" y1="20" x2="16.65" y2="16.65" />
            </svg>
          </label>
        </div>

        {/* Lists */}
        <div className="flex-1 min-h-0 overflow-y-auto px-2 pb-24">
          {/* Incoming requests — only when something is waiting on us */}
          {incoming.length > 0 && (
            <Section title={`Contact requests (${incoming.length})`}>
              <ul className="divide-y divide-white/5">
                {incoming.map((row) => (
                  <li key={row.invitationId} className="flex items-center gap-3 px-2 py-2.5">
                    <Avatar name={row.displayName} image={row.profileImage} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{row.displayName}</div>
                      <div className="text-[11px] font-mono text-surface-fog truncate">{row.nexId}</div>
                      <div className="text-[11px] text-surface-fog">wants to connect</div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => handleAcceptIncoming(row)}
                        className="h-8 px-3 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-xs font-medium"
                      >
                        Accept
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeclineIncoming(row)}
                        className="h-8 px-2 rounded-full text-xs text-surface-fog hover:text-off"
                      >
                        Decline
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Accepted contacts — the Stage 1 list, unchanged */}
          <Section title={contacts.length > 0 ? `Contacts (${contacts.length})` : undefined}>
            {!loaded ? (
              <p className="px-3 py-6 text-sm text-surface-fog">Loading contacts…</p>
            ) : filtered.length === 0 ? (
              <p className="px-3 py-6 text-sm text-surface-fog">
                {contacts.length === 0
                  ? 'No saved contacts yet. Add one below using their NEX ID.'
                  : `No matches for “${query}”.`}
              </p>
            ) : (
              <ul className="divide-y divide-white/5">
                {filtered.map((c) => (
                  <li key={c.userId} className="group flex items-center gap-3 px-2 py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenChat?.(c)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left rounded-lg px-2 py-1 hover:bg-white/5"
                    >
                      <Avatar name={c.displayName} image={c.profileImage} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium truncate">{c.displayName}</span>
                        <span className="block text-[11px] font-mono text-surface-fog truncate">{c.nexId}</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        // Force-show the invite even if it was previously
                        // dismissed — the user is explicitly asking.
                        setHsInvite({
                          userId: c.userId,
                          slug: c.slug,
                          displayName: c.displayName,
                          profileImage: c.profileImage,
                        });
                      }}
                      aria-label={`Add ${c.displayName} to home screen`}
                      title="Add to home screen"
                      className="shrink-0 w-8 h-8 grid place-items-center rounded-md text-surface-fog hover:text-off hover:bg-white/5"
                    >
                      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                        <path d="M12 3v12" />
                        <path d="m7 8 5-5 5 5" />
                        <path d="M20 21H4a1 1 0 0 1-1-1v-6" />
                        <path d="M21 14v6a1 1 0 0 1-1 1" />
                      </svg>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRemove(c.userId)}
                      aria-label={`Remove ${c.displayName}`}
                      className="shrink-0 text-xs text-surface-fog hover:text-off px-2 py-1 rounded-md"
                    >
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Outgoing pending — only when we're waiting on someone */}
          {outgoing.length > 0 && (
            <Section title={`Awaiting reply (${outgoing.length})`}>
              <ul className="divide-y divide-white/5">
                {outgoing.map((row) => (
                  <li key={row.invitationId} className="flex items-center gap-3 px-2 py-2.5 opacity-80">
                    <Avatar name={row.displayName} image={row.profileImage} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{row.displayName}</div>
                      <div className="text-[11px] font-mono text-surface-fog truncate">{row.nexId}</div>
                      <div className="text-[11px] text-surface-fog italic">invitation sent</div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelOutgoing(row)}
                      className="shrink-0 h-8 px-2 rounded-full text-xs text-surface-fog hover:text-off"
                    >
                      Cancel
                    </button>
                  </li>
                ))}
              </ul>
            </Section>
          )}
        </div>

        {/* Add footer */}
        <form
          onSubmit={handleAdd}
          className="shrink-0 border-t border-white/10 bg-surface-dark/90 backdrop-blur px-4 py-3 space-y-2"
        >
          <label className="block">
            <span className="block text-[11px] uppercase tracking-wide text-surface-fog mb-1">Add by NEX ID</span>
            <div className="flex gap-2">
              <input
                value={addValue}
                onChange={(e) => { setAddValue(e.target.value); setAddError(null); setAddInfo(null); }}
                placeholder="NX-100002"
                className="flex-1 h-10 px-3 rounded-full bg-white/10 text-sm placeholder:text-white/40 focus:outline-none focus:ring-2 focus:ring-brand-500 font-mono"
                autoComplete="off"
                spellCheck={false}
              />
              <button
                type="submit"
                disabled={isPending || !addValue.trim()}
                className="shrink-0 h-10 px-4 rounded-full bg-brand-500 hover:bg-brand-600 disabled:opacity-40 text-white text-sm font-medium"
              >
                Add
              </button>
            </div>
          </label>
          <p className="text-[11px] text-surface-fog">They'll see a contact request. You become saved contacts only when they accept.</p>
          {addError && <p className="text-xs text-off">{addError}</p>}
          {addInfo && !addError && <p className="text-xs text-ok">{addInfo}</p>}
        </form>
      </aside>
      <AddToHomeScreenModal contact={hsInvite} onClose={() => setHsInvite(null)} />
    </>
  );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="pt-2">
      {title && (
        <h3 className="px-3 pt-3 pb-1 text-[10px] uppercase tracking-wide text-surface-fog">{title}</h3>
      )}
      {children}
    </section>
  );
}

function Avatar({ name, image }: { name: string; image: string | null }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?';
  if (image) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={image} alt="" className="w-10 h-10 rounded-full object-cover bg-white/10" />;
  }
  return (
    <span className="w-10 h-10 rounded-full grid place-items-center bg-brand-500/90 text-white text-sm font-semibold">
      {initials}
    </span>
  );
}
