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

import { useMemo, useState } from 'react';
import {
  COLLECTION_LABELS,
  FRAME_COLLECTIONS,
  type Frame,
  type FrameCollection,
  framesInCollection,
} from '@/lib/status/frames';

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
  // Which collection tab is visible. Default to the collection
  // containing the currently-applied frame (so returning to the
  // picker doesn't jump the user away from their active theme),
  // otherwise the first collection.
  const initialTab: FrameCollection = useMemo(() => {
    if (activeFrameId) {
      for (const c of FRAME_COLLECTIONS) {
        if (framesInCollection(c).some((f) => f.id === activeFrameId)) return c;
      }
    }
    return FRAME_COLLECTIONS[0];
  }, [activeFrameId]);

  const [activeTab, setActiveTab] = useState<FrameCollection>(initialTab);
  // Candidate = tapped-but-not-yet-committed. Seeded with the
  // currently applied frame so the heartbeat dot is already on it
  // when the panel opens.
  const [candidateId, setCandidateId] = useState<string | null>(activeFrameId);

  const frames = useMemo(() => framesInCollection(activeTab), [activeTab]);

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
      {/* Collection tabs — mobile-first, horizontal scroll if
          content overflows the narrow 390/360 chassis. We cap at
          6 collections so this never gets out of hand. */}
      <div
        className="flex gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden -mx-2 px-2"
        role="tablist"
        aria-label="Frame collections"
      >
        {FRAME_COLLECTIONS.map((c) => {
          const label = COLLECTION_LABELS[c];
          const selected = activeTab === c;
          return (
            <button
              key={c}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => setActiveTab(c)}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-full whitespace-nowrap transition shrink-0 ${
                selected
                  ? 'bg-white/90 text-ink-900'
                  : 'bg-white/5 text-white/70 border border-white/10'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Frame grid */}
      {frames.length === 0 ? (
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
            className="h-9 px-3 rounded-lg text-[11px] font-semibold text-white/70 bg-white/5 border border-white/10 hover:text-white"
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
