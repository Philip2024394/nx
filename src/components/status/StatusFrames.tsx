/**
 * NEX Status — Frames picker panel.
 *
 * Owner directive 2026-12-20 (FRAME LIBRARY FOUNDATION):
 *   "Keep the feature simple."
 *   "The user chooses a frame, puts their own image behind it,
 *    moves and zooms the image, and publishes the result."
 *   "Means need gallery with themes showing and when select one
 *    the dot will turn green heartbeat and they button for use
 *    theme."
 *
 * UI contract this component implements:
 *
 *   - Collection tabs across the top (6 collections).
 *   - A grid of thumbnails for the active collection, plus a
 *     "No frame" chip so the user can always un-apply.
 *   - Tapping a thumbnail marks it as the *candidate* with a
 *     green heartbeat dot. Nothing is applied yet.
 *   - A "Use this frame" button commits the candidate as the
 *     active frame; the editor begins compositing it into the
 *     preview and the published bake.
 *   - Empty collections ("Modern & Minimal", "Magazine &
 *     Editorial") show an honest empty-state note so the user
 *     understands no artwork exists yet rather than seeing a
 *     mysterious blank grid.
 *
 * Performance notes (§7):
 *   - <img loading="lazy" decoding="async"> on every thumb so
 *     offscreen collections don't force decode on open.
 *   - Thumbnails currently point at the full asset until the
 *     owner produces dedicated thumbs (see artwork spec). The
 *     grid caps CSS size at 128px wide; browsers downscale once
 *     for display cost but the decoded intrinsic is still full-
 *     res. A pass to generate real thumbs is tracked in the spec.
 */
'use client';

import { Fragment, useMemo, useState } from 'react';
import {
  COLLECTION_LABELS,
  FRAME_COLLECTIONS,
  type Frame,
  type FrameCollection,
  framesInCollection,
} from '@/lib/status/frames';

/**
 * Virtual "All" tab (owner directive 2026-12-20, mid-session feedback):
 * "where is all my frames — i don't see all my frames in the frame
 * library". The panel is themed by collection, which the owner asked
 * for, but the first-landing experience was showing only one collection
 * at a time and that read as "frames are missing". The "all" sentinel
 * below sits BEFORE the themed tabs and flattens every active frame
 * into one grid with small section headers so the full library is
 * visible without changing the themed-browsing behaviour anyone already
 * learned.
 *
 * We use a distinct string value (not any FrameCollection) so the type
 * system keeps reminding us the two modes are different — flat (All)
 * vs themed (one FrameCollection). The handful of switch points in this
 * component branch on `activeTab === 'all'`.
 */
const ALL_TAB = 'all' as const;
type TabKey = typeof ALL_TAB | FrameCollection;

type Props = {
  /**
   * Currently APPLIED frame id (what the preview and bake use).
   * null = no frame.
   */
  activeFrameId: string | null;
  /**
   * Called when the user commits a frame via the "Use this frame"
   * button. The caller is responsible for loading the asset and
   * updating the preview/bake.
   */
  onApplyFrame: (frameId: string | null) => void;
  /**
   * Called when the user removes the active frame (equivalent to
   * applying null). Separated from onApplyFrame so the caller can
   * log "clear" distinctly if useful.
   */
  onClearFrame: () => void;
};

