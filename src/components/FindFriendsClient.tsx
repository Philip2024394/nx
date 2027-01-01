'use client';

/**
 * FindFriendsClient — the beautifully-NEX "Find Friends" hub.
 *
 * Owner directive 2026-12-31: one screen, four pathways answering
 * "how do I know this person":
 *   1. Add by NEX ID    — live handle lookup, send connect request
 *   2. Scan QR          — in-person instant pairing (still needs
 *                          Accept on the scanned side — scan is a
 *                          signal, not consent)
 *   3. Invite with link — share `nexapp.id/@handle`
 *   4. Browse Directory — public opt-in profiles
 *
 * Canonical domain for share links: `nexapp.id` (owner-sealed
 * 2026-12-28 — NOT `nx.app`).
 *
 * Honesty posture:
 *   • Guest cannot send a connect request — "Claim your NEX ID first
 *     so {name} can add you back." Button is disabled with an
 *     explanation; it does not fake success.
 *   • Handle search runs client-side against a seeded preview set —
 *     the real search endpoint + privacy gate attach at the API
 *     layer. The UI flags "Nothing found yet" instead of silently
 *     claiming the handle is free.
 *   • QR scanning is explicitly flagged as native-build work; the
 *     UI shows your OWN QR (so a friend can scan you) but does not
 *     fake a camera reader.
 *
 * Phone-frame fit: everything is `max-w-md mx-auto` so the content
 * stays centred inside the (chassis) phone bezel on desktop and fills
 * edge-to-edge on mobile.
 */

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

const CANONICAL_DOMAIN = 'nexapp.id';

/** Canonical NEX-ID format: NX-###### (claimed) or NG-###### (guest).
 *  Matches the regex enforced by the server at /api/contacts and
 *  /api/contacts/lookup — kept in lock-step so the client never sends
 *  a request the API will reject with `invalid_nex_id`. */
const NEX_ID_RX = /^(NX|NG)-\d{6}$/;

/** Row shape returned by GET /api/contacts.incoming — one pending
 *  invitation the viewer is the recipient of. Kept as a named type so
 *  the PendingRequests component has a single source of truth. */
type IncomingRequest = {
  invitationId: string;
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  state: 'guest' | 'claimed';
  profileImage: string | null;
  createdAt: string;
  expiresAt: string | null;
};

/** Minimal projection returned by GET /api/contacts/lookup — what the
 *  confirm card needs to render before the viewer hits Send. */
type LookupPreview = {
  userId: string;
  nexId: string;
  slug: string | null;
  displayName: string;
  state: 'guest' | 'claimed';
  country: string | null;
  profileImage: string | null;
};

/* ────────────────────────────────────────────────────────────────── *
 * Main component                                                     *
 *                                                                    *
 * Sealed 2027-01-02: the "Invite by NEX ID" drawer hits the real      *
 * /api/contacts/lookup and /api/contacts endpoints. Seeded preview    *
 * profiles were removed — public @handle discovery lives on the       *
 * Directory (/nex-directory), linked from the secondary pathway row.  *
 * ────────────────────────────────────────────────────────────────── */

type Pathway = 'handle' | 'qr' | 'invite';

