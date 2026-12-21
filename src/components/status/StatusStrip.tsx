'use client';

/**
 * StatusStrip — horizontal row of the viewer's own entry plus their
 * contacts, with THREE visual tiers.
 *
 * Owner directive (2026-12-20): the strip must distinguish
 *   1. UNREAD active statuses — contact posted and viewer hasn't seen.
 *   2. READ active statuses   — contact posted and viewer has seen all.
 *   3. NO active statuses     — contact exists but hasn't posted.
 *
 * Previously the strip collapsed (2) and (3) into a single grey-rim
 * state; that was misleading. The three states now get distinct
 * visuals — brand-gradient ring for (1), muted ink-300 ring for (2),
 * no ring at all for (3) — and distinct ordering (unread → read →
 * no-active, with self always first).
 *
 * Data contract: parent supplies BOTH the feed (from
 * `GET /api/statuses`) and the contacts list (from
 * `GET /api/contacts`). Contacts missing from the feed render as
 * "no active" tiles. The feed drives (1) and (2); the contacts list
 * fills in (3). This is the minimum data the strip needs to render
 * the three states correctly — the server does NOT need a new
 * endpoint.
 *
 * Why this isn't server-side: the feed is scoped by audience gate
 * (only groups the viewer can see). Contacts without published or
 * audience-accessible statuses are legitimately not in the feed
 * response — but they ARE still the viewer's contacts. Merging on the
 * client keeps the server endpoint pure and lets this component
 * remain the single rendering authority for ordering + visual tier.
 */

import Avatar from '@/components/Avatar';
import type { StatusContactRow, StatusFeedGroup } from '@/lib/status/client';
import { DailyThoughtCard } from '@/components/status/DailyThoughtCard';

export type StatusStripProps = {
  groups: StatusFeedGroup[];
  contacts: StatusContactRow[];
  onOpenOwner: (group: StatusFeedGroup) => void;
  onStartCreate: () => void;
  /**
   * Fired when the viewer taps a contact that has no active statuses.
   * The parent can open that contact's profile / chat — the strip
   * itself does nothing further. Optional; if omitted, no-active
   * tiles are rendered but non-interactive.
   */
  onOpenContact?: (contact: StatusContactRow) => void;
  /**
   * NEX Daily Thought™ (owner directive 2026-12-20). When provided,
   * renders a distinctive orange "Daily" tile FIRST in the strip,
   * before Self and all contacts. `opened === false` shows the
   * pulsing-unread state; `opened === true` shows the calm viewed
   * state; `opened === null` shows a loading placeholder. Omitting
   * `dailyThought` entirely (undefined) hides the tile — used by
   * surfaces that have not yet opted into the feature.
   */
  dailyThought?: {
    opened: boolean | null;
    onOpen: () => void;
  };
};

type Tier = 'self' | 'unread' | 'read' | 'none';

type StripEntry =
  | { tier: 'self'; group: StatusFeedGroup }
  | { tier: 'unread'; group: StatusFeedGroup }
  | { tier: 'read'; group: StatusFeedGroup }
  | { tier: 'none'; contact: StatusContactRow };

function partition(
  groups: StatusFeedGroup[],
  contacts: StatusContactRow[],
): StripEntry[] {
  const selfGroup = groups.find((g) => g.isSelf) ?? null;
  const otherGroups = groups.filter((g) => !g.isSelf);

  const ownerIdsInFeed = new Set(otherGroups.map((g) => g.owner.id));

  const unread = otherGroups
    .filter((g) => g.unread && g.statuses.length > 0)
    .sort((a, b) =>
      (b.statuses[0]?.createdAt ?? '').localeCompare(a.statuses[0]?.createdAt ?? ''),
    );
  const read = otherGroups
    .filter((g) => !g.unread && g.statuses.length > 0)
    .sort((a, b) =>
      (b.statuses[0]?.createdAt ?? '').localeCompare(a.statuses[0]?.createdAt ?? ''),
    );

  const noActive = contacts
    .filter((c) => !ownerIdsInFeed.has(c.userId))
    .sort((a, b) => a.displayName.localeCompare(b.displayName));

  const out: StripEntry[] = [];
  if (selfGroup) out.push({ tier: 'self', group: selfGroup });
  for (const g of unread) out.push({ tier: 'unread', group: g });
  for (const g of read) out.push({ tier: 'read', group: g });
  for (const c of noActive) out.push({ tier: 'none', contact: c });
  return out;
}