export function StatusFramesPanel({ activeFrameId, onApplyFrame, onClearFrame }: Props) {
  // Which tab is visible. If a frame is already applied, jump to its
  // collection so the user lands back in the theme they chose. If
  // nothing is applied, default to 'all' — owner feedback was that
  // one-collection-at-a-time made the library look incomplete.
  const initialTab: TabKey = useMemo(() => {
    if (activeFrameId) {
      for (const c of FRAME_COLLECTIONS) {
        if (framesInCollection(c).some((f) => f.id === activeFrameId)) return c;
      }
    }
    return ALL_TAB;
  }, [activeFrameId]);

  const [activeTab, setActiveTab] = useState<TabKey>(initialTab);
  // Candidate = tapped-but-not-yet-committed. Seeded with the
  // currently applied frame so the heartbeat dot is already on it
  // when the panel opens.
  const [candidateId, setCandidateId] = useState<string | null>(activeFrameId);

  // Frames for the active themed tab. Empty when we're on the virtual
  // 'All' tab — the All branch computes its own per-collection lists.
  const frames = useMemo(
    () => (activeTab === ALL_TAB ? [] : framesInCollection(activeTab)),
    [activeTab],
  );

  // Tab list with the virtual 'All' entry at the front.
  const tabs: TabKey[] = useMemo(() => [ALL_TAB, ...FRAME_COLLECTIONS], []);

  function commit() {
    onApplyFrame(candidateId);
  }

  function clear() {
    setCandidateId(null);
    onClearFrame();
  }

  const candidateChanged = candidateId !== activeFrameId;

  return (
    <div className="space-y-3">
      {/* Collection selector — owner directive 2026-12-20: replace
          the pill badges with a dropdown menu. Native <select> is the
          right affordance on the narrow 390/360 mobile chassis — it
          renders the full list in an OS-native picker without
          competing for horizontal space, and it is accessible by
          default (keyboard + screen reader). The 'All' option sits
          first so the whole library is one tap away. */}
      <label className="block">
        <span className="sr-only">Frame collection</span>
        <select
          value={activeTab}
          onChange={(e) => setActiveTab(e.target.value as TabKey)}
          aria-label="Frame collection"
          className="w-full h-9 px-3 pr-8 rounded-lg text-[12px] font-semibold bg-white/5 text-white/90 border border-white/10 focus:outline-none focus:ring-1 focus:ring-white/40 appearance-none bg-no-repeat bg-[length:12px_12px] bg-[right_10px_center] bg-[url('data:image/svg+xml;utf8,<svg%20xmlns=%22http://www.w3.org/2000/svg%22%20viewBox=%220%200%2012%2012%22%20fill=%22white%22%20fill-opacity=%220.6%22><path%20d=%22M2%204l4%204%204-4z%22/></svg>')]"
        >
          {tabs.map((t) => (
            <option key={t} value={t} className="bg-ink-900 text-white">
              {t === ALL_TAB ? 'All frames' : COLLECTION_LABELS[t]}
            </option>
          ))}
        </select>
      </label>

      {/* Frame grid */}
      {activeTab === ALL_TAB ? (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {/* "No frame" chip — always first so the user can un-apply
                without hunting through sections. */}
            <NoFrameTile
              selected={candidateId === null}
              onSelect={() => setCandidateId(null)}
            />
            {framesInCollection(FRAME_COLLECTIONS[0]).map((f) => (
              <FrameTile
                key={f.id}
                frame={f}
                selected={candidateId === f.id}
                onSelect={() => setCandidateId(f.id)}
              />
            ))}
          </div>
          {FRAME_COLLECTIONS.slice(1).map((c) => {
            const cf = framesInCollection(c);
            if (cf.length === 0) return null;
            return (
              <Fragment key={c}>
                <div className="text-[11px] font-semibold text-white/60 pt-1">
                  {COLLECTION_LABELS[c]}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {cf.map((f) => (
                    <FrameTile
                      key={f.id}
                      frame={f}
                      selected={candidateId === f.id}
                      onSelect={() => setCandidateId(f.id)}
                    />
                  ))}
                </div>
              </Fragment>
            );
          })}
        </div>
      ) : frames.length === 0 ? (
        <div className="rounded-lg bg-white/5 border border-white/10 px-3 py-6 text-center">
          <div className="text-xs font-semibold text-white/80 mb-1">
            {COLLECTION_LABELS[activeTab]}
          </div>
          <div className="text-[11px] text-white/50 leading-snug">
            No artwork uploaded yet. This collection is reserved for
            future frames — drop a transparent PNG into the library
            and it will appear here.
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2">
          {/* "No frame" chip — always available so the user can
              un-apply without hunting through tabs. */}
          <NoFrameTile
            selected={candidateId === null}
            onSelect={() => setCandidateId(null)}
          />
          {frames.map((f) => (
            <FrameTile
              key={f.id}
              frame={f}
              selected={candidateId === f.id}
              onSelect={() => setCandidateId(f.id)}
            />
          ))}
        </div>
      )}

      {/* Commit row */}
      <div className="flex items-center gap-2 pt-1">
        <button
          type="button"
          onClick={commit}
          disabled={!candidateChanged}
          className={`flex-1 h-9 rounded-lg text-xs font-semibold transition ${
            candidateChanged
              ? 'bg-brand-500 text-ink-900 hover:bg-brand-400'
              : 'bg-white/5 text-white/40 cursor-not-allowed'
          }`}
        >
          {candidateId === null && activeFrameId !== null
            ? 'Remove frame'
            : candidateChanged
              ? 'Use this frame'
              : activeFrameId
                ? 'Frame applied'
                : 'Select a frame'}
        </button>
        {activeFrameId && (
          <button
            type="button"
            onClick={clear}
            className="h-9 px-3 rounded-lg text-[11px] font-semibold text-white bg-red-900/90 border border-red-950 hover:bg-red-800"
            aria-label="Remove active frame"
          >
            Clear
          </button>
        )}
      </div>

      <div className="text-[10px] text-white/40 leading-snug">
        Drag your photo behind the frame to reposition. Pinch to zoom. The
        frame stays fixed while your photo moves.
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Tile components                                                     */
/* ------------------------------------------------------------------ */

function FrameTile({
  frame,
  selected,
  onSelect,
}: {
  frame: Frame;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={`Select ${frame.name}`}
      className={`relative aspect-[9/16] rounded-lg overflow-hidden bg-black/60 border transition ${
        selected ? 'border-emerald-400 ring-1 ring-emerald-400' : 'border-white/10 hover:border-white/30'
      }`}
    >
      {/* The thumbnail itself. loading="lazy" + decoding="async" so
          scrolling through collections doesn't block the UI. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={frame.thumbnailUrl}
        alt={frame.name}
        loading="lazy"
        decoding="async"
        draggable={false}
        className="absolute inset-0 w-full h-full object-contain pointer-events-none"
      />
      {/* Green heartbeat selection dot — owner-requested affordance.
          The pulsing animation is CSS-only so it adds no JS. */}
      {selected && (
        <span
          aria-hidden
          className="absolute top-1.5 right-1.5 inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_0_2px_rgba(16,185,129,0.25)] animate-pulse"
        />
      )}
      <div className="absolute bottom-0 inset-x-0 px-1.5 py-1 bg-gradient-to-t from-black/70 to-transparent text-[9px] font-semibold text-white truncate">
        {frame.name}
      </div>
    </button>
  );
}

function NoFrameTile({ selected, onSelect }: { selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label="No frame"
      className={`relative aspect-[9/16] rounded-lg overflow-hidden border grid place-items-center transition ${
        selected
          ? 'border-emerald-400 ring-1 ring-emerald-400 bg-white/5'
          : 'border-dashed border-white/20 hover:border-white/40 bg-white/[0.02]'
      }`}
    >
      <div className="text-[10px] font-semibold text-white/60 text-center leading-tight px-1">
        No
        <br />
        frame
      </div>
      {selected && (
        <span
          aria-hidden
          className="absolute top-1.5 right-1.5 inline-block w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_0_2px_rgba(16,185,129,0.25)] animate-pulse"
        />
      )}
    </button>
  );
}
