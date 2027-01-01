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
import { useRouter } from 'next/navigation';
import AddToHomeScreenModal, { type InviteContact } from './AddToHomeScreenModal';
import { shouldInvite } from '@/lib/homescreen';
import { usePreviewMode } from '@/lib/preview-mode';

/**
 * Canonical NEX IDs — kept in sync with the server regex in /api/contacts.
 * NX = claimed, NG = guest. Six digits. No other codes are valid today.
 */
const NEX_ID_RX = /^(NX|NG)-\d{6}$/;

/** Rotating demo IDs typed out in the Connect-by-NEX-ID placeholder.
 *  Visual format only — NEX IDs are shown to users as "NEX - 00000"
 *  (prefix, spaces around the dash, 5 digits). The server's canonical
 *  storage format is still NX-######/NG-###### (see NEX_ID_RX). */
const DEMO_IDS = ['NEX - 48291', 'NEX - 75610', 'NEX - 12903', 'NEX - 64021'];

export interface ContactRow {
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  state: string;
  profileImage: string | null;
  acceptedAt: string;
  /**
   * Unread message count for this conversation — owner directive
   * 2026-12-19: show a dark-red count pill overlaid on the contact's
   * avatar so unread counts read at a glance. Optional; real server
   * rows currently omit it (server contract unchanged — a follow-up
   * endpoint will populate it per conversation). Rendered as a pill
   * only when `> 0`; zero / undefined means no overlay.
   */
  unreadCount?: number;
  /**
   * Whether this contact owns a published NEX Shop — owner directive
   * 2026-12-19: contacts with a shop get a small cart icon on the
   * right side of their row so visitors can jump straight to the shop
   * instead of opening the chat first. Optional; real server rows
   * currently omit it (follow-up work to surface this from the user
   * record / shop subscription). When true, `shopSlug` carries the
   * destination the cart icon navigates to.
   */
  hasShop?: boolean;
  /** Slug used by the cart icon when `hasShop` is true. */
  shopSlug?: string | null;
  /**
   * Presence flag — owner directive 2026-12-19: online contacts get a
   * green rim-glow around the (square) avatar, and online rows sort
   * above offline rows. Optional; real server rows currently omit
   * this (follow-up work to surface presence per contact). Treated
   * as `false` when undefined.
   */
  isOnline?: boolean;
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
  /** Outgoing rows carry the current invitation status. Incoming rows are implicitly 'pending'. */
  status?: 'pending' | 'rejected' | 'expired';
  expiresAt?: string | null;
  rejectedAt?: string | null;
}

interface ContactsPayload {
  contacts: ContactRow[];
  incoming: PendingRow[];
  outgoing: PendingRow[];
}

interface PreviewUser {
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  state: string;
  country: string | null;
  profileImage: string | null;
}

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called when the user taps an accepted contact row. */
  onOpenChat?: (c: ContactRow) => void;
  /**
   * Optional synthetic contact prepended to the accepted list — purely
   * for preview mode (`/inbox?demo=1`). Rendered with a visible "DEMO"
   * pill so it's unambiguous. Not sourced from the server, never
   * persisted. Remove/Add-to-home-screen are hidden for demo rows.
   */
  demoContact?: ContactRow | null;
  /**
   * Multiple synthetic contacts for the landing-page Personal
   * Destination preview — so visitors can "feel what it's like with
   * contacts". Rendered as the whole accepted list (no server fetch
   * runs in chassis-preview mode). Each row is non-interactive beyond
   * the tap-to-open-chat affordance; Remove / Add-to-home-screen are
   * suppressed because these aren't real contacts.
   */
  demoContacts?: ContactRow[];
}