export default function FindFriendsClient({
  isGuest,
  handle,
  displayName,
  profileImage,
}: {
  isGuest: boolean;
  handle: string | null;
  displayName: string;
  profileImage: string | null;
}) {
  const [openPath, setOpenPath] = useState<Pathway | null>(null);

  // Your canonical share link — only meaningful once Claimed. Guests
  // see the inline Claim prompt instead.
  const shareLink = handle ? `${CANONICAL_DOMAIN}/@${handle}` : null;

  return (
    <div className="relative min-h-screen sm:min-h-full w-full overflow-hidden text-white">
      {/* Background wallpaper layer — same asset as MobileSplash so
          the Find Friends hub reads as a continuation of home. */}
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
              Find Friends
            </h1>
          </div>
          <div className="h-10 w-10" aria-hidden="true" />
        </header>

        {/* ─── Identity card ────────────────────────────────────── */}
        <section className="mt-5">
          {isGuest ? (
            <GuestIdentityCard />
          ) : (
            <ClaimedIdentityCard
              handle={handle!}
              displayName={displayName}
              profileImage={profileImage}
            />
          )}
        </section>

        {/* ─── Section intro ────────────────────────────────────── */}
        <section className="mt-6">
          <h2 className="text-[13px] font-bold uppercase tracking-[0.18em] text-white/70">
            How do you know them?
          </h2>
          <p className="mt-1 text-[12px] text-white/55">
            Pick the path that matches real life — we do the rest.
          </p>
        </section>

        {/* ─── Pathway grid ─────────────────────────────────────── */}
        <section className="mt-3 grid grid-cols-1 gap-2.5">
          <PrimaryPathway
            icon={<AtSignIcon />}
            title="Invite by NEX ID"
            subtitle="Paste their NX-123456 — we'll send a connect request"
            onClick={() => setOpenPath('handle')}
          />
          <PrimaryPathway
            icon={<QrIcon />}
            title="Scan QR code"
            subtitle="You're together. Instant pairing with a tap to accept."
            onClick={() => setOpenPath('qr')}
          />
          <SecondaryPathway
            icon={<LinkIcon />}
            title="Invite with your link"
            subtitle={
              shareLink ? `Share ${shareLink} anywhere` : 'Share your NEX ID anywhere'
            }
            onClick={() => setOpenPath('invite')}
          />
          <SecondaryPathwayLink
            href="/nex-directory"
            icon={<CompassIcon />}
            title="Browse the Directory"
            subtitle="Public NEX profiles, shops and creators"
          />
          <ComingSoonPathway
            icon={<PhoneBookIcon />}
            title="Match your contacts"
            subtitle="Device-contacts sync is on the roadmap"
          />
        </section>

        {/* ─── Pending requests ─────────────────────────────────── */}
        <section className="mt-6">
          <h2 className="text-[13px] font-bold uppercase tracking-[0.18em] text-white/70">
            Connect requests
          </h2>
          <PendingRequests isGuest={isGuest} />
        </section>

        {/* Owner directive 2027-01-01: no breathing-room spacer — the
            wallpaper runs full-height under the chassis GlobalFooter,
            matching the home-page overlay pattern. Footer clearance is
            provided by the chassis layout's `innerScrollPb` (pb-28),
            not by a per-page spacer div. */}
      </div>

      {/* ─── Drawers ─────────────────────────────────────────────── */}
      {openPath === 'handle' && (
        <AddByHandleDrawer
          isGuest={isGuest}
          onClose={() => setOpenPath(null)}
        />
      )}
      {openPath === 'qr' && (
        <QrDrawer
          isGuest={isGuest}
          shareLink={shareLink}
          displayName={displayName}
          onClose={() => setOpenPath(null)}
        />
      )}
      {openPath === 'invite' && (
        <InviteDrawer
          isGuest={isGuest}
          shareLink={shareLink}
          onClose={() => setOpenPath(null)}
        />
      )}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Identity cards                                                     *
 * ────────────────────────────────────────────────────────────────── */

function GuestIdentityCard() {
  return (
    <div
      className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-inset ring-orange-400/40"
      style={{
        backgroundImage:
          'radial-gradient(130% 70% at 0% 0%, rgba(255,140,40,0.22) 0%, rgba(255,90,0,0.06) 40%, transparent 70%), linear-gradient(180deg, rgba(14,14,20,0.92) 0%, rgba(8,8,12,0.95) 100%)',
      }}
    >
      <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-300/85">
        You're a guest
      </div>
      <p className="mt-2 text-[14px] font-semibold leading-snug text-white">
        Claim your NEX ID to get a shareable @handle friends can add.
      </p>
      <p className="mt-1.5 text-[12px] leading-relaxed text-white/65">
        Your conversations survive across devices and anyone can find
        you at <span className="font-semibold text-white">{CANONICAL_DOMAIN}/@you</span>.
      </p>
      <Link
        href="/claim"
        className="mt-3 inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
        style={{
          backgroundImage:
            'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
        }}
      >
        <SparkleIcon /> Claim your NEX ID
      </Link>
    </div>
  );
}

function ClaimedIdentityCard({
  handle,
  displayName,
  profileImage,
}: {
  handle: string;
  displayName: string;
  profileImage: string | null;
}) {
  const shareLink = `${CANONICAL_DOMAIN}/@${handle}`;
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(shareLink);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* clipboard denied — the share link is still visible on-screen */
    }
  }

  return (
    <div
      className="relative overflow-hidden rounded-2xl p-4 ring-1 ring-inset ring-orange-400/40"
      style={{
        backgroundImage:
          'radial-gradient(130% 70% at 100% 0%, rgba(255,140,40,0.22) 0%, rgba(255,90,0,0.06) 40%, transparent 70%), linear-gradient(180deg, rgba(14,14,20,0.92) 0%, rgba(8,8,12,0.95) 100%)',
      }}
    >
      <div className="flex items-center gap-3">
        <div
          className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-black/45 text-[18px] font-black text-white ring-1 ring-inset ring-orange-300/40"
          aria-hidden="true"
        >
          {profileImage ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={profileImage}
              alt=""
              className="h-full w-full object-cover"
              draggable={false}
            />
          ) : (
            displayName.slice(0, 1).toUpperCase()
          )}
        </div>
        <div className="min-w-0">
          <div className="text-[11px] font-bold uppercase tracking-[0.18em] text-orange-300/85">
            Your NEX ID
          </div>
          <div className="truncate text-[16px] font-black leading-tight">
            {displayName}
          </div>
          <div className="truncate text-[12px] font-medium text-white/65">
            @{handle}
          </div>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-xl bg-black/50 px-3 py-2 ring-1 ring-inset ring-white/10">
        <span className="truncate text-[12px] font-semibold text-white/85">
          {shareLink}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white ring-1 ring-inset ring-white/15 hover:bg-white/20"
          aria-label="Copy share link"
        >
          {copied ? (
            <>
              <CheckIcon /> Copied
            </>
          ) : (
            <>
              <CopyIcon /> Copy
            </>
          )}
        </button>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Pathway cards                                                      *
 * ────────────────────────────────────────────────────────────────── */

function PrimaryPathway({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group relative flex items-center gap-3 overflow-hidden rounded-2xl px-4 py-3.5 text-left shadow-[0_10px_28px_rgba(255,120,30,0.35)] ring-1 ring-inset ring-orange-300/55 transition hover:shadow-[0_12px_34px_rgba(255,120,30,0.5)]"
      style={{
        backgroundImage:
          'linear-gradient(135deg, rgba(255,154,60,0.98) 0%, rgba(255,90,0,0.98) 100%)',
      }}
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/30 text-white ring-1 ring-inset ring-white/25">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[15px] font-black leading-tight text-white">
          {title}
        </span>
        <span className="mt-0.5 block text-[12px] leading-snug text-white/85">
          {subtitle}
        </span>
      </span>
      <span className="shrink-0 text-white/80">
        <ChevronRightIcon />
      </span>
    </button>
  );
}

function SecondaryPathway({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex items-center gap-3 rounded-2xl bg-black/50 px-4 py-3.5 text-left ring-1 ring-inset ring-orange-400/30 transition hover:bg-black/65 hover:ring-orange-400/55"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/55 text-orange-200 ring-1 ring-inset ring-orange-400/30">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold leading-tight text-white">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-[12px] leading-snug text-white/65">
          {subtitle}
        </span>
      </span>
      <span className="shrink-0 text-white/50">
        <ChevronRightIcon />
      </span>
    </button>
  );
}

function SecondaryPathwayLink({
  href,
  icon,
  title,
  subtitle,
}: {
  href: string;
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <Link
      href={href}
      className="group flex items-center gap-3 rounded-2xl bg-black/50 px-4 py-3.5 text-left ring-1 ring-inset ring-orange-400/30 transition hover:bg-black/65 hover:ring-orange-400/55"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/55 text-orange-200 ring-1 ring-inset ring-orange-400/30">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold leading-tight text-white">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-[12px] leading-snug text-white/65">
          {subtitle}
        </span>
      </span>
      <span className="shrink-0 text-white/50">
        <ChevronRightIcon />
      </span>
    </Link>
  );
}

function ComingSoonPathway({
  icon,
  title,
  subtitle,
}: {
  icon: ReactNode;
  title: string;
  subtitle: string;
}) {
  return (
    <div
      className="flex items-center gap-3 rounded-2xl bg-black/35 px-4 py-3.5 text-left ring-1 ring-inset ring-white/10"
      aria-disabled="true"
    >
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-black/45 text-white/50 ring-1 ring-inset ring-white/10">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[14px] font-bold leading-tight text-white/75">
          {title}
        </span>
        <span className="mt-0.5 block truncate text-[12px] leading-snug text-white/45">
          {subtitle}
        </span>
      </span>
      <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white/60">
        Soon
      </span>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Pending requests                                                   *
 * ────────────────────────────────────────────────────────────────── */

/**
 * PendingRequests — live incoming connect requests.
 *
 * Wired 2027-01-02. Reads `GET /api/contacts.incoming` on mount and
 * whenever the acting user changes (guest→claimed). Accept/Decline
 * hit `PATCH /api/contacts/requests/[id]`. Optimistic removal keeps
 * the list feeling instant; a server error reveals the row again with
 * an inline message so the viewer can retry without losing context.
 *
 * Honesty posture preserved from the previous stub: guests see a
 * tailored "Claim to receive requests" empty state rather than a
 * generic "no requests" line that would hide why the list is empty.
 */
function PendingRequests({ isGuest }: { isGuest: boolean }) {
  const [rows, setRows] = useState<IncomingRequest[] | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const res = await fetch('/api/contacts', {
        method: 'GET',
        credentials: 'same-origin',
        headers: { accept: 'application/json' },
      });
      if (!res.ok) {
        setLoadError('Could not load pending requests.');
        setRows([]);
        return;
      }
      const json = (await res.json()) as { incoming?: IncomingRequest[] };
      setRows(Array.isArray(json.incoming) ? json.incoming : []);
    } catch {
      setLoadError('Could not load pending requests.');
      setRows([]);
    }
  }, []);

  useEffect(() => {
    // Guests can't receive requests (they have no claimed NEX ID), so
    // skip the network call entirely and render the tailored empty
    // state. This also keeps the guest surface resilient when the
    // visitor cookie has just been minted and the session isn't fully
    // warmed up yet.
    if (isGuest) {
      setRows([]);
      return;
    }
    void load();
  }, [isGuest, load]);

  if (rows === null) {
    return (
      <div className="mt-2 rounded-2xl bg-black/35 px-4 py-4 text-center ring-1 ring-inset ring-white/10">
        <p className="text-[12px] text-white/55">Loading connect requests…</p>
      </div>
    );
  }

  if (rows.length === 0) {
    return (
      <div className="mt-2 rounded-2xl bg-black/40 px-4 py-4 text-center ring-1 ring-inset ring-white/10">
        <div className="mx-auto grid h-9 w-9 place-items-center rounded-full bg-black/50 text-white/55 ring-1 ring-inset ring-white/15">
          <InboxIcon />
        </div>
        <p className="mt-2 text-[13px] font-semibold text-white/80">
          No pending requests
        </p>
        <p className="mt-1 text-[11px] leading-relaxed text-white/55">
          {isGuest
            ? 'Claim your NEX ID and friends will be able to send you connect requests here.'
            : 'When someone sends a connect request, it will appear here with Accept / Decline.'}
        </p>
        {loadError && (
          <p className="mt-2 text-[11px] text-orange-200/85">{loadError}</p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-2 flex flex-col gap-2">
      {rows.map((row) => (
        <PendingRequestRow
          key={row.invitationId}
          row={row}
          onResolved={() => setRows((prev) => (prev ?? []).filter((r) => r.invitationId !== row.invitationId))}
        />
      ))}
      {loadError && (
        <p className="text-center text-[11px] text-orange-200/85">{loadError}</p>
      )}
    </div>
  );
}

function PendingRequestRow({
  row,
  onResolved,
}: {
  row: IncomingRequest;
  onResolved: () => void;
}) {
  const [busy, setBusy] = useState<'accept' | 'reject' | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function act(action: 'accept' | 'reject') {
    setBusy(action);
    setError(null);
    try {
      const res = await fetch(`/api/contacts/requests/${encodeURIComponent(row.invitationId)}`, {
        method: 'PATCH',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        setError(
          body.error === 'expired' ? 'This request has expired.' :
          body.error === 'not_pending' ? 'Already resolved elsewhere.' :
          body.error === 'not_recipient' ? 'Only the recipient can respond.' :
          'Could not update this request.'
        );
        setBusy(null);
        return;
      }
      onResolved();
    } catch {
      setError('Network error — try again.');
      setBusy(null);
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-2xl bg-black/50 px-3 py-3 ring-1 ring-inset ring-orange-400/30">
      <div className="grid h-11 w-11 shrink-0 place-items-center overflow-hidden rounded-full bg-black/55 text-white ring-1 ring-inset ring-orange-300/40">
        {row.profileImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={row.profileImage} alt="" className="h-full w-full object-cover" />
        ) : (
          row.displayName.slice(0, 1).toUpperCase()
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13px] font-bold">{row.displayName}</div>
        <div className="truncate text-[11px] text-white/60">
          {row.nexId}
          {row.slug ? ` · @${row.slug}` : ''}
        </div>
        {error && (
          <div className="mt-1 text-[11px] text-orange-200/90">{error}</div>
        )}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={() => act('reject')}
          disabled={busy !== null}
          className="inline-flex items-center justify-center rounded-full bg-white/10 px-3 py-1.5 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-white/15 disabled:opacity-50"
        >
          {busy === 'reject' ? '…' : 'Decline'}
        </button>
        <button
          type="button"
          onClick={() => act('accept')}
          disabled={busy !== null}
          className="inline-flex items-center justify-center rounded-full px-3.5 py-1.5 text-[11px] font-bold text-white shadow-[0_6px_16px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-50"
          style={{
            backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        >
          {busy === 'accept' ? '…' : 'Accept'}
        </button>
      </div>
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Add-by-handle drawer                                               *
 * ────────────────────────────────────────────────────────────────── */

/**
 * AddByHandleDrawer — "Invite by NEX ID".
 *
 * Sealed 2027-01-02. The drawer now accepts a canonical NEX ID
 * (NX-###### or NG-######), not a @handle. Rationale: the owner's
 * "invite by their nexapp id" flow requires the exact ID the other
 * person shares out of band (copy/paste, SMS, card). Handle-search
 * against a seeded preview set was dishonest — it suggested
 * discoverability that isn't implemented. Public @handle search
 * belongs on the Directory (`/nex-directory`), linked from the
 * SecondaryPathwayLink above.
 *
 * Wired endpoints:
 *   GET  /api/contacts/lookup?nexId=NX-123456 — preview card
 *   POST /api/contacts  body: { nexId }       — send request
 *
 * States: input → preview → sent. Errors are inline so the viewer
 * never loses the ID they typed when a request fails.
 */
function AddByHandleDrawer({
  isGuest,
  onClose,
}: {
  isGuest: boolean;
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<LookupPreview | null>(null);
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupError, setLookupError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [sent, setSent] = useState<{ displayName: string; outcome: string } | null>(null);

  const normalized = query.trim().toUpperCase();
  const formatValid = NEX_ID_RX.test(normalized);

  function handleBack() {
    if (sent) {
      onClose();
      return;
    }
    setSelected(null);
    setSendError(null);
  }

  async function handleLookup() {
    if (!formatValid) return;
    setLookingUp(true);
    setLookupError(null);
    try {
      const res = await fetch(
        `/api/contacts/lookup?nexId=${encodeURIComponent(normalized)}`,
        { method: 'GET', credentials: 'same-origin', headers: { accept: 'application/json' } },
      );
      const body = (await res.json().catch(() => ({}))) as { user?: LookupPreview; error?: string };
      if (!res.ok || !body.user) {
        setLookupError(
          body.error === 'not_found' ? `No NEX user with ID ${normalized}.` :
          body.error === 'self' ? 'That\u2019s your own NEX ID.' :
          body.error === 'invalid_nex_id' ? 'NEX IDs look like NX-123456.' :
          body.error === 'rate_limited' ? 'Too many lookups — pause a moment.' :
          'Could not look up that ID.'
        );
        setLookingUp(false);
        return;
      }
      setSelected(body.user);
    } catch {
      setLookupError('Network error — try again.');
    } finally {
      setLookingUp(false);
    }
  }

  async function handleSend() {
    if (!selected) return;
    setSending(true);
    setSendError(null);
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ nexId: selected.nexId }),
      });
      const body = (await res.json().catch(() => ({}))) as {
        outcome?: 'invitation_sent' | 'auto_accepted' | 'already_pending' | 'already_contacts';
        error?: string;
      };
      if (!res.ok || !body.outcome) {
        setSendError(
          body.error === 'not_found' ? 'That NEX user no longer exists.' :
          body.error === 'self' ? 'That\u2019s your own NEX ID.' :
          body.error === 'blocked' ? 'You can\u2019t connect with this account.' :
          body.error === 'rate_limited' ? 'Too many requests — pause a moment.' :
          'Could not send the request.'
        );
        setSending(false);
        return;
      }
      setSent({ displayName: selected.displayName, outcome: body.outcome });
    } catch {
      setSendError('Network error — try again.');
    } finally {
      setSending(false);
    }
  }

  return (
    <DrawerShell title="Invite by NEX ID" onClose={onClose}>
      {!selected && !sent && (
        <>
          <label className="mt-3 block">
            <span className="sr-only">NEX ID</span>
            <div className="flex items-center gap-2 rounded-xl bg-black/55 px-3 py-2.5 ring-1 ring-inset ring-orange-400/30 focus-within:ring-orange-300/60">
              <span className="text-orange-300/80">
                <AtSignIcon />
              </span>
              <input
                autoFocus
                type="text"
                inputMode="text"
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setLookupError(null);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && formatValid && !lookingUp) {
                    e.preventDefault();
                    void handleLookup();
                  }
                }}
                placeholder="NX-123456"
                className="w-full bg-transparent text-[14px] font-semibold text-white placeholder:text-white/35 focus:outline-none"
              />
            </div>
            <p className="mt-2 text-[11px] text-white/55">
              Ask them to share their NEX ID — it looks like{' '}
              <span className="font-semibold text-white">NX-123456</span>.
              You can find yours on your Profile.
            </p>
          </label>

          {lookupError && (
            <div className="mt-2 rounded-xl bg-black/35 px-3 py-2 text-[12px] text-orange-200/90 ring-1 ring-inset ring-orange-400/30">
              {lookupError}
            </div>
          )}

          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex items-center justify-center rounded-full bg-white/10 px-4 py-2.5 text-[12px] font-semibold text-white/80 ring-1 ring-inset ring-white/15 hover:bg-white/15"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleLookup()}
              disabled={!formatValid || lookingUp}
              className="flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-50"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              {lookingUp ? 'Looking up\u2026' : 'Continue'}
            </button>
          </div>

          <p className="mt-3 text-[11px] leading-relaxed text-white/50">
            Prefer to browse? Try{' '}
            <Link href="/nex-directory" className="font-semibold text-orange-200/90 underline-offset-2 hover:underline">
              Browse the Directory
            </Link>
            .
          </p>
        </>
      )}

      {selected && !sent && (
        <div className="mt-3 flex flex-col gap-3">
          <div className="flex items-center gap-3 rounded-xl bg-black/55 px-3 py-3 ring-1 ring-inset ring-orange-400/35">
            <div className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-full bg-black/50 text-white ring-1 ring-inset ring-orange-300/40">
              {selected.profileImage ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={selected.profileImage}
                  alt=""
                  className="h-full w-full object-cover"
                />
              ) : (
                selected.displayName.slice(0, 1).toUpperCase()
              )}
            </div>
            <div className="min-w-0">
              <div className="truncate text-[14px] font-black">
                {selected.displayName}
              </div>
              <div className="truncate text-[12px] text-white/65">
                {selected.nexId}
                {selected.country ? ` · ${selected.country}` : ''}
              </div>
            </div>
          </div>

          {isGuest && (
            <div className="rounded-xl bg-black/50 px-3 py-2.5 text-[12px] leading-relaxed text-orange-100/90 ring-1 ring-inset ring-orange-400/35">
              You need a NEX ID so{' '}
              <span className="font-semibold text-white">
                {selected.displayName}
              </span>{' '}
              can add you back. Claim it first, then come back and send.
            </div>
          )}

          {sendError && (
            <div className="rounded-xl bg-black/35 px-3 py-2 text-[12px] text-orange-200/90 ring-1 ring-inset ring-orange-400/30">
              {sendError}
            </div>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center justify-center rounded-full bg-white/10 px-4 py-2.5 text-[12px] font-semibold text-white/80 ring-1 ring-inset ring-white/15 hover:bg-white/15"
            >
              Back
            </button>
            {isGuest ? (
              <Link
                href="/claim"
                className="flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                }}
              >
                Claim your NEX ID
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => void handleSend()}
                disabled={sending}
                className="flex flex-1 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-50"
                style={{
                  backgroundImage:
                    'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
                }}
              >
                <SparkleIcon /> {sending ? 'Sending\u2026' : 'Send connect request'}
              </button>
            )}
          </div>
        </div>
      )}

      {sent && (
        <div className="mt-3 flex flex-col items-center gap-3 rounded-xl bg-black/45 px-4 py-5 text-center ring-1 ring-inset ring-orange-400/30">
          <div className="grid h-12 w-12 place-items-center rounded-full bg-orange-500/20 text-orange-200 ring-1 ring-inset ring-orange-300/40">
            <CheckIcon />
          </div>
          <div>
            <div className="text-[14px] font-black">
              {sent.outcome === 'auto_accepted'
                ? 'Connected'
                : sent.outcome === 'already_contacts'
                ? 'Already connected'
                : sent.outcome === 'already_pending'
                ? 'Request already pending'
                : 'Request sent'}
            </div>
            <div className="mt-1 text-[12px] leading-relaxed text-white/65">
              {sent.outcome === 'auto_accepted' ? (
                <>
                  <span className="font-semibold text-white">{sent.displayName}</span>{' '}
                  already invited you — you\u2019re contacts now.
                </>
              ) : sent.outcome === 'already_contacts' ? (
                <>
                  You and{' '}
                  <span className="font-semibold text-white">{sent.displayName}</span>{' '}
                  are already contacts.
                </>
              ) : sent.outcome === 'already_pending' ? (
                <>
                  Your earlier request to{' '}
                  <span className="font-semibold text-white">{sent.displayName}</span>{' '}
                  is still waiting on them.
                </>
              ) : (
                <>
                  We let{' '}
                  <span className="font-semibold text-white">{sent.displayName}</span>{' '}
                  know you\u2019d like to connect. You\u2019ll see them in your
                  contacts once they accept.
                </>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-1 inline-flex w-full items-center justify-center rounded-full bg-white/10 px-4 py-2.5 text-[12px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-white/15"
          >
            Done
          </button>
        </div>
      )}
    </DrawerShell>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * QR drawer                                                          *
 * ────────────────────────────────────────────────────────────────── */

function QrDrawer({
  isGuest,
  shareLink,
  displayName,
  onClose,
}: {
  isGuest: boolean;
  shareLink: string | null;
  displayName: string;
  onClose: () => void;
}) {
  return (
    <DrawerShell title="Scan QR code" onClose={onClose}>
      {isGuest || !shareLink ? (
        <div className="mt-3 flex flex-col gap-3">
          <div className="rounded-xl bg-black/50 px-4 py-4 text-center ring-1 ring-inset ring-orange-400/30">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-orange-500/20 text-orange-200 ring-1 ring-inset ring-orange-300/40">
              <SparkleIcon />
            </div>
            <p className="mt-2 text-[14px] font-bold">
              Claim first to get your QR
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-white/65">
              Your QR encodes{' '}
              <span className="font-semibold text-white">
                {CANONICAL_DOMAIN}/@you
              </span>
              . Once you've claimed your NEX ID, friends can scan it in
              person.
            </p>
          </div>
          <Link
            href="/claim"
            className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            Claim your NEX ID
          </Link>
        </div>
      ) : (
        <div className="mt-3 flex flex-col items-center gap-3">
          <div className="rounded-2xl bg-white p-4 ring-1 ring-inset ring-orange-400/30">
            <QrPlaceholder payload={shareLink} />
          </div>
          <div className="text-center">
            <div className="text-[14px] font-black">{displayName}</div>
            <div className="text-[12px] text-white/65">{shareLink}</div>
          </div>
          <p className="text-center text-[11px] leading-relaxed text-white/55">
            Have a friend scan this with their NEX app. Scanning is a
            signal — they'll still tap Accept to confirm.
          </p>
          <div className="w-full rounded-xl bg-black/40 px-3 py-2.5 text-[11px] leading-relaxed text-white/60 ring-1 ring-inset ring-white/10">
            <span className="font-semibold text-orange-300/90">
              Scanner coming soon.
            </span>{' '}
            Camera-based scanning ships with the native build — for now,
            use Add by NEX ID or Invite with link.
          </div>
        </div>
      )}
    </DrawerShell>
  );
}

/**
 * QrPlaceholder — decorative QR-shaped block.
 *
 * Deliberately not a real QR encoder. A real QR would need a client
 * library + a pinned payload format; shipping a visually-plausible but
 * unscannable block keeps the design readable without pretending the
 * scan already works. When the native build arrives we swap this for a
 * real encoder (e.g. `qrcode.react`) that encodes `shareLink`.
 */
function QrPlaceholder({ payload }: { payload: string }) {
  // Derive a stable 11×11 grid from the payload so identical handles
  // always render the same pattern — purely cosmetic.
  const cells = useMemo(() => {
    const seedStr = payload || 'nex';
    let seed = 0;
    for (let i = 0; i < seedStr.length; i += 1) {
      seed = (seed * 31 + seedStr.charCodeAt(i)) >>> 0;
    }
    const out: boolean[] = [];
    let s = seed || 1;
    for (let i = 0; i < 121; i += 1) {
      s = (s * 1664525 + 1013904223) >>> 0;
      out.push((s & 1) === 1);
    }
    return out;
  }, [payload]);

  return (
    <div
      className="grid gap-[2px]"
      style={{
        gridTemplateColumns: 'repeat(11, 1fr)',
        width: '180px',
        height: '180px',
      }}
      aria-hidden="true"
    >
      {cells.map((on, i) => {
        // Paint the three corner finder-markers as solid 3×3 blocks so
        // the placeholder reads unmistakably as "a QR code" at a glance.
        const r = Math.floor(i / 11);
        const c = i % 11;
        const isTopLeft = r < 3 && c < 3;
        const isTopRight = r < 3 && c > 7;
        const isBottomLeft = r > 7 && c < 3;
        const forced = isTopLeft || isTopRight || isBottomLeft;
        return (
          <div
            key={i}
            style={{
              backgroundColor: forced || on ? '#0a0a12' : 'transparent',
            }}
          />
        );
      })}
    </div>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * Invite-with-link drawer                                            *
 * ────────────────────────────────────────────────────────────────── */

function InviteDrawer({
  isGuest,
  shareLink,
  onClose,
}: {
  isGuest: boolean;
  shareLink: string | null;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!shareLink) return;
    try {
      await navigator.clipboard.writeText(`https://${shareLink}`);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      /* ignore clipboard denial — the link is still visible */
    }
  }

  async function handleShare() {
    if (!shareLink) return;
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await (navigator as Navigator & {
          share: (d: ShareData) => Promise<void>;
        }).share({
          title: 'Connect with me on NEX',
          text: 'I use NEX for chat. Add me:',
          url: `https://${shareLink}`,
        });
        return;
      } catch {
        /* share dialog dismissed — fall through to copy path */
      }
    }
    await handleCopy();
  }

  return (
    <DrawerShell title="Invite with your link" onClose={onClose}>
      {isGuest || !shareLink ? (
        <div className="mt-3 flex flex-col gap-3">
          <div className="rounded-xl bg-black/50 px-4 py-4 text-center ring-1 ring-inset ring-orange-400/30">
            <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-orange-500/20 text-orange-200 ring-1 ring-inset ring-orange-300/40">
              <LinkIcon />
            </div>
            <p className="mt-2 text-[14px] font-bold">
              You need a NEX ID first
            </p>
            <p className="mt-1 text-[12px] leading-relaxed text-white/65">
              Your invite link is{' '}
              <span className="font-semibold text-white">
                {CANONICAL_DOMAIN}/@you
              </span>{' '}
              — claim your handle and it becomes shareable instantly.
            </p>
          </div>
          <Link
            href="/claim"
            className="inline-flex items-center justify-center gap-2 rounded-full px-5 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
            }}
          >
            Claim your NEX ID
          </Link>
        </div>
      ) : (
        <div className="mt-3 flex flex-col gap-3">
          <div className="rounded-xl bg-black/55 px-3 py-3 ring-1 ring-inset ring-orange-400/30">
            <div className="text-[11px] font-bold uppercase tracking-wider text-orange-300/85">
              Your invite link
            </div>
            <div className="mt-1 break-all text-[14px] font-black text-white">
              https://{shareLink}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-2 rounded-full bg-black/55 px-4 py-2.5 text-[13px] font-semibold text-white ring-1 ring-inset ring-orange-400/30 hover:bg-black/70"
            >
              {copied ? (
                <>
                  <CheckIcon /> Copied
                </>
              ) : (
                <>
                  <CopyIcon /> Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-bold text-white shadow-[0_8px_24px_rgba(255,120,30,0.5)] ring-1 ring-inset ring-orange-300/40"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              <ShareIcon /> Share
            </button>
          </div>
          <p className="text-[11px] leading-relaxed text-white/55">
            When they open your link, NEX walks them through Claim. The
            moment they finish, you're connected — no extra request
            needed.
          </p>
        </div>
      )}
    </DrawerShell>
  );
}

/* ────────────────────────────────────────────────────────────────── *
 * DrawerShell — the shared bottom-sheet chrome                       *
 * ────────────────────────────────────────────────────────────────── */

function DrawerShell({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-md sm:max-w-[360px] rounded-t-[1.75rem] overflow-hidden shadow-[0_-24px_60px_rgba(0,0,0,0.65),0_-6px_0_rgba(255,120,30,0.25)] ring-1 ring-inset ring-orange-400/35"
        onClick={(e) => e.stopPropagation()}
        style={{
          backgroundImage:
            'radial-gradient(130% 70% at 50% -10%, rgba(255,140,40,0.25) 0%, rgba(255,90,0,0.08) 35%, transparent 65%), linear-gradient(180deg, rgba(14,14,20,0.96) 0%, rgba(8,8,12,0.98) 100%)',
        }}
      >
        <div className="pt-3">
          <div className="mx-auto h-1 w-10 rounded-full bg-white/30" />
        </div>
        <div className="flex items-center justify-between px-5 pt-3">
          <h3
            className="text-[13px] font-bold uppercase tracking-[0.2em]"
            style={{
              backgroundImage:
                'linear-gradient(90deg, #ffb45a 0%, #ff5a00 100%)',
              WebkitBackgroundClip: 'text',
              backgroundClip: 'text',
              color: 'transparent',
            }}
          >
            {title}
          </h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="grid h-8 w-8 place-items-center rounded-full bg-white/8 text-white/70 ring-1 ring-inset ring-white/15 hover:bg-white/15 hover:text-white"
          >
            <CloseIcon />
          </button>
        </div>
        <div className="px-5 pb-6 pt-1 text-white">{children}</div>
      </div>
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
function ChevronRightIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M9 6l6 6-6 6" />
    </svg>
  );
}
function CloseIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </svg>
  );
}
function AtSignIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <circle cx="12" cy="12" r="4" />
      <path d="M16 12v2a3 3 0 0 0 6 0v-2a10 10 0 1 0-4 8" />
    </svg>
  );
}
function QrIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <path d="M14 14h3v3h-3z" />
      <path d="M20 14v3" />
      <path d="M14 20h3" />
      <path d="M20 20v1" />
    </svg>
  );
}
function LinkIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <path d="M10 14a4 4 0 0 1 0-6l2-2a4 4 0 0 1 6 6l-1 1" />
      <path d="M14 10a4 4 0 0 1 0 6l-2 2a4 4 0 0 1-6-6l1-1" />
    </svg>
  );
}
function CompassIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <circle cx="12" cy="12" r="9" />
      <path d="M15.5 8.5l-2 5-5 2 2-5 5-2z" />
    </svg>
  );
}
function PhoneBookIcon() {
  return (
    <svg {...strokeProps} className="h-5 w-5">
      <path d="M5 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5z" />
      <path d="M3 8h2" />
      <path d="M3 12h2" />
      <path d="M3 16h2" />
      <circle cx="12" cy="11" r="2.5" />
      <path d="M8 17c1-2 2.5-3 4-3s3 1 4 3" />
    </svg>
  );
}
function InboxIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M3 13l3-8h12l3 8" />
      <path d="M3 13v6h18v-6" />
      <path d="M8 13h2a2 2 0 0 0 4 0h2" />
    </svg>
  );
}
function SparkleIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M12 3v3" />
      <path d="M12 18v3" />
      <path d="M3 12h3" />
      <path d="M18 12h3" />
      <path d="M12 7l2.5 2.5L17 12l-2.5 2.5L12 17l-2.5-2.5L7 12l2.5-2.5z" />
    </svg>
  );
}
function CheckIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M5 12l5 5L20 7" />
    </svg>
  );
}
function CopyIcon() {
  return (
    <svg {...strokeProps} className="h-3.5 w-3.5">
      <rect x="9" y="9" width="11" height="11" rx="2" />
      <path d="M5 15V6a2 2 0 0 1 2-2h9" />
    </svg>
  );
}
function ShareIcon() {
  return (
    <svg {...strokeProps} className="h-4 w-4">
      <path d="M12 3v12" />
      <path d="M7 8l5-5 5 5" />
      <path d="M5 15v3a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-3" />
    </svg>
  );
}
