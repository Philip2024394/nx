'use client';

/**
 * NEX Banner Studio — format tab strip.
 *
 * Shows the 3 formats (16:9 master + 2 adaptations). Each tab makes
 * the corresponding format the active editing canvas. A small
 * indicator shows whether the adapted format has any user override vs
 * auto-adapted from master.
 *
 * Stage 1 (2026-12-21, owner-approved): when an adapted format is
 * active, a Fit / Fill / Manual sub-toggle controls how master content
 * is projected into that format. Default is FIT, which fixes the
 * previous bug where overlays appeared to disappear after switching to
 * Status or Instagram.
 */

import React from 'react';
import type { Dispatch } from 'react';
import type { FormatKey, BannerProject, FitMode } from '@/lib/status/banner/project';
import { FORMAT_LABELS } from '@/lib/status/banner/project';
import { fitModeFor } from '@/lib/status/banner/format-adapt';
import type { SceneAction } from '@/lib/status/banner/scene-reducer';

type Props = {
  active: FormatKey;
  project: BannerProject;
  onChange: (f: FormatKey) => void;
  dispatch: Dispatch<SceneAction>;
};

const ORDER: FormatKey[] = [
  'master-16x9',
  'status-9x16',
  'square-1x1',
];

const MODE_LABELS: Record<FitMode, string> = {
  fit:    'Fit',
  fill:   'Fill',
  manual: 'Manual',
};

const MODE_HINTS: Record<FitMode, string> = {
  fit:    'Scale your design to fit — nothing gets cut off',
  fill:   'Fill the whole canvas — edges may be cropped',
  manual: 'Keep positions and let me move things myself',
};

export default function BannerFormats({ active, project, onChange, dispatch }: Props) {
  const isAdapted = active !== 'master-16x9';
  const mode = isAdapted ? fitModeFor(project, active) : null;

  return (
    <div className="flex flex-col gap-1 px-3 py-2 text-xs text-white border-b border-white/10 bg-black/40">
      <div className="flex items-center gap-1 flex-wrap">
        {ORDER.map((f) => {
          const isActive = f === active;
          const overridden =
            f !== 'master-16x9' && project.formats[f as Exclude<FormatKey, 'master-16x9'>] !== null;
          return (
            <button
              key={f}
              type="button"
              onClick={() => onChange(f)}
              className={`px-2.5 py-1 rounded flex items-center gap-1.5 ${isActive ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
            >
              <span>{FORMAT_LABELS[f]}</span>
              {overridden && <span className="text-[9px] px-1 py-0.5 rounded bg-black/30">edited</span>}
            </button>
          );
        })}
      </div>
      {isAdapted && mode && (
        <div className="flex items-center gap-1 pt-1">
          <span className="text-[10px] uppercase tracking-wider text-white/40">Fit</span>
          {(['fit', 'fill', 'manual'] as const).map((m) => {
            const isActive = m === mode;
            return (
              <button
                key={m}
                type="button"
                title={MODE_HINTS[m]}
                onClick={() =>
                  dispatch({
                    type: 'set-format-mode',
                    format: active as Exclude<FormatKey, 'master-16x9'>,
                    mode: m,
                  })
                }
                className={`px-2 py-0.5 rounded text-[11px] ${isActive ? 'bg-brand-500 text-white' : 'bg-white/5 text-white/70 hover:bg-white/15'}`}
              >
                {MODE_LABELS[m]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
