'use client';

/**
 * /dev/status-playground — isolated Batch 2 test harness.
 *
 * Mounts the four Batch 2 components (StatusStrip, StatusCreator,
 * StatusViewer, StatusViewersList) inside a PhoneFrame so the full
 * create → feed → view → viewer-list loop can be exercised end-to-end
 * WITHOUT touching PersonalDestination.tsx.
 *
 * Owner rules for Batch 2 (2026-12-20):
 *  - Do not modify Batch 1 implementation.
 *  - Do not integrate into PersonalDestination.tsx until Claude B has
 *    reviewed Batch 1.
 *  - Keep the components real and functional, not visual mockups.
 *
 * This route is a standalone client page. Nothing in the rest of the
 * app routes to it; it is reached only via its own URL. It is NOT a
 * production entry point — it exists for runtime evidence collection
 * and manual QA while Batch 1 verification is in progress.
 */

import { useCallback, useEffect, useState } from 'react';
import PhoneFrame from '@/components/PhoneFrame';
import StatusStrip from '@/components/status/StatusStrip';
import StatusCreator from '@/components/status/StatusCreator';
import StatusViewer from '@/components/status/StatusViewer';
import StatusViewersList from '@/components/status/StatusViewersList';
import DailyThoughtViewer from '@/components/status/DailyThoughtViewer';
import { useLiveStatusFeed } from '@/lib/status/live';
import type { StatusFeedGroup } from '@/lib/status/client';
import {
  getDailyThought,
  type DailyThoughtPayload,
} from '@/lib/daily-thought/client';

export default function StatusPlaygroundPage() {
  // Live feed: fetches once on mount, re-prunes at next-expiry
  // boundary, refetches on window focus / tab visible, and surfaces a
  // derived `prunedFeed` so an expired status disappears in-flight
  // without the user hitting Refresh or signing out.
  const { prunedFeed, contacts, err, refresh } = useLiveStatusFeed();
  const feed = prunedFeed;
  const [openGroup, setOpenGroup] = useState<StatusFeedGroup | null>(null);
  const [creatorOpen, setCreatorOpen] = useState(false);
  const [viewersStatusId, setViewersStatusId] = useState<string | null>(null);

  // NEX Daily Thought™ state. Loaded once on mount; the server guarantees
  // the same thought-for-the-day on every request (deterministic by
  // date + viewer), so no polling or refetch loop is required. Opened
  // flag is refreshed when the viewer closes so the strip card reflects
  // the viewed state without another round trip.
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

  return (
    <main className="min-h-screen bg-ink-50 py-6">
      <PhoneFrame ariaLabel="Status playground">
        <div className="relative h-full min-h-[760px] flex flex-col">
          {/* Mock top bar so the strip sits under something plausible,
              matching the shape the real container will take. */}
          <header className="sticky top-0 z-10 bg-white border-b border-ink-100 flex items-center justify-between px-4 py-3">
            <div>
              {/* Promoted to <h1> (same classes, m-0) so the page has a
                  heading-one for axe without adding a duplicate sr-only
                  heading — the earlier M8 sr-only h1 caused strict-mode
                  conflicts in the e2e smoke test which locates this
                  element by its visible "Status playground" text. */}
              <h1 className="text-sm font-semibold text-ink-900 m-0">Status playground</h1>
              <div className="text-[11px] text-ink-500">Batch 2 — isolated harness</div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setCreatorOpen(true)}
                // aria-label contains the visible text "New status" so
                // axe's label-content-name-mismatch rule is satisfied
                // (visible text must be included in accessible name);
                // the full "open status creator" clause keeps the test
                // harness and screen-reader context the button had
                // before M8 dropped the aria-label.
                aria-label="New status — open status creator"
                className="text-xs px-2.5 py-1 rounded-md bg-brand-500 hover:bg-brand-600 text-white"
              >
                New status
              </button>
              <button
                type="button"
                onClick={refresh}
                className="text-xs px-2.5 py-1 rounded-md bg-ink-100 hover:bg-ink-200 text-ink-800"
              >
                Refresh
              </button>
            </div>
          </header>

          {err && (
            <div className="mx-3 mt-3 rounded-lg bg-red-50 border border-red-200 px-3 py-2 text-sm text-red-700">
              Feed error: {err}
            </div>
          )}

          {!feed ? (
            <div className="p-6 text-sm text-ink-500">Loading feed…</div>
          ) : (
            <>
              <StatusStrip
                groups={feed.groups}
                contacts={contacts}
                onOpenOwner={(g) => {
                  if (g.statuses.length > 0) setOpenGroup(g);
                  else if (g.isSelf) setCreatorOpen(true);
                }}
                onStartCreate={() => setCreatorOpen(true)}
                dailyThought={{
                  opened: dailyThought ? dailyThought.viewer.opened : null,
                  onOpen: handleDailyThoughtOpen,
                }}
              />

              {/* Below-strip summary — useful evidence surface. Shows
                  the raw feed shape so testers can confirm what the
                  server returned against what the strip renders. */}
              <div className="px-4 pb-4 text-[11px] text-ink-500 space-y-1">
                <div className="font-semibold text-ink-700">
                  Feed debug · {feed.groups.length} group
                  {feed.groups.length === 1 ? '' : 's'}
                </div>
                {feed.groups.map((g) => (
                  <div key={g.owner.id} className="flex items-center gap-2">
                    <span className="truncate">{g.owner.displayName}</span>
                    <span className="text-ink-400">·</span>
                    <span>{g.statuses.length} status{g.statuses.length === 1 ? '' : 'es'}</span>
                    {g.isSelf && <span className="text-brand-600">· self</span>}
                    {g.unread && <span className="text-pink-600">· unread</span>}
                  </div>
                ))}
              </div>
            </>
          )}

          {creatorOpen && (
            <StatusCreator
              onClose={() => setCreatorOpen(false)}
              onCreated={() => {
                void refresh();
              }}
            />
          )}
          {openGroup && (
            <StatusViewer
              group={openGroup}
              onClose={() => {
                setOpenGroup(null);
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
          {dailyThoughtOpen && dailyThought && (
            // Owner directive 2026-12-22: no inline profile avatars while
            // the daily card is open — the viewer stands alone.
            <DailyThoughtViewer
              initial={dailyThought}
              preview
              onClose={() => setDailyThoughtOpen(false)}
              onOpenedChanged={handleDailyThoughtOpenedChanged}
            />
          )}
        </div>
      </PhoneFrame>
    </main>
  );
}
