'use client';

/**
 * ContactsClient — the NEX "Contacts" browse surface.
 *
 * Sealed 2027-01-02. Renders approved + active contacts ONLY. The
 * invite hub and pending-request accept/decline flows live on
 * `/find-friends`; chronological thread listing lives on `/inbox`.
 *
 * Interactions:
 *   • Search — client-side filter by display name or NEX ID.
 *   • Tap a row — POST /api/chat/open, then router.push to
 *     `/chat/[conversationId]`. Find-or-create ensures rare rows
 *     without an existing thread still resolve.
 *   • Guest state — surface a Claim prompt instead of an empty list,
 *     because a guest cannot own contact invitations.
 *
 * Phone-frame fit: `max-w-md mx-auto` and mobile-first wallpaper +
 * overlay mirrors the find-friends surface so the two pages read as
 * siblings.
 */

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, type ReactNode } from 'react';

export type ContactRow = {
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  /** NexUser identity state — widened to string because `IdentityState`
   *  includes 'deleted' and the store's accepted-relationship reader
   *  doesn't filter by identity state. Presentation treats all values
   *  equivalently — we never branch on it on this surface. */
  state: string;
  profileImage: string | null;
  acceptedAt: string;
};

export default function ContactsClient({
  isGuest,
  contacts,
}: {
  isGuest: boolean;
  contacts: ContactRow[];
}) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [openingUserId, setOpeningUserId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  const normalized = query.trim().toLowerCase();
  const filtered = useMemo(() => {
    if (!normalized) return contacts;
    return contacts.filter(
      (c) =>
        c.displayName.toLowerCase().includes(normalized) ||
        c.nexId.toLowerCase().includes(normalized) ||
        (c.slug?.toLowerCase().includes(normalized) ?? false),
    );
  }, [contacts, normalized]);

  async function openChat(row: ContactRow) {
    if (openingUserId) return;
    setOpeningUserId(row.userId);
    setOpenError(null);
    try {
      const res = await fetch('/api/chat/open', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ userId: row.userId }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        conversationId?: string;
        error?: string;
      };
      if (!res.ok || !body.conversationId) {
        setOpenError(
          body.error === 'not_contacts' ? 'You are not contacts with this user anymore.' :
          body.error === 'not_found' ? 'That contact no longer exists.' :
          body.error === 'rate_limited' ? 'Too many opens — pause a moment.' :
          'Could not open that chat.'
        );
        setOpeningUserId(null);
        return;
      }
      router.push(`/chat/${encodeURIComponent(body.conversationId)}`);
    } catch {
      setOpenError('Network error — try again.');
      setOpeningUserId(null);
    }
  }

  return (
    <div className="relative min-h-screen sm:min-h-full w-full overflow-hidden text-white">
      {/* Wallpaper layer — same asset as MobileSplash and FindFriends
          so the three hub surfaces read as one. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/30 via-black/45 to-black/75"
      />

      <div className="relative z-10 mx-auto flex min-h-screen sm:min-h-full w-full max-w-md flex-col px-5 pb-10 pt-[max(1rem,env(safe-area-inset-top))]">
        {/* ─── Header ───────────────────────────────────────────── */}
        <header className="flex items-center justify-between gap-3">
          <Link
            href="/"
            aria-label="Back to home"
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <ChevronLeftIcon />
          </Link>
          <div className="flex-1 text-center">
            <div className="text-[11px] font-bold uppercase tracking-[0.2em] text-orange-300/85">
              NEX
            </div>
            <h1 className="text-[18px] font-black leading-tight tracking-tight">
              Contacts
            </h1>
          </div>
          <div className="h-10 w-10" aria-hidden="true" />
        </header>

        {/* ─── Guest gate ───────────────────────────────────────── */}
        {isGuest && (
          <section className="mt-5">
            <GuestGate />
          </section>
        )}

        {/* ─── Search + list — claimed users only ───────────────── */}
        {!isGuest && (
          <>
            <section className="mt-5">
              <label className="block">
                <span className="sr-only">Search contacts</span>
                <div className="flex items-center gap-2 rounded-xl bg-black/55 px-3 py-2.5 ring-1 ring-inset ring-orange-400/30 focus-within:ring-orange-300/60">
                  <span className="text-orange-300/80">
                    <SearchIcon />
                  </span>
                  <input
                    type="search"
                    inputMode="text"
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Search by name or NEX ID"
                    className="w-full bg-transparent text-[14px] font-semibold text-white placeholder:text-white/35 focus:outline-none"
                  />
                </div>
              </label>
              <div className="mt-2 flex items-center justify-between text-[11px] text-white/55">
                <span>
                  {contacts.length === 0
                    ? 'No contacts yet'
                    : `${filtered.length} of ${contacts.length} contact${contacts.length === 1 ? '' : 's'}`}
                </span>
                <Link
                  href="/find-friends"
                  className="font-semibold text-orange-200/90 underline-offset-2 hover:underline"
                >
                  Invite someone →
                </Link>
              </div>
            </section>

            <section className="mt-4 flex flex-col gap-2">
              {contacts.length === 0 && <EmptyContactsState />}
              {contacts.length > 0 && filtered.length === 0 && (
                <div className="rounded-2xl bg-black/30 px-4 py-6 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
                  No contacts match{' '}
                  <span className="font-semibold text-white">{query}</span>.
                </div>
              )}
              {filtered.map((row) => (
                <ContactRowButton
                  key={row.userId}
                  row={row}
                  busy={openingUserId === row.userId}
                  disabled={openingUserId !== null && openingUserId !== row.userId}
                  onOpen={() => void openChat(row)}
                />
              ))}
              {openError && (
                <p className="mt-2 text-center text-[11px] text-orange-200/90">
                  {openError}
                </p>
              )}
            </section>
          </>
        )}
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Row                                                                *
 * ────────────────────────────────────────────────────────────────── */

function ContactRowButton({
  row,
  busy,
  disabled,
  onOpen,
}: {
  row: ContactRow;
  busy: boolean;
  disabled: boolean;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      className="group flex items-center gap-3 rounded-2xl bg-black/50 px-3 py-3 text-left ring-1 ring-inset ring-orange-400/30 transition hover:bg-black/65 hover:ring-orange-400/55 disabled:opacity-50"
    >
      <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-black/55 text-white ring-1 ring-inset ring-orange-300/40">
        {row.profileImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={row.profileImage}
            alt=""
            className="h-full w-full object-cover"
          />
        ) : (
          row.displayName.slice(0, 1).toUpperCase()
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[14px] font-bold">{row.displayName}</div>
        <div className="truncate text-[11px] text-white/60">
          {row.nexId}
          {row.slug ? ` · @${row.slug}` : ''}
        </div>
      </div>
      <span className="shrink-0 text-white/55">
        {busy ? <span className="text-[11px] font-semibold">Opening…</span> : <ChevronRightIcon />}
      </span>
    </button>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * States                                                             *
 * ────────────────────────────────────────────────────────────────── */

function GuestGate() {
  return (
    <div
      className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-inset ring-orange-400/40"
      style={{
        backgroundImage:
          'radial-gradient(130% 70% at 0% 0%, rgba(255,140,40,0.22) 0%, rgba(255,90,0,0.06) 40%, transparent 70%), linear-gradient(180deg, rgba(14,14,20,0.92) 0%, rgba(8,8,12,0.95) 100%)',
      }}
    >
      <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-300/85">
        You&apos;re a guest
      </div>
      <p className="mt-2 text-[14px] font-semibold leading-snug text-white">
        Claim your NEX ID to start building your contacts list.
      </p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-white/65">
        Contacts are approved, active connections. Once you have a NEX ID,
        friends you accept on <Link href="/find-friends" className="font-semibold text-orange-200/90 underline-offset-2 hover:underline">Find Friends</Link> will appear here.
      </p>
      <Link
        href="/claim"
        className="mt-3 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
        style={{
          backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
        }}
      >
        Claim your NEX ID
      </Link>
    </div>
  );
}

function EmptyContactsState() {
  return (
    <div className="rounded-2xl bg-black/40 px-4 py-6 text-center ring-1 ring-inset ring-white/10">
      <div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-black/55 text-white/60 ring-1 ring-inset ring-white/15">
        <UsersIcon />
      </div>
      <p className="mt-2 text-[14px] font-bold text-white">No contacts yet</p>
      <p className="mt-1 text-[12px] leading-relaxed text-white/60">
        Your approved connections will appear here once friends accept your
        invites — or you accept theirs.
      </p>
      <Link
        href="/find-friends"
        className="mt-3 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
        style={{
          backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
        }}
      >
        Invite a friend
      </Link>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Icons                                                              *
 * ────────────────────────────────────────────────────────────────── */

const strokeProps = {
  fill: 'none' as const,
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  viewBox: '0 0 24 24',
};

function ChevronLeftIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <path d="M15 6l-6 6 6 6" />
    </svg>
  );
}

function ChevronRightIcon(): ReactNode {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}

function SearchIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <circle cx="11" cy="11" r="7" />
      <path d="M21 21l-4.3-4.3" />
    </svg>
  );
}

function UsersIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M22 21v-2a4 4 0 0 0-3-3.87" />
      <path d="M16 3.13A4 4 0 0 1 16 11" />
    </svg>
  );
}
