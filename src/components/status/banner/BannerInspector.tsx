'use client';

/**
 * NEX Banner Studio — right-hand inspector.
 *
 * Shows contextual controls for the currently-selected layer. If nothing
 * is selected, shows background + canvas-level controls.
 *
 * All controls dispatch SceneAction via the `dispatch` prop; this
 * component is purely presentational.
 */

import React from 'react';
import type { Dispatch } from 'react';
import type {
  Background,
  EmbeddedImageRef,
  ImageLayer,
  Layer,
  ShapeLayer,
  TextLayer,
} from '@/lib/status/banner/project';
import type { SceneAction } from '@/lib/status/banner/scene-reducer';
import {
  isImageLayer,
  isShapeLayer,
  isTextLayer,
} from '@/lib/status/banner/scene-reducer';

const SWATCHES = [
  '#ffffff', '#000000', '#1f2937', '#374151',
  '#FF7200', '#F59E0B', '#FBBF24', '#FDE68A',
  '#EF4444', '#EC4899', '#A855F7', '#6366F1',
  '#3B82F6', '#06B6D4', '#10B981', '#22D3EE',
  '#FEF3C7', '#FFD84D', '#F0F9FF', '#4A044E',
];

const FONT_STACKS: { name: string; stack: string }[] = [
  { name: 'System sans',    stack: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' },
  { name: 'Serif',          stack: 'Georgia, "Times New Roman", serif' },
  { name: 'Mono',           stack: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
  { name: 'Rounded',        stack: '"SF Pro Rounded", "Nunito", system-ui, sans-serif' },
];

type Props = {
  selected: Layer | null;
  background: Background;
  projectName: string;
  dispatch: Dispatch<SceneAction>;
};

export default function BannerInspector({ selected, background, dispatch }: Props) {
  // Owner direction 2026-12-21 ("why do we need name for banner"):
  // the project name field used to live here as a "Project > Name"
  // section but was pure noise during editing — the name only matters
  // at Save / Open / Publish time. Renaming now happens in those
  // modals. `projectName` is still accepted on the Props type so the
  // call site doesn't have to change in this refactor, but it is
  // intentionally not rendered.
  return (
    <div className="h-full overflow-y-auto text-white text-sm">
      {selected
        ? <LayerInspectorBody selected={selected} dispatch={dispatch} />
        : <BackgroundInspectorBody background={background} dispatch={dispatch} />}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Background                                                          */
/* ------------------------------------------------------------------ */

function BackgroundInspectorBody({ background, dispatch }: { background: Background; dispatch: Dispatch<SceneAction> }) {
  const setBg = (bg: Background) => dispatch({ type: 'set-background', background: bg });

  const onPickFile = async (file: File) => {
    const url = URL.createObjectURL(file);
    const src: EmbeddedImageRef = { kind: 'objectUrl', value: url, originalName: file.name };
    setBg({
      kind: 'image',
      src,
      crop: { x: 0, y: 0, w: 1, h: 1 },
      filter: { preset: 'original', brightness: 1, contrast: 1, saturation: 1 },
    });
  };

  return (
    <>
      <Section title="Background">
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setBg({ kind: 'color', value: background.kind === 'color' ? background.value : '#111827' })}
            className={`px-3 py-1.5 rounded text-xs ${background.kind === 'color' ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80'}`}
          >Colour</button>
          <label
            className={`px-3 py-1.5 rounded text-xs cursor-pointer ${background.kind === 'image' ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80'}`}
          >
            Image
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onPickFile(f);
              }}
            />
          </label>
        </div>
      </Section>

      {background.kind === 'color' && (
        <Section title="Colour">
          <SwatchGrid
            value={background.value}
            onChange={(c) => setBg({ kind: 'color', value: c })}
          />
          <div className="mt-2 flex items-center gap-2">
            <input
              type="color"
              value={background.value}
              onChange={(e) => setBg({ kind: 'color', value: e.target.value })}
              className="w-10 h-8 rounded cursor-pointer bg-transparent border border-white/20"
            />
            <input
              type="text"
              value={background.value}
              onChange={(e) => setBg({ kind: 'color', value: e.target.value })}
              className="flex-1 px-2 py-1 rounded bg-white/10 text-xs font-mono"
            />
          </div>
        </Section>
      )}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Selected-layer dispatcher                                           */
/* ------------------------------------------------------------------ */

function LayerInspectorBody({ selected, dispatch }: { selected: Layer; dispatch: Dispatch<SceneAction> }) {
  const patch = (p: Partial<Layer>) =>
    dispatch({ type: 'update-layer', id: selected.id, patch: p });

  return (
    <>
      <Section title="Layer">
        <Field label="Name">
          <input
            type="text"
            value={selected.name}
            onChange={(e) => patch({ name: e.target.value } as Partial<Layer>)}
            className="w-full px-2 py-1 rounded bg-white/10 text-sm"
          />
        </Field>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Field label="Transparency">
            <input
              type="range" min={0} max={1} step={0.01}
              value={selected.opacity}
              onChange={(e) => patch({ opacity: Number(e.target.value) } as Partial<Layer>)}
              className="w-full"
            />
          </Field>
          <Field label="Rotation">
            <input
              type="number"
              value={Math.round(selected.rotationDeg)}
              onChange={(e) => patch({ rotationDeg: Number(e.target.value) } as Partial<Layer>)}
              className="w-full px-2 py-1 rounded bg-white/10 text-sm"
            />
          </Field>
        </div>
        <div className="flex gap-2 mt-3">
          <button
            type="button"
            onClick={() => dispatch({ type: 'duplicate-layer', id: selected.id })}
            className="flex-1 px-2 py-1.5 rounded text-xs bg-white/10 hover:bg-white/20"
          >Duplicate</button>
          <button
            type="button"
            onClick={() => dispatch({ type: 'delete-layer', id: selected.id })}
            className="flex-1 px-2 py-1.5 rounded text-xs bg-red-500/80 hover:bg-red-500 text-white"
          >Delete</button>
        </div>
      </Section>

      {isTextLayer(selected) && <TextControls layer={selected} patch={patch} />}
      {isShapeLayer(selected) && <ShapeControls layer={selected} patch={patch} />}
      {isImageLayer(selected) && <ImageControls layer={selected} patch={patch} />}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Text / shape / image                                                */
/* ------------------------------------------------------------------ */

function TextControls({ layer, patch }: { layer: TextLayer; patch: (p: Partial<Layer>) => void }) {
  return (
    <>
      <Section title="Text">
        <textarea
          value={layer.text}
          onChange={(e) => patch({ text: e.target.value })}
          rows={3}
          className="w-full px-2 py-1 rounded bg-white/10 text-sm"
        />
      </Section>
      <Section title="Font">
        <select
          value={layer.fontFamily}
          onChange={(e) => patch({ fontFamily: e.target.value })}
          className="w-full px-2 py-1 rounded bg-white/10 text-sm"
        >
          {FONT_STACKS.map((f) => (
            <option key={f.name} value={f.stack}>{f.name}</option>
          ))}
        </select>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Field label="Size">
            <input
              type="number"
              value={layer.fontSizePx}
              onChange={(e) => patch({ fontSizePx: Number(e.target.value) })}
              className="w-full px-2 py-1 rounded bg-white/10 text-sm"
            />
          </Field>
          <Field label="Weight">
            <select
              value={layer.fontWeight}
              onChange={(e) => patch({ fontWeight: Number(e.target.value) as TextLayer['fontWeight'] })}
              className="w-full px-2 py-1 rounded bg-white/10 text-sm"
            >
              {[400, 500, 600, 700, 800].map((w) => (
                <option key={w} value={w}>{w}</option>
              ))}
            </select>
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Field label="Line height">
            <input
              type="number" step={0.05}
              value={layer.lineHeight}
              onChange={(e) => patch({ lineHeight: Number(e.target.value) })}
              className="w-full px-2 py-1 rounded bg-white/10 text-sm"
            />
          </Field>
          <Field label="Letter spacing">
            <input
              type="number" step={0.01}
              value={layer.letterSpacing}
              onChange={(e) => patch({ letterSpacing: Number(e.target.value) })}
              className="w-full px-2 py-1 rounded bg-white/10 text-sm"
            />
          </Field>
        </div>
        <div className="mt-2 flex gap-1">
          {(['left', 'center', 'right'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => patch({ alignment: a })}
              className={`flex-1 py-1 rounded text-xs capitalize ${layer.alignment === a ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80'}`}
            >{a}</button>
          ))}
        </div>
      </Section>
      <Section title="Colour">
        <SwatchGrid value={layer.color} onChange={(c) => patch({ color: c })} />
        <div className="mt-2 flex items-center gap-2">
          <input
            type="color"
            value={layer.color}
            onChange={(e) => patch({ color: e.target.value })}
            className="w-10 h-8 rounded cursor-pointer bg-transparent border border-white/20"
          />
          <input
            type="text"
            value={layer.color}
            onChange={(e) => patch({ color: e.target.value })}
            className="flex-1 px-2 py-1 rounded bg-white/10 text-xs font-mono"
          />
        </div>
      </Section>
      <Section title="Background">
        <div className="flex gap-2 items-center">
          <input
            type="checkbox"
            checked={layer.backgroundColor !== null}
            onChange={(e) => patch({ backgroundColor: e.target.checked ? '#000000' : null })}
          />
          <span className="text-xs text-white/70">Behind text</span>
        </div>
        {layer.backgroundColor !== null && (
          <div className="mt-2">
            <SwatchGrid value={layer.backgroundColor} onChange={(c) => patch({ backgroundColor: c })} />
          </div>
        )}
      </Section>
    </>
  );
}

function ShapeControls({ layer, patch }: { layer: ShapeLayer; patch: (p: Partial<Layer>) => void }) {
  return (
    <>
      <Section title="Fill">
        <div className="flex gap-2 items-center mb-2">
          <input
            type="checkbox"
            checked={layer.fill !== null}
            onChange={(e) => patch({ fill: e.target.checked ? '#FF7200' : null })}
          />
          <span className="text-xs text-white/70">Filled</span>
        </div>
        {layer.fill !== null && (
          <SwatchGrid value={layer.fill} onChange={(c) => patch({ fill: c })} />
        )}
      </Section>
      <Section title="Stroke">
        <div className="flex gap-2 items-center mb-2">
          <input
            type="checkbox"
            checked={layer.stroke !== null}
            onChange={(e) => patch({ stroke: e.target.checked ? '#ffffff' : null, strokeWidth: layer.strokeWidth || 4 })}
          />
          <span className="text-xs text-white/70">Outlined</span>
        </div>
        {layer.stroke !== null && (
          <>
            <SwatchGrid value={layer.stroke} onChange={(c) => patch({ stroke: c })} />
            <Field label="Width">
              <input
                type="number" min={1} max={100}
                value={layer.strokeWidth}
                onChange={(e) => patch({ strokeWidth: Number(e.target.value) })}
                className="w-full px-2 py-1 rounded bg-white/10 text-sm mt-2"
              />
            </Field>
          </>
        )}
      </Section>
      {layer.shape === 'rounded' && (
        <Section title="Roundness">
          <input
            type="range" min={0} max={200}
            value={layer.cornerRadius}
            onChange={(e) => patch({ cornerRadius: Number(e.target.value) })}
            className="w-full"
          />
          <div className="text-xs text-white/60 mt-1">{layer.cornerRadius}</div>
        </Section>
      )}
    </>
  );
}

function ImageControls({ layer, patch }: { layer: ImageLayer; patch: (p: Partial<Layer>) => void }) {
  return (
    <>
      <Section title="Filter">
        <div className="grid grid-cols-2 gap-2">
          <Field label="Brightness">
            <input
              type="range" min={0.3} max={1.7} step={0.01}
              value={layer.filter.brightness}
              onChange={(e) => patch({ filter: { ...layer.filter, brightness: Number(e.target.value) } })}
              className="w-full"
            />
          </Field>
          <Field label="Contrast">
            <input
              type="range" min={0.3} max={1.7} step={0.01}
              value={layer.filter.contrast}
              onChange={(e) => patch({ filter: { ...layer.filter, contrast: Number(e.target.value) } })}
              className="w-full"
            />
          </Field>
          <Field label="Saturation">
            <input
              type="range" min={0} max={2} step={0.01}
              value={layer.filter.saturation}
              onChange={(e) => patch({ filter: { ...layer.filter, saturation: Number(e.target.value) } })}
              className="w-full"
            />
          </Field>
        </div>
      </Section>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Primitives                                                          */
/* ------------------------------------------------------------------ */

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="px-3 py-3 border-b border-white/10">
      <div className="text-[10px] uppercase tracking-wider text-white/40 mb-2 font-semibold">
        {title}
      </div>
      {children}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="block text-[10px] uppercase tracking-wide text-white/50 mb-0.5">
        {label}
      </span>
      {children}
    </label>
  );
}

function SwatchGrid({ value, onChange }: { value: string; onChange: (c: string) => void }) {
  return (
    <div className="grid grid-cols-10 gap-1">
      {SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          aria-label={c}
          className={`h-5 w-5 rounded border ${value.toLowerCase() === c.toLowerCase() ? 'border-brand-400 ring-1 ring-brand-400' : 'border-white/20'}`}
          style={{ backgroundColor: c }}
        />
      ))}
    </div>
  );
}
