'use client';

/**
 * NEX Banner Studio — templates picker (modal).
 *
 * Shows the 10 category grid from templates.ts. Selecting a template
 * replaces the current project's scene via `load-project`. The surface
 * is honest: each card is clearly a starter, not final NEX art (owner
 * directive, inherited from Phase 1 frames registry rule).
 */

import React, { useState } from 'react';
import type { BannerProject } from '@/lib/status/banner/project';
import {
  CATEGORY_LABELS,
  TEMPLATE_CATEGORIES,
  TEMPLATE_REGISTRY,
  type TemplateCategory,
} from '@/lib/status/banner/templates';

type Props = {
  onClose: () => void;
  onPick: (project: BannerProject) => void;
};

export default function BannerTemplatesModal({ onClose, onPick }: Props) {
  const [cat, setCat] = useState<TemplateCategory>('blank');
  const entries = TEMPLATE_REGISTRY.filter((t) => t.category === cat);

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-4xl max-h-[80vh] overflow-hidden flex flex-col text-white">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="font-semibold">Templates</div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white">✕</button>
        </div>
        <div className="flex gap-2 overflow-x-auto px-4 py-2 border-b border-white/10 text-xs">
          {TEMPLATE_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCat(c)}
              className={`whitespace-nowrap px-3 py-1 rounded-full ${cat === c ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
            >{CATEGORY_LABELS[c]}</button>
          ))}
        </div>
        <div className="flex-1 overflow-y-auto p-4">
          {entries.length === 0 && (
            <div className="text-sm text-white/60 text-center py-10">
              No templates in this category yet — owner-authored starters will appear here.
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
            {entries.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => { onPick(t.build()); onClose(); }}
                className="text-left rounded-xl overflow-hidden border border-white/10 bg-white/5 hover:ring-2 hover:ring-brand-400 transition"
              >
                <div className="aspect-[16/9] bg-neutral-800 grid place-items-center text-white/40 text-xs">
                  Starter preview
                </div>
                <div className="p-3">
                  <div className="font-semibold text-sm">{t.name}</div>
                  <div className="text-xs text-white/60 mt-1">{t.blurb}</div>
                </div>
              </button>
            ))}
          </div>
          <div className="text-[11px] text-white/40 mt-4">
            Starters are typographic only. Replace copy, colours and add imagery to make each design yours. These are not finished NEX designs.
          </div>
        </div>
      </div>
    </div>
  );
}
