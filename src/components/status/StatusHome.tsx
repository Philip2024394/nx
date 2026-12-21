'use client';

/**
 * StatusHome — single-mount integration adapter for the main NEX app.
 *
 * Owner directive (2026-12-20, "continue the build" message): prepare
 * the Status workstream so main-app integration into PersonalDestination
 * becomes a one-line mount the moment Batch 1 passes Claude B's review.
 *
 *   // Inside PersonalDestination.tsx, immediately below the existing
 *   // app header (NOT changed here — awaiting Claude B verdict):
 *   <StatusHome />
 *
 * What this adapter does NOT do:
 *   • It does NOT introduce a PhoneFrame or any chassis of its own.
 *     The parent container (PersonalDestination's phone chassis on
 *     desktop, full viewport on mobile) continues to be the single
 *     source of layout. This component produces plain inline DOM: a
 *     horizontal strip followed by any overlay sheets that may open
 *     in response to user interaction.
 *   • It does NOT include a mock header or debug panel. Those belong
 *     to `src/app/dev/status-playground/page.tsx` and are not shipping
 *     to real users.
 *   • It does NOT alter any Batch 1 file. Delete, viewers-list and
 *     create paths continue to go through the existing owner-guarded
 *     HTTP routes.
 *
 * Chassis-containment properties the adapter preserves (inherited from
 * child components, not enforced here):
 *   • StatusCreator, StatusViewer and StatusViewersList read
 *     `usePreviewMode()` and flip between `absolute inset-0` (preview
 *     chassis) and `fixed inset-0` (live viewport). Inside
 *     PersonalDestination's PhoneFrame on desktop the chassis-contained
 *     branch fires; on the live mobile route the fixed branch fires.
 *   • Both branches are `z-50` / `z-[60]` so they stack above the
 *     strip without leaking outside the enclosing `relative
 *     overflow-hidden` phone body.
 *
 * Why not a stricter prop surface (e.g. `onOpenContact`)?
 *   The strip accepts an optional `onOpenContact` callback for the
 *   "contact has no active statuses" tap. When mounted in the main
 *   container PersonalDestination owns the navigation stack, so we
 *   expose that callback as a prop here and let the main container
 *   route to the contact's chat / profile if desired. For dev use the
 *   prop is omitted and the no-active tiles render non-interactive
 *   (same behaviour as the playground today).
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import Avatar from '@/components/Avatar';
import StatusStrip from './StatusStrip';
import StatusCreator from './StatusCreator';
import StatusViewer from './StatusViewer';
import StatusViewersList from './StatusViewersList';
import DailyThoughtViewer from './DailyThoughtViewer';
import { useLiveStatusFeed } from '@/lib/status/live';
import {
  listStatusViewers,
  type StatusContactRow,
  type StatusFeedGroup,
  type StatusViewerRow,
} from '@/lib/status/client';
import {
  getDailyThought,
  type DailyThoughtPayload,
} from '@/lib/daily-thought/client';
import { usePreviewMode } from '@/lib/preview-mode';
import {
  DEMO_CONTACT_ROWS,
  DEMO_FEED_GROUPS,
} from './demo-strip-data';

/**
 * Non-production builds get a visible demo strip so the owner can see
 * the finished Status experience inside the main app immediately —
 * clearly labelled "Demo · …" tiles, no DB writes, no fetches, no
 * production account pollution. See `demo-strip-data.ts`.
 *
 * Gate is compile-time (`process.env.NODE_ENV`) so the demo rows
 * disappear from production bundles automatically.
 */
const DEMO_STRIP_ENABLED = process.env.NODE_ENV !== 'production';