export default function ContactsDrawer({ open, onClose, onOpenChat, demoContact, demoContacts }: Props) {
  // Chassis-containment flag (preview-mode = landing-page phone mock).
  // Local state variable `preview` below is the lookup identity confirmation
  // step, unrelated to this; aliased here to avoid the shadow.
  const { preview: inChassisPreview } = usePreviewMode();
  const router = useRouter();
  const [loaded, setLoaded] = useState(false);
  // Separate the "request failed" state from the "list is empty" state.
  // Owner directive 2026-12-21: an API failure must never be interpreted
  // as an empty contact list. `loadError` null = success (or not yet
  // loaded); non-null = fetch did not complete and we don't know whether
  // the user has contacts or not.
  const [loadError, setLoadError] = useState<string | null>(null);
  // Bumping this forces the load-effect to re-run when the user clicks
  // "Try again" from the error state.
  const [reloadToken, setReloadToken] = useState(0);
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [incoming, setIncoming] = useState<PendingRow[]>([]);
  const [outgoing, setOutgoing] = useState<PendingRow[]>([]);
  // Empty-state auto-return countdown (seconds remaining). Null = not
  // counting down. Owner directive 2026-12-21: when a SUCCESSFUL load
  // confirms the user has no saved contacts, no incoming requests and
  // no outgoing requests, start a 5-second countdown and auto-return
  // to the home page. Cancelled if any list becomes non-empty, the
  // drawer closes, or an error occurs.
  const [emptyCountdown, setEmptyCountdown] = useState<number | null>(null);
  const [query, setQuery] = useState('');
  const [addValue, setAddValue] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [addInfo, setAddInfo] = useState<string | null>(null);
  // Two-step send flow: enter → preview (confirm identity) → actually send.
  // `preview` holds the identity returned by /api/contacts/lookup. Null
  // means we're on step 1 (just an input + Verify button).
  const [preview, setPreview] = useState<PreviewUser | null>(null);
  const [isPending, startTransition] = useTransition();
  const firstFieldRef = useRef<HTMLInputElement | null>(null);
  // Home-screen invite — populated after a successful accept (either
  // incoming-accept or mutual auto-accept) or when the user picks
  // "Add to home screen" from a saved-contact row. Cleared on close.
  const [hsInvite, setHsInvite] = useState<InviteContact | null>(null);

  // Typewriter demo placeholder for the Connect-by-NEX-ID input.
  // Cycles through example IDs, "typing" each one char-by-char, so new
  // users immediately see what a NEX ID looks like. Pauses while the
  // input has a value or is focused so it never fights real typing.
  const [demoPlaceholder, setDemoPlaceholder] = useState('');
  const [addFocused, setAddFocused] = useState(false);
  useEffect(() => {
    if (!open) return;
    if (addValue || addFocused) { setDemoPlaceholder(''); return; }
    let cancelled = false;
    let idIdx = 0;
    let charIdx = 0;
    let mode: 'typing' | 'hold' | 'erasing' = 'typing';
    function tick() {
      if (cancelled) return;
      const current = DEMO_IDS[idIdx]!;
      if (mode === 'typing') {
        charIdx += 1;
        setDemoPlaceholder(current.slice(0, charIdx));
        if (charIdx >= current.length) { mode = 'hold'; setTimeout(tick, 1400); return; }
        setTimeout(tick, 110);
      } else if (mode === 'hold') {
        mode = 'erasing';
        setTimeout(tick, 60);
      } else {
        charIdx -= 1;
        setDemoPlaceholder(current.slice(0, Math.max(0, charIdx)));
        if (charIdx <= 0) {
          mode = 'typing';
          idIdx = (idIdx + 1) % DEMO_IDS.length;
          setTimeout(tick, 400);
          return;
        }
        setTimeout(tick, 55);
      }
    }
    const kickoff = setTimeout(tick, 400);
    return () => { cancelled = true; clearTimeout(kickoff); };
  }, [open, addValue, addFocused]);

  function openInviteFor(c: { userId: string; slug: string | null; displayName: string; profileImage: string | null }) {
    if (!shouldInvite(c.userId)) return;
    setHsInvite({
      userId: c.userId,
      slug: c.slug,
      displayName: c.displayName,
      profileImage: c.profileImage,
    });
  }

  // Load on first open. Bounded by a 10-second AbortController timeout
  // so a wedged server can never leave the user stuck on
  // "Loading contacts…". On failure we surface a Try-Again state
  // rather than quietly flipping `loaded` to true — an API failure
  // must not be rendered as "no saved contacts yet".
  useEffect(() => {
    if (!open) return;
    if (loaded && reloadToken === 0) return;
    // Chassis-preview mode (landing page): no network fetches. Seed
    // the accepted-list straight from `demoContacts` so the landing
    // visitor sees a populated contacts page instead of the empty-
    // state card. Invitations stay empty — no inbound/outbound rows
    // exist for a mock session.
    if (inChassisPreview) {
      setContacts(demoContacts ?? []);
      setLoadError(null);
      setLoaded(true);
      return;
    }
    let cancelled = false;
    setLoadError(null);
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), 10_000);
    (async () => {
      try {
        const r = await fetch('/api/contacts', { credentials: 'include', signal: ac.signal });
        if (!r.ok) throw new Error(`http_${r.status}`);
        const data = (await r.json()) as ContactsPayload;
        if (!cancelled) {
          setContacts(data.contacts ?? []);
          setIncoming(data.incoming ?? []);
          setOutgoing(data.outgoing ?? []);
          setLoadError(null);
          setLoaded(true);
        }
      } catch (e: unknown) {
        if (!cancelled) {
          const message =
            e instanceof DOMException && e.name === 'AbortError'
              ? 'timeout'
              : e instanceof Error
                ? e.message
                : 'load_failed';
          setLoadError(message);
          // Keep `loaded` false — a failed request is not a loaded empty list.
        }
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => {
      cancelled = true;
      ac.abort();
      clearTimeout(timer);
    };
  }, [open, loaded, reloadToken, inChassisPreview, demoContacts]);

  // 5-second auto-return-to-home when a successful load confirms the
  // user has no saved contacts, no incoming requests, and no outgoing
  // requests. Cancels on any of: drawer close, error appearing, lists
  // becoming non-empty, or chassis-preview mode. Owner directive
  // 2026-12-21.
  useEffect(() => {
    if (!open) { setEmptyCountdown(null); return; }
    if (inChassisPreview) { setEmptyCountdown(null); return; }
    if (!loaded || loadError) { setEmptyCountdown(null); return; }
    const isEmpty =
      contacts.length === 0 && incoming.length === 0 && outgoing.length === 0;
    if (!isEmpty) { setEmptyCountdown(null); return; }

    setEmptyCountdown(5);
    const start = Date.now();
    const id = setInterval(() => {
      const elapsed = Math.floor((Date.now() - start) / 1000);
      const remaining = 5 - elapsed;
      if (remaining <= 0) {
        clearInterval(id);
        setEmptyCountdown(0);
        // Close the drawer first so its state is torn down cleanly,
        // then route home.
        onClose();
        router.push('/');
      } else {
        setEmptyCountdown(remaining);
      }
    }, 1000);
    return () => { clearInterval(id); setEmptyCountdown(null); };
  }, [open, inChassisPreview, loaded, loadError, contacts.length, incoming.length, outgoing.length, onClose, router]);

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

  const filtered = contacts
    .filter((c) => {
      if (!query.trim()) return true;
      const q = query.trim().toLowerCase();
      return c.displayName.toLowerCase().includes(q) || c.nexId.toLowerCase().includes(q);
    })
    // Online-first ordering — owner directive 2026-12-19. Stable
    // within each bucket so contacts don't visually re-shuffle when
    // the drawer re-renders with the same presence values.
    .sort((a, b) => {
      const aOn = a.isOnline ? 1 : 0;
      const bOn = b.isOnline ? 1 : 0;
      if (aOn !== bOn) return bOn - aOn;
      return 0;
    });
  // Demo contact: only shown when the parent passed one in (preview
  // mode). Still subject to the search filter so it can be dismissed
  // visually by typing a non-matching query.
  const demoVisible = demoContact && (
    !query.trim() ||
    demoContact.displayName.toLowerCase().includes(query.trim().toLowerCase()) ||
    demoContact.nexId.toLowerCase().includes(query.trim().toLowerCase())
  ) ? demoContact : null;

  function handleVerify(e: React.FormEvent) {
    e.preventDefault();
    const nexId = addValue.trim().toUpperCase();
    if (!nexId) return;
    setAddError(null);
    setAddInfo(null);
    setPreview(null);
    if (!NEX_ID_RX.test(nexId)) {
      setAddError('NEX IDs look like NX-123456 or NG-123456.');
      return;
    }
    startTransition(async () => {
      try {
        const r = await fetch(`/api/contacts/lookup?nexId=${encodeURIComponent(nexId)}`, {
          credentials: 'include',
        });
        const data = await r.json().catch(() => null);
        if (!r.ok) {
          const code = (data as { error?: string } | null)?.error ?? 'error';
          setAddError(
            code === 'not_found'      ? `No NEX user with ID ${nexId}.` :
            code === 'invalid_nex_id' ? 'NEX IDs look like NX-123456 or NG-123456.' :
            code === 'self'           ? `That's your own NEX ID.` :
            code === 'rate_limited'   ? `Too many lookups — pause a moment.` :
            `Couldn't verify (${code}).`
          );
          return;
        }
        const payload = data as { user: PreviewUser };
        setPreview(payload.user);
      } catch {
        setAddError('Network error — try again.');
      }
    });
  }

  function handleCancelPreview() {
    setPreview(null);
    setAddError(null);
    setAddInfo(null);
  }

  function handleConfirmSend() {
    if (!preview) return;
    const nexId = preview.nexId;
    setAddError(null);
    setAddInfo(null);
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
          invitation: { id: string; status: 'pending' | 'accepted'; createdAt: string; acceptedAt: string | null; expiresAt: string | null };
        };
        applyOutcome(payload);
        setAddValue('');
        setPreview(null);
      } catch {
        setAddError('Network error — try again.');
      }
    });

    function applyOutcome(payload: {
      outcome: 'invitation_sent' | 'auto_accepted' | 'already_pending' | 'already_contacts';
      contact: Omit<ContactRow, 'acceptedAt'>;
      invitation: { id: string; status: 'pending' | 'accepted'; createdAt: string; acceptedAt: string | null; expiresAt: string | null };
    }) {
      const { outcome, contact, invitation } = payload;
      if (outcome === 'invitation_sent') {
        const row: PendingRow = {
          ...contact,
          invitationId: invitation.id,
          createdAt: invitation.createdAt,
          status: 'pending',
          expiresAt: invitation.expiresAt,
        };
        setOutgoing((prev) => (prev.some((r) => r.userId === row.userId) ? prev : [row, ...prev]));
        setAddInfo(`Request sent to ${contact.displayName}. They've got 24 hours to accept.`);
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

  function handleRejectIncoming(row: PendingRow) {
    const prev = incoming;
    setIncoming((cs) => cs.filter((c) => c.invitationId !== row.invitationId));
    fetch(`/api/contacts/requests/${encodeURIComponent(row.invitationId)}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ action: 'reject' }),
    }).then((r) => {
      if (!r.ok) setIncoming(prev);
    }).catch(() => setIncoming(prev));
  }

  /** Dismiss a rejected/expired outgoing tombstone from the sender's list. */
  function handleDismissOutgoingTombstone(row: PendingRow) {
    const prev = outgoing;
    setOutgoing((cs) => cs.filter((c) => c.invitationId !== row.invitationId));
    fetch(`/api/contacts?userId=${encodeURIComponent(row.userId)}`, {
      method: 'DELETE',
      credentials: 'include',
    }).then((r) => {
      if (!r.ok) setOutgoing(prev);
    }).catch(() => setOutgoing(prev));
  }

  return (
    <>
      {/* Owner directive 2026-12-19 refinement: ContactsDrawer must
          sit inside the CHAT CONTAINER rim — same bounding box as the
          in-body MenuPage overlay (PersonalDestination.tsx MenuPage).
          The caller renders this component as a child of the body
          `<section className="relative overflow-hidden ...">`, so
          `absolute` anchors to that section. We drop the old
          `fixed` / viewport-scoped scrim + side-drawer side-rail and
          replace them with `inset-3 rounded-xl2 ring-1 bg-ink-50`
          chat-container styling, and swap the phone-wallpaper backdrop
          for the chat-container-bg image the menu already uses — so a
          visitor opening the drawer sees the SAME container with
          different content, not a foreign sliding panel. */}
      <aside
        role="dialog"
        aria-label="Saved contacts"
        aria-hidden={!open}
        // `inert` keeps the drawer's focusable children out of the tab
        // order while it's closed. Without this, aria-hidden alone fails
        // axe's aria-hidden-focus rule (a hidden container must not
        // contain reachable focusable descendants).
        inert={!open}
        className={`absolute inset-3 z-40 rounded-xl2 overflow-hidden ring-1 ring-ink-200/60 bg-ink-50 text-ink-900 flex flex-col transition-opacity duration-150 ease-out ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
      >
        {/* Chat-container background layer — mirrors ChatView's
            backdrop (PersonalDestination.tsx:1307-1318) and MenuPage's
            backdrop. Clipped by this aside's `overflow-hidden` so the
            image follows the rounded rim. */}
        <div
          aria-hidden="true"
          style={{
            position: 'absolute',
            top: 0, right: 0, bottom: 0, left: 0,
            pointerEvents: 'none',
            zIndex: 0,
            backgroundImage: "image-set(url('/chat-container-bg.webp') type('image/webp'), url('/chat-container-bg.png') type('image/png'))",
            backgroundSize: 'cover',
            backgroundPosition: 'center',
            backgroundRepeat: 'no-repeat',
          }}
        />
        {/* Content wrapper above the backdrop layer. */}
        <div className="relative z-10 flex flex-col flex-1 min-h-0">
        {/* Minimal header — owner directive 2026-12-19 refinement:
            no centred title, no close button. A small "Contacts"
            label sits flush at the top-left corner of the container
            rim. Escape key still closes the drawer. */}
        <div className="shrink-0 px-3 pt-1.5 pb-1 text-left text-xs font-medium text-ink-700">
          Contacts
        </div>

        {/* Search removed per owner directive 2026-12-19. The `query`
            state is left in place (unused filter stays as empty
            string → no-op filter) so downstream list-filter logic
            doesn't need to be rewritten. */}

        {/* Lists */}
        <div className="flex-1 min-h-0 overflow-y-auto chat-scroll px-2 pb-4">
          {/* Incoming requests — only when something is waiting on us */}
          {incoming.length > 0 && (
            <Section title={`Contact requests (${incoming.length})`}>
              <ul className="divide-y divide-black/10 rounded-xl2 bg-white/80 backdrop-blur-sm shadow-sm">
                {incoming.map((row) => (
                  <li key={row.invitationId} className="flex items-center gap-3 px-3 py-2.5">
                    <Avatar name={row.displayName} image={row.profileImage} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium text-ink-900 truncate">{row.displayName}</div>
                      <div className="text-[11px] font-mono text-ink-400 truncate">{row.nexId}</div>
                      <div className="text-[11px] text-ink-700">wants to connect</div>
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
                        onClick={() => handleRejectIncoming(row)}
                        className="h-8 px-2 rounded-full text-xs text-ink-400 hover:text-off"
                      >
                        Reject
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {/* Accepted contacts — the Stage 1 list, unchanged */}
          <Section title={contacts.length > 0 ? `Contacts (${contacts.length})` : undefined}>
            {loadError ? (
              <div className="px-3 py-6 bg-white/70 rounded-xl2 text-center">
                <p className="text-sm font-medium text-ink-900">
                  {loadError === 'timeout'
                    ? "Contacts didn't load in time."
                    : "We couldn't load your contacts."}
                </p>
                <p className="mt-1 text-[12px] text-ink-700">Check your connection, then try again.</p>
                <button
                  type="button"
                  onClick={() => {
                    setLoaded(false);
                    setLoadError(null);
                    setReloadToken((t) => t + 1);
                  }}
                  className="mt-3 rounded-full bg-brand-500 hover:bg-brand-600 text-white px-4 h-9 text-sm font-medium"
                >
                  Try again
                </button>
              </div>
            ) : !loaded ? (
              <p className="px-3 py-6 text-sm text-ink-700 bg-white/70 rounded-xl2">Loading contacts…</p>
            ) : filtered.length === 0 && !demoVisible ? (
              contacts.length === 0 ? (
                <div className="px-3 py-6 bg-white/70 rounded-xl2 text-center">
                  <svg
                    aria-hidden="true"
                    width="40" height="40" viewBox="0 0 24 24" fill="currentColor"
                    className="mx-auto mb-2 text-ink-900"
                  >
                    {/* Two solid people silhouettes */}
                    <path d="M9 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm7.5-.5a3.5 3.5 0 1 0-3.5-3.5 3.5 3.5 0 0 0 3.5 3.5Zm-7.5 2c-3.33 0-7 1.67-7 5v2h11v-2c0-1.26.5-2.36 1.33-3.22A12 12 0 0 0 9 12.5Zm7.5 0a7.6 7.6 0 0 0-1.4.14A4.73 4.73 0 0 1 17 16v2h5v-1.5c0-2.5-3.17-4-5.5-4Z" />
                  </svg>
                  <p className="text-sm font-medium text-ink-900">No saved contacts yet.</p>
                  <p className="mt-1 text-[12px] text-ink-700">Add one below using their NEX ID.</p>
                  {emptyCountdown !== null && emptyCountdown > 0 && (
                    <p
                      className="mt-3 text-[11px] text-ink-700"
                      aria-live="polite"
                      data-contacts-empty-countdown={emptyCountdown}
                    >
                      Returning to home in {emptyCountdown} second{emptyCountdown === 1 ? '' : 's'}…
                    </p>
                  )}
                </div>
              ) : (
                <p className="px-3 py-6 text-sm text-ink-700 bg-white/70 rounded-xl2">
                  {`No matches for “${query}”.`}
                </p>
              )
            ) : (
              <ul className="divide-y divide-black/10 rounded-xl2 bg-white/80 backdrop-blur-sm shadow-sm">
                {demoVisible && (
                  <li key={demoVisible.userId} className="group flex items-center gap-2 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenChat?.(demoVisible)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left rounded-lg px-1 py-1 hover:bg-black/5"
                    >
                      <Avatar name={demoVisible.displayName} image={demoVisible.profileImage} />
                      <span className="flex-1 min-w-0">
                        <span className="flex items-center gap-1.5 flex-wrap">
                          <span className="block text-sm font-medium text-ink-900 truncate">{demoVisible.displayName}</span>
                          <span className="shrink-0 text-[9px] font-bold uppercase tracking-wide rounded-full bg-brand-500 text-white px-1.5 py-0.5">Demo</span>
                          {/* Decorative-only presence pill — labels itself as demo so it can't be mistaken for real status. */}
                          <span
                            className="shrink-0 inline-flex items-center gap-1 rounded-full bg-ok/15 text-ok text-[9px] font-semibold uppercase tracking-wide px-1.5 py-0.5"
                            title="Demo online indicator — not connected to real presence"
                            aria-label="Demo online indicator — not connected to real presence"
                          >
                            <span className="w-1.5 h-1.5 rounded-full bg-ok" />
                            Online · demo
                          </span>
                        </span>
                        <span className="block text-[11px] font-mono text-ink-400 truncate">{demoVisible.nexId}</span>
                      </span>
                    </button>
                  </li>
                )}
                {filtered.map((c) => (
                  <li key={c.userId} className="group flex items-center gap-2 px-3 py-2.5">
                    <button
                      type="button"
                      onClick={() => onOpenChat?.(c)}
                      className="flex items-center gap-3 flex-1 min-w-0 text-left rounded-lg px-1 py-1 hover:bg-black/5"
                    >
                      <Avatar name={c.displayName} image={c.profileImage} unreadCount={c.unreadCount} isOnline={c.isOnline} />
                      <span className="flex-1 min-w-0">
                        <span className="block text-sm font-medium text-ink-900 truncate">{c.displayName}</span>
                        <span className="block text-[11px] font-mono text-ink-400 truncate">{c.nexId}</span>
                      </span>
                    </button>
                    {/* Cart shortcut — only for contacts who own a shop.
                        Opens the contact's NEX destination straight on the
                        SHOP tab, bypassing the chat. Owner directive
                        2026-12-19: "user can select the cart image and it
                        will open direct the contacts shop". In chassis-
                        preview mode the cart is visible but inert (the
                        mock rows aren't real destinations) so a tap
                        doesn't escape the phone frame. */}
                    {c.hasShop && (
                      inChassisPreview ? (
                        <span
                          aria-label={`${c.displayName}'s shop`}
                          title="Open shop"
                          className="shrink-0 w-8 h-8 grid place-items-center rounded-md text-brand-600 bg-brand-500/10"
                        >
                          <CartIcon />
                        </span>
                      ) : c.shopSlug ? (
                        <a
                          href={`/${c.shopSlug}?tab=shop`}
                          aria-label={`Open ${c.displayName}'s shop`}
                          title="Open shop"
                          className="shrink-0 w-8 h-8 grid place-items-center rounded-md text-brand-600 bg-brand-500/10 hover:bg-brand-500/20"
                        >
                          <CartIcon />
                        </a>
                      ) : null
                    )}
                    {/* Row actions (Add-to-home-screen / Remove) fire real
                        fetches. In chassis-preview mode the rows are mock
                        contacts rendered just to show the visitor what a
                        populated contacts page looks like, so the actions
                        are suppressed entirely — matches the owner rule
                        that preview actions must be stopped, not merely
                        hidden-but-operational (here both: no button, no
                        handler attached). */}
                    {!inChassisPreview && (
                      <>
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
                          className="shrink-0 w-8 h-8 grid place-items-center rounded-md text-ink-400 hover:text-ink-900 hover:bg-black/5"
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
                          className="shrink-0 text-xs text-ink-400 hover:text-off px-2 py-1 rounded-md"
                        >
                          Remove
                        </button>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </Section>

          {/* Outgoing — pending, declined, and timed-out requests the user
              sent. Tombstones (rejected / expired) stay visible until
              dismissed so the sender is informed their request wasn't
              accepted. */}
          {outgoing.length > 0 && (
            <Section title={`Sent requests (${outgoing.length})`}>
              <ul className="divide-y divide-black/10 rounded-xl2 bg-white/80 backdrop-blur-sm shadow-sm">
                {outgoing.map((row) => {
                  const status = row.status ?? 'pending';
                  const label =
                    status === 'rejected' ? 'request declined' :
                    status === 'expired'  ? 'request timed out (24h)' :
                                            'invitation sent';
                  return (
                    <li
                      key={row.invitationId}
                      className={`flex items-center gap-3 px-3 py-2.5 ${status === 'pending' ? 'opacity-90' : 'opacity-70'}`}
                    >
                      <Avatar name={row.displayName} image={row.profileImage} />
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-medium text-ink-900 truncate">{row.displayName}</div>
                        <div className="text-[11px] font-mono text-ink-400 truncate">{row.nexId}</div>
                        <div className={`text-[11px] italic ${status === 'rejected' ? 'text-off' : 'text-ink-700'}`}>
                          {label}
                        </div>
                      </div>
                      {status === 'pending' ? (
                        <button
                          type="button"
                          onClick={() => handleCancelOutgoing(row)}
                          className="shrink-0 h-8 px-2 rounded-full text-xs text-ink-400 hover:text-off"
                        >
                          Cancel
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handleDismissOutgoingTombstone(row)}
                          className="shrink-0 h-8 px-2 rounded-full text-xs text-ink-400 hover:text-off"
                        >
                          Dismiss
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Section>
          )}
        </div>

        {/* Footer — connect by NEX ID (transparent, sits on wallpaper).
            Suppressed in chassis-preview mode: the whole form submits
            against `/api/contacts/lookup` + `/api/contacts` which would
            leak out of the landing-page preview. Visitors see the
            populated list only — the real invite flow lives behind
            Claim your NEX. */}
        {!inChassisPreview && (
        <div className="shrink-0 px-4 py-3">
          {preview ? (
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <Avatar name={preview.displayName} image={preview.profileImage} />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-ink-900 truncate">{preview.displayName}</div>
                  <div className="text-[11px] font-mono text-ink-400 truncate">{preview.nexId}</div>
                </div>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={handleCancelPreview}
                  disabled={isPending}
                  className="flex-1 h-10 rounded-full border border-black/10 text-sm text-ink-700 hover:bg-black/5 disabled:opacity-40"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSend}
                  disabled={isPending}
                  className="flex-1 h-10 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium disabled:opacity-40"
                >
                  {isPending ? 'Sending…' : 'Send request'}
                </button>
              </div>
              {addError && <p className="text-[11px] text-off">{addError}</p>}
            </div>
          ) : (
            <form onSubmit={handleVerify} className="space-y-2">
              <label className="block">
                <span className="sr-only">Connect by NEX ID</span>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <svg
                      aria-hidden="true"
                      width="16" height="16" viewBox="0 0 24 24" fill="currentColor"
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-900 pointer-events-none"
                    >
                      <path d="M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Zm0 2c-4 0-8 2-8 6v2h16v-2c0-4-4-6-8-6Z" />
                    </svg>
                    <input
                      value={addValue}
                      onChange={(e) => {
                        setAddValue(e.target.value);
                        if (addError) setAddError(null);
                        if (addInfo) setAddInfo(null);
                      }}
                      onFocus={() => setAddFocused(true)}
                      onBlur={() => setAddFocused(false)}
                      placeholder={demoPlaceholder || 'NEX - 00000'}
                      autoComplete="off"
                      autoCapitalize="characters"
                      className="w-full h-10 pl-9 pr-3 rounded-full bg-white text-sm text-ink-900 placeholder:text-ink-400 border border-black/10 focus:outline-none focus:ring-2 focus:ring-brand-500/30"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={isPending || !addValue.trim()}
                    className="h-10 px-4 rounded-full bg-brand-500 hover:bg-brand-600 text-white text-sm font-medium disabled:cursor-not-allowed"
                  >
                    {isPending ? '…' : 'Verify'}
                  </button>
                </div>
              </label>
              {addError && <p className="text-[11px] text-off">{addError}</p>}
              {addInfo && <p className="text-[11px] text-ink-700">{addInfo}</p>}
              {!addError && !addInfo && (
                <p className="text-[11px] text-ink-300">Enter a NEX ID to send a connect request.</p>
              )}
            </form>
          )}
        </div>
        )}

        </div>
      </aside>
      <AddToHomeScreenModal contact={hsInvite} onClose={() => setHsInvite(null)} />
    </>
  );
}

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  return (
    <section className="pt-2">
      {title && (
        <h3 className="px-3 pt-3 pb-1.5 text-[10px] font-semibold uppercase tracking-wide text-ink-900 drop-shadow-[0_1px_2px_rgba(255,255,255,0.6)]">{title}</h3>
      )}
      {children}
    </section>
  );
}

function Avatar({ name, image, unreadCount, isOnline }: { name: string; image: string | null; unreadCount?: number; isOnline?: boolean }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join('') || '?';
  // Unread-message pill — owner directive 2026-12-19: overlay on the
  // profile image, dark-red fill, white text, count number (not a
  // bare dot). Rendered only when > 0 so quiet threads stay quiet.
  // Caps at 99+ so the pill never widens unreasonably.
  const showPill = typeof unreadCount === 'number' && unreadCount > 0;
  const pillLabel = showPill ? (unreadCount! > 99 ? '99+' : String(unreadCount)) : '';
  // Shape + presence — owner directive 2026-12-29 (supersedes the
  // 2026-12-19 SQUARE rule): profile images are always ROUND so the
  // contacts list matches the rest of the app's circular-avatar
  // vocabulary. Online contacts get a green rim glow; offline rows
  // have no rim at all so the contrast between presence states stays
  // legible without a legend.
  const shape = 'rounded-full';
  const onlineRim = isOnline
    ? 'ring-2 ring-emerald-500 shadow-[0_0_0_2px_rgba(16,185,129,0.25),0_0_10px_1px_rgba(16,185,129,0.45)]'
    : '';
  return (
    <span className="relative inline-block shrink-0">
      {image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={image} alt="" className={`w-10 h-10 ${shape} object-cover bg-white/10 ${onlineRim}`} />
      ) : (
        <span className={`w-10 h-10 ${shape} grid place-items-center bg-brand-500/90 text-white text-sm font-semibold ${onlineRim}`}>
          {initials}
        </span>
      )}
      {showPill && (
        <span
          aria-label={`${pillLabel} unread message${unreadCount === 1 ? '' : 's'}`}
          className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-800 text-white text-[10px] font-bold grid place-items-center ring-2 ring-white shadow-sm"
        >
          {pillLabel}
        </span>
      )}
    </span>
  );
}

/** Small shop-cart glyph for contact rows that own a NEX Shop. */
function CartIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="9" cy="21" r="1" />
      <circle cx="20" cy="21" r="1" />
      <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
    </svg>
  );
}
