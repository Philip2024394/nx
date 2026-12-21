'use client';

/**
 * NEX Banner Studio — landscape suggestion pill (Stage 1 addendum,
 * owner direction 2026-12-21).
 *
 * Owner conditions:
 *   • Friendly, not instructional or annoying.
 *   • Never shown for Status 9:16 — Status is a portrait format.
 *   • Only shown when the device is in portrait AND the active format
 *     is Facebook (master-16x9) or Instagram (square-1x1).
 *   • Dismissal is session-scoped — rotating the device later in the
 *     same session should not resurrect the hint.
 *   • Never forces rotation; the pill has no "rotate" action, only a
 *     friendly nudge and a close button.
 */

import React from 'react';
import type { FormatKey } from '@/lib/status/banner/project';

type Props = {
  activeFormat: FormatKey;
  orientation: 'portrait' | 'landscape';
  dismissed: boolean;
  onDismiss: () => void;
};

export default function BannerOrientationHint({
  activeFormat,
  orientation,
  dismissed,
  onDismiss,
}: Props) {
  const applicableFormat =
    activeFormat === 'master-16x9' || activeFormat === 'square-1x1';
  if (!applicableFormat) return null;
  if (orientation !== 'portrait') return null;
  if (dismissed) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="mx-3 mt-2 flex items-center gap-2 rounded-lg border-l-2 border-brand-500 bg-white/5 px-3 py-2 text-[12px] text-white/85"
    >
      <span aria-hidden className="text-sm leading-none">↺</span>
      <span className="flex-1 leading-snug">
        Tip — turn your phone sideways for a bigger editing space.
      </span>
      <button
        type="button"
        onClick={onDismiss}
        aria-label="Dismiss landscape tip"
        className="text-white/50 hover:text-white text-sm leading-none px-1"
      >
        ✕
      </button>
    </div>
  );
}