export type StatusHomeProps = {
  /**
   * Tapping a contact tile that has no active statuses. The main
   * container (PersonalDestination) will decide what to route to —
   * usually the contact's chat thread. Omit to render those tiles
   * non-interactive (strip behaviour today).
   */
  onOpenContact?: (contact: StatusContactRow) => void;
  /**
   * In-place-swap mode: when provided, tapping a contact's active tile
   * routes the chosen group UP to the parent (PersonalDestination's
   * local StatusViewer) rather than mounting a sibling `<StatusViewer>`
   * overlay here. This keeps the exact same UI chrome (header, strip,
   * container, footer) across the owner's mock status and every
   * contact's real status — owner directive 2026-12-20: "all status
   * pages for all profiles contacts is same UI layout as first contact
   * profile". When this prop is set, the sibling StatusViewer mount is
   * suppressed; when omitted, the legacy sibling-overlay behaviour
   * is preserved for the dev playground.
   */
  onPlayGroup?: (group: StatusFeedGroup) => void;
  /**
   * Fires whenever StatusHome opens or closes a nested overlay
   * (StatusCreator / StatusViewer / StatusViewersList). The parent
   * uses this to pause competing timers — e.g. the legacy mock
   * StatusViewer's auto-advance would otherwise close the whole
   * Status surface while the user is in the file picker inside the
   * Creator, which the user perceives as "diverted back to home".
   * The flag is `true` while ANY of these sheets are open.
   */
  onInnerOverlayChange?: (open: boolean) => void;
};

/**
 * Status action footer — pinned to the bottom of the Status overlay.
 * LEFT: round + button to add a new status.
 * RIGHT: avatars of recent viewers of the owner's latest status + total
 * view count across all of the owner's active statuses.
 *
 * Positioned `absolute left-0 right-0 bottom-0` so it anchors to the
 * nearest positioned ancestor — in production that's the Status overlay
 * in PersonalDestination (`fixed/absolute inset-0 flex flex-col`). The
 * footer uses `bottom: env(safe-area-inset-bottom)` so it never hides
 * under the iPhone home indicator in standalone PWA mode.
 *
 * Owner directive 2026-12-20 ("add status button move to footer …
 * footer right side is profiles and count of the people that seen my
 * status").
 */
function StatusActionFooter({
  selfGroup,
  onAddClick,
}: {
  selfGroup: StatusFeedGroup | null;
  onAddClick: () => void;
}) {
  const [viewers, setViewers] = useState<StatusViewerRow[]>([]);
  // Latest self-status drives the avatar stack (most recent audience).
  // Total count aggregates viewer counts across ALL active self statuses.
  const latestSelfStatus =
    selfGroup?.statuses.slice().sort((a, b) =>
      (b.createdAt ?? '').localeCompare(a.createdAt ?? ''),
    )[0] ?? null;
  const latestSelfStatusId = latestSelfStatus?.id ?? null;
  const aggregateViews =
    selfGroup?.statuses.reduce((s, st) => s + (st.viewerCount ?? 0), 0) ?? 0;

  useEffect(() => {
    if (!latestSelfStatusId) {
      setViewers([]);
      return;
    }
    let cancelled = false;
    void listStatusViewers(latestSelfStatusId).then((res) => {
      if (cancelled) return;
      if (res.ok) setViewers(res.data.viewers);
    });
    return () => {
      cancelled = true;
    };
  }, [latestSelfStatusId]);

  return (
    <div
      className="absolute left-0 right-0 bottom-0 z-[55] px-4 py-3 flex items-center justify-between gap-3"
      style={{ bottom: 'env(safe-area-inset-bottom)' }}
    >
      <button
        type="button"
        onClick={onAddClick}
        aria-label="Add status"
        className="w-12 h-12 rounded-full bg-brand-500 hover:bg-brand-600 active:scale-95 transition grid place-items-center text-white shadow-lg flex-none"
      >
        <svg
          width="22"
          height="22"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          aria-hidden="true"
        >
          <line x1="12" y1="5" x2="12" y2="19" />
          <line x1="5" y1="12" x2="19" y2="12" />
        </svg>
      </button>

      <div
        className="flex items-center gap-2 min-w-0"
        aria-label={
          aggregateViews > 0
            ? `${aggregateViews} ${aggregateViews === 1 ? 'person has' : 'people have'} seen your status`
            : 'No viewers yet'
        }
      >
        {aggregateViews > 0 ? (
          <>
            {viewers.length > 0 && (
              <div className="flex -space-x-2">
                {viewers.slice(0, 3).map((v) => (
                  <span
                    key={v.userId}
                    className="rounded-xl ring-2 ring-white overflow-hidden"
                  >
                    <Avatar name={v.displayName} src={v.profileImage} size={24} />
                  </span>
                ))}
              </div>
            )}
            <span className="text-white text-xs font-medium whitespace-nowrap">
              {aggregateViews} {aggregateViews === 1 ? 'view' : 'views'}
            </span>
          </>
        ) : (
          <span className="text-white/60 text-xs whitespace-nowrap">
            No views yet
          </span>
        )}
      </div>
    </div>
  );
}

