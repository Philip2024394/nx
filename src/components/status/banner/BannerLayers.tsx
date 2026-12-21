'use client';

/**
 * NEX Banner Studio — layer list.
 *
 * Shows the layer stack with the top entry = top-of-canvas (reverse of
 * array order, same as every design tool convention).
 */

import React from 'react';
import type { Dispatch } from 'react';
import type { Layer } from '@/lib/status/banner/project';
import type { SceneAction } from '@/lib/status/banner/scene-reducer';

type Props = {
  layers: Layer[];
  selectedId: string | null;
  dispatch: Dispatch<SceneAction>;
};

export default function BannerLayers({ layers, selectedId, dispatch }: Props) {
  const reversed = [...layers].reverse();
  return (
    <div className="h-full overflow-y-auto">
      <div className="px-3 py-2 text-[10px] uppercase tracking-wider text-white/40 font-semibold border-b border-white/10">
        Layers · {layers.length}
      </div>
      {layers.length === 0 && (
        <div className="px-3 py-4 text-xs text-white/50">
          No layers yet. Use the toolbar to add text, shapes or an image.
        </div>
      )}
      <ul className="py-1">
        {reversed.map((layer) => {
          const isSelected = layer.id === selectedId;
          return (
            <li
              key={layer.id}
              onClick={() => dispatch({ type: 'select', id: layer.id })}
              className={`px-3 py-1.5 flex items-center gap-2 cursor-pointer text-xs ${isSelected ? 'bg-brand-500/20 text-white' : 'text-white/80 hover:bg-white/5'}`}
            >
              <span className="text-white/40">{iconFor(layer)}</span>
              <span className="flex-1 truncate">{layer.name}</span>

              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); dispatch({ type: 'bring-forward', id: layer.id }); }}
                title="Bring forward"
                className="opacity-60 hover:opacity-100"
              >▲</button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); dispatch({ type: 'send-backward', id: layer.id }); }}
                title="Send backward"
                className="opacity-60 hover:opacity-100"
              >▼</button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); dispatch({ type: 'toggle-visibility', id: layer.id }); }}
                title="Toggle visibility"
                className="opacity-60 hover:opacity-100"
              >{layer.visible ? '●' : '○'}</button>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); dispatch({ type: 'toggle-locked', id: layer.id }); }}
                title="Toggle lock"
                className="opacity-60 hover:opacity-100"
              >{layer.locked ? '🔒' : '🔓'}</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function iconFor(l: Layer): string {
  if (l.kind === 'text')   return 'T';
  if (l.kind === 'price')  return '$';
  if (l.kind === 'shape')  return '◇';
  if (l.kind === 'image')  return '🖼';
  return '·';
}