export default function StatusStrip({
  groups,
  contacts,
  onOpenOwner,
  onStartCreate,
  onOpenContact,
  dailyThought,
}: StatusStripProps) {
  const entries = partition(groups, contacts);
  const hasAnyActive = groups.some((g) => !g.isSelf && g.statuses.length > 0);
  const hasAnyContact = contacts.length > 0;

  return (
    <div>
      <div
        role="list"
        aria-label="Statuses"
        className="flex gap-3 px-3 py-2 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {/* NEX Daily Thought — featured, leftmost. Owner directive
            2026-12-20: "Place the Daily Thought card directly
            underneath the Contacts header, before the ordinary
            contact status items." It is NOT counted as a contact and
            does NOT feed into the (self / unread / read / none)
            partition above. */}
        {dailyThought && (
          <DailyThoughtCard
            opened={dailyThought.opened}
            onOpen={dailyThought.onOpen}
          />
        )}
        {entries.map((entry) =>
          entry.tier === 'self' ? (
            <SelfTile
              key="self"
              group={entry.group}
              onOpen={() =>
                entry.group.statuses.length > 0 ? onOpenOwner(entry.group) : onStartCreate()
              }
              onCreate={onStartCreate}
            />
          ) : entry.tier === 'unread' || entry.tier === 'read' ? (
            <ActiveTile
              key={entry.group.owner.id}
              tier={entry.tier}
              group={entry.group}
              onOpen={() => onOpenOwner(entry.group)}
            />
          ) : (
            <NoActiveTile
              key={entry.contact.userId}
              contact={entry.contact}
              onOpen={onOpenContact ? () => onOpenContact(entry.contact) : undefined}
            />
          ),
        )}
      </div>

      {/* Polished empty state below the row when there's nothing yet
          to look at — self tile is always present, so the row itself
          never collapses, but the caption changes to explain what's
          going on. */}
      {!hasAnyActive && (
        <div className="px-4 pb-3 text-[11px] text-ink-500">
          {hasAnyContact
            ? 'None of your contacts have posted a status in the last 24 hours.'
            : 'Add contacts and their statuses will appear here.'}
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------------------- */
/* Tier 1 & 2 — active status owner                                        */
/* ---------------------------------------------------------------------- */

function ActiveTile({
  tier,
  group,
  onOpen,
}: {
  tier: 'unread' | 'read';
  group: StatusFeedGroup;
  onOpen: () => void;
}) {
  const count = group.statuses.length;
  const ringClass =
    tier === 'unread'
      ? 'bg-gradient-to-tr from-brand-500 via-brand-600 to-pink-500'
      : // Read-but-active: muted ink-300 ring, same thickness as
        // unread. Stays visually distinct from "no active" (which has
        // no ring at all) but doesn't shout for attention.
        'bg-ink-300';
  return (
    <button
      type="button"
      role="listitem"
      onClick={onOpen}
      aria-label={`${tier === 'unread' ? 'View new status from' : 'View seen status from'} ${group.owner.displayName}${count > 1 ? ` · ${count} active` : ''}`}
      className="flex flex-col items-center gap-1.5 flex-none focus:outline-none"
    >
      <span className={`relative rounded-xl p-[2px] transition active:scale-[0.97] ${ringClass}`}>
        <Avatar name={group.owner.displayName} src={group.owner.profileImage} size={40} />
        {count > 1 && (
          <span
            aria-hidden="true"
            className={`absolute -bottom-1 -right-1 min-w-[18px] h-[18px] grid place-items-center px-1 rounded-full text-white text-[10px] font-semibold ring-2 ring-white ${
              tier === 'unread' ? 'bg-brand-500' : 'bg-ink-400'
            }`}
          >
            {count}
          </span>
        )}
      </span>
      <span
        className={`text-[11px] max-w-[64px] truncate ${
          tier === 'unread' ? 'text-ink-900 font-medium' : 'text-ink-700'
        }`}
      >
        {group.owner.displayName}
      </span>
    </button>
  );
}

/* ---------------------------------------------------------------------- */
/* Tier 3 — contact without active statuses                                */
/* ---------------------------------------------------------------------- */

function NoActiveTile({
  contact,
  onOpen,
}: {
  contact: StatusContactRow;
  onOpen?: () => void;
}) {
  const inner = (
    <>
      {/* Plain avatar — no ring, no white backdrop. If contact comes
          online we'll add the green emerald rim here once per-contact
          presence is wired through the feed; the strip has no presence
          data today (owner directive 2026-12-20). */}
      <Avatar name={contact.displayName} src={contact.profileImage} size={40} />
      <span className="text-[11px] text-ink-500 max-w-[64px] truncate">
        {contact.displayName}
      </span>
    </>
  );
  if (!onOpen) {
    return (
      <div
        role="listitem"
        className="flex flex-col items-center gap-1.5 flex-none opacity-70"
        aria-label={`${contact.displayName} — no active status`}
      >
        {inner}
      </div>
    );
  }
  return (
    <button
      type="button"
      role="listitem"
      onClick={onOpen}
      aria-label={`${contact.displayName} — no active status`}
      className="flex flex-col items-center gap-1.5 flex-none opacity-80 hover:opacity-100 transition focus:outline-none"
    >
      {inner}
    </button>
  );
}

/* ---------------------------------------------------------------------- */
/* Self — always first                                                     */
/* ---------------------------------------------------------------------- */

function SelfTile({
  group,
  onOpen,
  onCreate,
}: {
  group: StatusFeedGroup;
  onOpen: () => void;
  onCreate: () => void;
}) {
  const hasOwn = group.statuses.length > 0;
  return (
    <div className="flex flex-col items-center gap-1.5 flex-none">
      <span className="relative">
        <button
          type="button"
          onClick={hasOwn ? onOpen : onCreate}
          aria-label={hasOwn ? 'View your status' : 'Add your status'}
          className={
            'relative rounded-xl p-[2px] transition active:scale-[0.97] ' +
            (hasOwn
              ? 'bg-gradient-to-tr from-brand-500 via-brand-600 to-pink-500'
              : 'bg-ink-200')
          }
        >
          <Avatar name={group.owner.displayName} src={group.owner.profileImage} size={40} />
        </button>
        {/* The visible badge stays 18×18 (owner's design) but the tap
            surface is expanded to ~44×44 via a `before:` pseudo so the
            button meets iOS/Material minimum touch-target size. Without
            this, the + badge overlaps the avatar button underneath and
            near-misses open the viewer instead of the creator.
            `touch-action: manipulation` eliminates the ~300ms tap delay
            some mobile browsers apply while waiting for double-tap-zoom. */}
        <button
          type="button"
          onClick={onCreate}
          aria-label="Add status"
          style={{ touchAction: 'manipulation' }}
          className="absolute -bottom-1 -right-1 w-[18px] h-[18px] grid place-items-center rounded-full bg-brand-500 text-white ring-2 ring-white hover:bg-brand-600 transition before:absolute before:-inset-3 before:content-[''] before:rounded-full"
        >
          <svg
            width="10"
            height="10"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          >
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
        </button>
      </span>
      <span className="text-[11px] text-ink-700 max-w-[64px] truncate font-medium">
        {hasOwn ? 'Your status' : 'Add status'}
      </span>
    </div>
  );
}