export default function StatusHome({ onOpenContact, onPlayGroup, onInnerOverlayChange }: StatusHomeProps = {}) {
  const { prunedFeed, contacts, err, loading, refresh } = useLiveStatusFeed();
  const { preview } = usePreviewMode();
  const [openGroup, setOpenGroup] = useState<StatusFeedGroup | null>(null);
  const [creatorOpen, setCreatorOpen] = useState<boolean>(false);
  const [viewersStatusId, setViewersStatusId] = useState<string | null>(null);

  // NEX Daily Thought™ (owner directive 2026-12-20). Load once on mount —
  // the server guarantees the same thought-for-the-day for the viewer,
  // so no polling is needed. `null` while in-flight so the strip card
  // shows its loading state; the payload's `viewer.opened` flag drives
  // the pulsing-unread vs calm-viewed visual tier after that. Mirrors
  // the playground wiring (`src/app/dev/status-playground/page.tsx`) so
  // the feature behaves identically on `/alex` (and every other NEX
  // profile hosting PersonalDestination) as it does in the dev harness.
  const [dailyThought, setDailyThought] = useState<DailyThoughtPayload | null>(null);
  const [dailyThoughtOpen, setDailyThoughtOpen] = useState(false);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const res = await getDailyThought();
      if (cancelled) return;
      if (res.ok) setDailyThought(res.data);
    })();
    return () => {
      cancelled = true;
    };
  }, []);
  const handleDailyThoughtOpen = useCallback(() => {
    if (!dailyThought) return;
    setDailyThoughtOpen(true);
  }, [dailyThought]);
  const handleDailyThoughtOpenedChanged = useCallback((opened: boolean) => {
    setDailyThought((prev) => (prev ? { ...prev, viewer: { ...prev.viewer, opened } } : prev));
  }, []);
  // StatusStrip expects `{ opened, onOpen } | undefined`. We always
  // provide the object so the orange Daily tile is visible (loading,
  // unread, or viewed state) rather than hidden while the first fetch
  // is in flight. `opened === null` → card renders loading placeholder.
  const dailyThoughtProp = useMemo(
    () => ({
      opened: dailyThought ? dailyThought.viewer.opened : null,
      onOpen: handleDailyThoughtOpen,
    }),
    [dailyThought, handleDailyThoughtOpen],
  );

  // Signal the parent whenever any nested overlay opens/closes so it
  // can pause competing timers (owner-reported bug 2026-12-20: the
  // legacy StatusViewer auto-advance closed the Status surface while
  // the user was still in the Creator's file picker). Fires on every
  // transition — including initial `false`. Daily-thought viewer is
  // included so its 6-second auto-advance can't close the outer
  // Status overlay out from under an engaged viewer.
  const innerOpen = creatorOpen || openGroup !== null || viewersStatusId !== null || dailyThoughtOpen;
  useEffect(() => {
    onInnerOverlayChange?.(innerOpen);
  }, [innerOpen, onInnerOverlayChange]);

  // Merge demo rows AFTER real rows so real contacts always lead the
  // strip. Memoised so the injected arrays' identity stays stable
  // across renders (StatusStrip is uncontrolled on this axis but we
  // still avoid re-keying the list on every re-render).
  const stripGroups = useMemo<StatusFeedGroup[]>(() => {
    const base = prunedFeed?.groups ?? [];
    return DEMO_STRIP_ENABLED ? [...base, ...DEMO_FEED_GROUPS] : base;
  }, [prunedFeed?.groups]);
  const stripContacts = useMemo<StatusContactRow[]>(() => {
    return DEMO_STRIP_ENABLED ? [...contacts, ...DEMO_CONTACT_ROWS] : contacts;
  }, [contacts]);

  // ─────────────────────────────── Loading ───────────────────────────────
  // During the first fetch: show the demo strip immediately (no layout
  // jump when real data arrives, and the owner sees the shape of the
  // feature straight away). A synthetic self-placeholder is injected
  // at the head of the groups array so the self tile + plus button
  // render alongside the demo contacts in the SSR output; the real
  // self group from `useLiveStatusFeed` replaces this on hydration.
  // If demo is compile-time disabled (prod bundle), fall back to the
  // original skeleton.
  if (loading && !prunedFeed) {
    if (DEMO_STRIP_ENABLED) {
      const selfPlaceholder: StatusFeedGroup = {
        owner: {
          id: 'demo-self-placeholder',
          nexId: 'YOU',
          displayName: 'You',
          profileImage: null,
        },
        statuses: [],
        unread: false,
        isSelf: true,
        canContributeByStatusId: {},
        contributorByStatusId: {},
      };
      return (
        <>
          <StatusStrip
            groups={[selfPlaceholder, ...DEMO_FEED_GROUPS]}
            contacts={DEMO_CONTACT_ROWS}
            onOpenOwner={(g) => {
              if (g.statuses.length > 0) {
                if (onPlayGroup) onPlayGroup(g);
                else setOpenGroup(g);
              } else if (g.isSelf) {
                setCreatorOpen(true);
              }
            }}
            onStartCreate={() => setCreatorOpen(true)}
            onOpenContact={undefined}
            dailyThought={dailyThoughtProp}
          />
          {!dailyThoughtOpen && !creatorOpen && (
            <StatusActionFooter selfGroup={null} onAddClick={() => setCreatorOpen(true)} />
          )}
          {dailyThoughtOpen && dailyThought && (
            // Owner-reported 2026-12-21: with the card open, the other
            // profiles were hidden. The error branch and the live-feed
            // branch already pass `profileStripGroups`; the loading
            // branch was missing it, so a viewer opened during the
            // initial-fetch window rendered the thought card without
            // the inline strip. Mirror the error branch's wiring so
            // the same demo rows stay visible — including the
            // `onOpenGroup` tap path that closes the daily thought
            // and opens the tapped group.
            <DailyThoughtViewer
              initial={dailyThought}
              preview={preview}
              profileStripGroups={[selfPlaceholder, ...DEMO_FEED_GROUPS]}
              onOpenGroup={(g) => {
                setDailyThoughtOpen(false);
                if (g.statuses.length > 0) {
                  if (onPlayGroup) onPlayGroup(g);
                  else setOpenGroup(g);
                } else if (g.isSelf) {
                  setCreatorOpen(true);
                }
              }}
              onClose={() => setDailyThoughtOpen(false)}
              onOpenedChanged={handleDailyThoughtOpenedChanged}
            />
          )}
        </>
      );
    }
    return (
      <div
        aria-busy="true"
        aria-label="Loading status strip"
        className="flex gap-3 px-3 py-2 overflow-hidden"
      >
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="flex-shrink-0 flex flex-col items-center gap-1 animate-pulse"
          >
            <div className="w-14 h-14 rounded-full bg-ink-100" />
            <div className="w-10 h-2 rounded bg-ink-100" />
          </div>
        ))}
      </div>
    );
  }

  // ─────────────────────────────── Error ─────────────────────────────────
  // Soft failure: silently render the demo strip (no visible error
  // banner per owner directive 2026-12-20). A synthetic self
  // placeholder is injected so the "Add status" button is still present
  // for the logged-in viewer even while the live feed is unreachable.
  // The underlying hook retries on window focus / visibility; once the
  // real feed returns, the real self group replaces this placeholder.
  if (err || !prunedFeed) {
    if (!DEMO_STRIP_ENABLED) return null;
    const selfPlaceholder: StatusFeedGroup = {
      owner: {
        id: 'demo-self-placeholder',
        nexId: 'YOU',
        displayName: 'You',
        profileImage: null,
      },
      statuses: [],
      unread: false,
      isSelf: true,
      canContributeByStatusId: {},
      contributorByStatusId: {},
    };
    return (
      <>
        <StatusStrip
          groups={[selfPlaceholder, ...DEMO_FEED_GROUPS]}
          contacts={DEMO_CONTACT_ROWS}
          onOpenOwner={(g) => {
            if (g.statuses.length > 0) {
              if (onPlayGroup) onPlayGroup(g);
              else setOpenGroup(g);
            } else if (g.isSelf) {
              setCreatorOpen(true);
            }
          }}
          onStartCreate={() => setCreatorOpen(true)}
          onOpenContact={onOpenContact}
          dailyThought={dailyThoughtProp}
        />
        {!creatorOpen && (
          <StatusActionFooter selfGroup={null} onAddClick={() => setCreatorOpen(true)} />
        )}
        {dailyThoughtOpen && dailyThought && (
          <DailyThoughtViewer
            initial={dailyThought}
            preview={preview}
            profileStripGroups={[selfPlaceholder, ...DEMO_FEED_GROUPS]}
            onOpenGroup={(g) => {
              setDailyThoughtOpen(false);
              if (g.statuses.length > 0) {
                if (onPlayGroup) onPlayGroup(g);
                else setOpenGroup(g);
              } else if (g.isSelf) {
                setCreatorOpen(true);
              }
            }}
            onClose={() => setDailyThoughtOpen(false)}
            onOpenedChanged={handleDailyThoughtOpenedChanged}
          />
        )}
      </>
    );
  }

  return (
    <>
      <StatusStrip
        groups={stripGroups}
        contacts={stripContacts}
        onOpenOwner={(g) => {
          // Self tile with existing statuses → open the viewer so the
          // owner can review their own posts in-context. Self tile with
          // no statuses → open the creator directly (the plus button is
          // the primary affordance but tapping the tile is a shortcut).
          // When `onPlayGroup` is provided by the parent, route the
          // group UP for in-place-swap playback — owner directive
          // 2026-12-20 ("all status pages … same UI layout").
          if (g.statuses.length > 0) {
            if (onPlayGroup) onPlayGroup(g);
            else setOpenGroup(g);
          } else if (g.isSelf) {
            setCreatorOpen(true);
          }
        }}
        onStartCreate={() => setCreatorOpen(true)}
        onOpenContact={(c) => {
          // Demo-contact taps are harmless — they resolve nothing and
          // the parent's `onOpenContact` hasn't been given a demo
          // identity to route to. Short-circuit so the parent doesn't
          // attempt a navigation on a synthetic id.
          if (c.userId.startsWith('demo-')) return;
          onOpenContact?.(c);
        }}
        dailyThought={dailyThoughtProp}
      />
      {!dailyThoughtOpen && !creatorOpen && (
        <StatusActionFooter
          selfGroup={prunedFeed.groups.find((g) => g.isSelf) ?? null}
          onAddClick={() => setCreatorOpen(true)}
        />
      )}

      {creatorOpen && (
        <StatusCreator
          onClose={() => setCreatorOpen(false)}
          onCreated={() => {
            // Refetch so the newly-published row joins the strip. The
            // creator closes itself before calling onCreated.
            void refresh();
          }}
        />
      )}

      {openGroup && !onPlayGroup && (
        <StatusViewer
          group={openGroup}
          onClose={() => {
            setOpenGroup(null);
            // Viewer close = the owner may have recorded views. Pull a
            // fresh feed so unread → read transitions reflect immediately.
            void refresh();
          }}
          onOpenViewers={(statusId) => setViewersStatusId(statusId)}
        />
      )}

      {viewersStatusId && (
        <StatusViewersList
          statusId={viewersStatusId}
          onClose={() => setViewersStatusId(null)}
        />
      )}

      {/* NEX Daily Thought™ viewer overlay. `preview` is sourced from
          `usePreviewMode()` so the overlay stays chassis-contained
          (`absolute inset-0`) when PersonalDestination is rendered inside
          a PhoneFrame on desktop, and switches to `fixed inset-0` on the
          live mobile route — identical pattern to StatusViewer /
          StatusCreator / StatusViewersList, so no OS alert() or other
          chassis-escaping surface is introduced. */}
      {dailyThoughtOpen && dailyThought && (
        <DailyThoughtViewer
          initial={dailyThought}
          preview={preview}
          profileStripGroups={stripGroups}
          onOpenGroup={(g) => {
            // Close the daily thought first so the status viewer isn't
            // obscured, then route through the existing open path.
            setDailyThoughtOpen(false);
            if (g.statuses.length > 0) {
              if (onPlayGroup) onPlayGroup(g);
              else setOpenGroup(g);
            } else if (g.isSelf) {
              setCreatorOpen(true);
            }
          }}
          onClose={() => setDailyThoughtOpen(false)}
          onOpenedChanged={handleDailyThoughtOpenedChanged}
        />
      )}
    </>
  );
}
