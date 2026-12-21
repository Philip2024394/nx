'use client';

/**
 * NEX Banner Studio — top toolbar (file-level actions only).
 *
 * Phase 3 (2026-12-21, owner H refinement): add-content actions (text,
 * photos, upload, stickers, templates) live in the left sidebar on
 * desktop / bottom tray on mobile — NOT in this toolbar. This toolbar
 * carries project-level actions only: Back · Save/Projects · Undo ·
 * Redo · Publish. `flex-wrap` prevents horizontal page overflow on
 * narrow screens (owner directive — no page-level side scroll).
 */

import React from 'react';
import type { Dispatch } from 'react';
import type { SceneAction } from '@/lib/status/banner/scene-reducer';

type Props = {
  canUndo: boolean;
  canRedo: boolean;
  dispatch: Dispatch<SceneAction>;
  onOpenProjects: () => void;
  onOpenPublish: () => void;
  onBack: () => void;
};

export default function BannerToolbar({
  canUndo,
  canRedo,
  dispatch,
  onOpenProjects,
  onOpenPublish,
  onBack,
}: Props) {
  return (
    <div className="flex items-center flex-wrap gap-1 px-3 py-2 border-b border-white/10 bg-black/60 backdrop-blur text-white text-xs">
      <button
        type="button"
        onClick={onBack}
        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20"
      >
        ← Back
      </button>

      <span className="mx-2 w-px h-5 bg-white/10" />

      <button
        type="button"
        onClick={onOpenProjects}
        title="Save, open or duplicate a draft"
        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20"
      >
        Save / Open
      </button>

      <span className="mx-2 w-px h-5 bg-white/10" />

      <button
        type="button"
        disabled={!canUndo}
        onClick={() => dispatch({ type: 'undo' })}
        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Undo
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={() => dispatch({ type: 'redo' })}
        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-40 disabled:cursor-not-allowed"
      >
        Redo
      </button>

      <div className="flex-1" />

      <button
        type="button"
        onClick={onOpenPublish}
        className="px-3 py-1.5 rounded bg-brand-500 hover:bg-brand-400 text-white font-semibold"
      >
        Publish / Download
      </button>
    </div>
  );
}
