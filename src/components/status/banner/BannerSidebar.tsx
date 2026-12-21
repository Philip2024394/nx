'use client';

/**
 * NEX Banner Studio — left sidebar (desktop) / bottom tray (mobile).
 *
 * Phase 3 H refinement (owner-sealed 2026-12-21):
 *
 *   Desktop: left rail with six simple categories — Templates, Photos,
 *   Upload, Text, Stickers, Layers. Each category reveals a plain panel
 *   with recognisable, non-technical actions. Advanced controls stay
 *   out of this surface; they live in the right inspector.
 *
 *   Mobile: no three-column layout. Bottom tray holds the six icons;
 *   tapping one opens a bottom sheet with the same panel content. The
 *   sheet closes to restore the full-width canvas.
 *
 * Product principle (owner-sealed 2026-12-21): a business owner must be
 * able to make a good banner without knowing "layer", "aspect ratio",
 * or any graphic-design jargon. Labels are plain English. Every "Add"
 * action lands sensible defaults so the canvas is never empty for long.
 */

import React, { useRef, useState } from 'react';
import type { Dispatch } from 'react';
import {
  type BannerProject,
  type EmbeddedImageRef,
  type ShapeLayer,
} from '@/lib/status/banner/project';
import type { SceneAction } from '@/lib/status/banner/scene-reducer';
import { FRAME_REGISTRY, type Frame } from '@/lib/status/frames';
import {
  TEMPLATE_REGISTRY,
  TEMPLATE_CATEGORIES,
  CATEGORY_LABELS,
  type TemplateCategory,
} from '@/lib/status/banner/templates';
import BannerLayers from './BannerLayers';

export type Category = 'templates' | 'photos' | 'upload' | 'text' | 'stickers' | 'layers';

type Props = {
  project: BannerProject;
  selectedId: string | null;
  dispatch: Dispatch<SceneAction>;
  onLoadProject: (p: BannerProject) => void;
  /** Which variant to render. BannerStudio mounts both — once for
   *  desktop placement (left column) and once for mobile (bottom tray
   *  + bottom sheet). Keeping them as separate instances keeps each
   *  variant's category state independent, which is intentional:
   *  desktop keeps the current panel open, mobile closes after each
   *  action.
   */
  variant: 'desktop' | 'mobile';
};

export const CATEGORY_ORDER: readonly Category[] = [
  'templates',
  'photos',
  'upload',
  'text',
  'stickers',
  'layers',
];

export const CATEGORY_META: Record<Category, { label: string; icon: string; hint: string }> = {
  templates: { label: 'Templates', icon: '▦',  hint: 'Start from a ready-made design' },
  photos:    { label: 'Photos',    icon: '🖼', hint: 'Use a photo from the NEX library' },
  upload:    { label: 'Upload',    icon: '⤴',  hint: 'Add your own photo' },
  text:      { label: 'Text',      icon: 'Aa', hint: 'Add a heading, line of text, or a price' },
  stickers:  { label: 'Stickers',  icon: '★',  hint: 'Add badges and shapes' },
  layers:    { label: 'Layers',    icon: '≡',  hint: 'See everything on your design' },
};

export default function BannerSidebar(props: Props) {
  return props.variant === 'desktop'
    ? <DesktopSidebar {...props} />
    : <MobileTray {...props} />;
}

/* ================================================================== */
/* Desktop                                                             */
/* ================================================================== */

function DesktopSidebar({
  project,
  selectedId,
  dispatch,
  onLoadProject,
}: Props) {
  const [category, setCategory] = useState<Category>('templates');
  return (
    <aside className="h-full flex border-r border-white/10 bg-black/40">
      {/* Icon rail */}
      <nav className="w-14 shrink-0 border-r border-white/10 bg-black/60 flex flex-col">
        {CATEGORY_ORDER.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory(c)}
            title={CATEGORY_META[c].hint}
            className={
              'flex flex-col items-center justify-center gap-0.5 py-3 text-[10px] ' +
              (category === c
                ? 'bg-brand-500/20 text-white border-l-2 border-brand-400'
                : 'text-white/70 hover:bg-white/5')
            }
          >
            <span aria-hidden className="text-base leading-none">
              {CATEGORY_META[c].icon}
            </span>
            <span className="leading-tight">{CATEGORY_META[c].label}</span>
          </button>
        ))}
      </nav>

      {/* Category panel */}
      <div className="w-60 shrink-0 overflow-y-auto">
        <CategoryPanel
          category={category}
          project={project}
          selectedId={selectedId}
          dispatch={dispatch}
          onLoadProject={onLoadProject}
        />
      </div>
    </aside>
  );
}

/* ================================================================== */
/* Mobile — bottom tray + bottom sheet                                 */
/* ================================================================== */

function MobileTray({
  project,
  selectedId,
  dispatch,
  onLoadProject,
}: Props) {
  const [category, setCategory] = useState<Category | null>(null);

  return (
    <>
      <nav
        className="flex items-stretch border-t border-white/10 bg-black/80 backdrop-blur text-white"
        aria-label="Add to your design"
      >
        {CATEGORY_ORDER.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCategory((prev) => (prev === c ? null : c))}
            className={
              'flex-1 flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] h-14 ' +
              (category === c
                ? 'bg-brand-500/20 text-white'
                : 'text-white/80 hover:bg-white/5')
            }
          >
            <span aria-hidden className="text-base leading-none">
              {CATEGORY_META[c].icon}
            </span>
            <span className="leading-tight">{CATEGORY_META[c].label}</span>
          </button>
        ))}
      </nav>

      {category && (
        <div
          className="fixed inset-x-0 bottom-14 z-40 max-h-[65vh] bg-neutral-900 border-t border-white/10 rounded-t-2xl shadow-2xl flex flex-col"
          role="dialog"
          aria-label={CATEGORY_META[category].label}
        >
          <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
            <div className="text-sm font-semibold text-white">
              {CATEGORY_META[category].label}
            </div>
            <button
              type="button"
              onClick={() => setCategory(null)}
              className="text-white/70 hover:text-white text-lg leading-none"
              aria-label="Close"
            >
              ✕
            </button>
          </div>
          <div className="flex-1 overflow-y-auto">
            <CategoryPanel
              category={category}
              project={project}
              selectedId={selectedId}
              dispatch={dispatch}
              onLoadProject={(p) => {
                onLoadProject(p);
                setCategory(null);
              }}
              onActionDone={() => setCategory(null)}
            />
          </div>
        </div>
      )}
    </>
  );
}

/* ================================================================== */
/* Category panel                                                      */
/* ================================================================== */

export type PanelProps = {
  category: Category;
  project: BannerProject;
  selectedId: string | null;
  dispatch: Dispatch<SceneAction>;
  onLoadProject: (p: BannerProject) => void;
  /** Called after any dispatch that adds content, so mobile sheet can close. */
  onActionDone?: () => void;
};

export function CategoryPanel(props: PanelProps) {
  switch (props.category) {
    case 'templates': return <TemplatesPanel {...props} />;
    case 'photos':    return <PhotosPanel    {...props} />;
    case 'upload':    return <UploadPanel    {...props} />;
    case 'text':      return <TextPanel      {...props} />;
    case 'stickers':  return <StickersPanel  {...props} />;
    case 'layers':    return <LayersPanel    {...props} />;
  }
}

/* ------------------------------------------------------------------ */
/* Templates                                                           */
/* ------------------------------------------------------------------ */

function TemplatesPanel({ onLoadProject }: PanelProps) {
  const [cat, setCat] = useState<TemplateCategory>('general');

  const inCat = TEMPLATE_REGISTRY.filter((t) => t.category === cat);

  return (
    <div className="p-3 space-y-3 text-white">
      <p className="text-xs text-white/60">
        Pick a starter design, then replace the words and photos to make it
        yours.
      </p>

      <div className="flex flex-wrap gap-1">
        {TEMPLATE_CATEGORIES.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setCat(c)}
            className={
              'px-2 py-1 rounded text-[11px] ' +
              (cat === c
                ? 'bg-brand-500 text-white'
                : 'bg-white/10 text-white/70 hover:bg-white/20')
            }
          >
            {CATEGORY_LABELS[c]}
          </button>
        ))}
      </div>

      <div className="space-y-2">
        {inCat.length === 0 && (
          <div className="text-xs text-white/50 py-4">
            No starters in this category yet. Pick another, or tap “Blank
            canvas” to start from scratch.
          </div>
        )}
        {inCat.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onLoadProject(t.build())}
            className="w-full text-left rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-3"
          >
            <div className="text-sm font-medium">{t.name}</div>
            <div className="text-[11px] text-white/60 mt-0.5">{t.blurb}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Photos (NEX library consumer)                                       */
/* ------------------------------------------------------------------ */

function isBannerBackgroundAsset(f: Frame): boolean {
  // Decision E (owner-sealed 2026-12-21): existing NEX assets only.
  // No `usage` → treat as broadly available (library consumer's choice).
  // Explicit `usage` must include 'banner-background' to show here.
  if (!f.usage) return true;
  return f.usage.includes('banner-background');
}

function PhotosPanel({ dispatch, onActionDone }: PanelProps) {
  const available = FRAME_REGISTRY.filter(isBannerBackgroundAsset);

  const setAsBackground = (f: Frame) => {
    dispatch({
      type: 'set-background',
      background: { kind: 'frame', frameId: f.id },
    });
    onActionDone?.();
  };

  const addAsImageLayer = (f: Frame) => {
    dispatch({
      type: 'add-image',
      src: { kind: 'frame', frameId: f.id },
    });
    onActionDone?.();
  };

  return (
    <div className="p-3 space-y-3 text-white">
      <p className="text-xs text-white/60">
        NEX library photos. Tap “Use as background” to replace the backdrop,
        or “Add on top” to drop it in as a layer you can move and resize.
      </p>

      {available.length === 0 && (
        <div className="rounded-lg border border-dashed border-white/15 p-4 text-center text-xs text-white/60">
          No NEX photos available for banners yet. For now, tap the{' '}
          <span className="text-white/90">Upload</span> tab to add your own.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {available.map((f) => (
          <div key={f.id} className="rounded-lg border border-white/10 bg-white/5 overflow-hidden">
            <div className="aspect-square bg-neutral-800 grid place-items-center text-[10px] text-white/50">
              {/* The frames library ships thumbnails at f.assetUrl; render as img
                  for the picker. If assetUrl is missing we fall back to the id. */}
              {f.assetUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={f.assetUrl} alt={f.name} className="w-full h-full object-cover" />
              ) : (
                <span className="px-2 text-center">{f.name}</span>
              )}
            </div>
            <div className="p-2 space-y-1">
              <div className="text-[11px] font-medium truncate" title={f.name}>{f.name}</div>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => setAsBackground(f)}
                  className="flex-1 text-[10px] px-1.5 py-1 rounded bg-white/10 hover:bg-white/20"
                >Background</button>
                <button
                  type="button"
                  onClick={() => addAsImageLayer(f)}
                  className="flex-1 text-[10px] px-1.5 py-1 rounded bg-white/10 hover:bg-white/20"
                >Add on top</button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Upload (client-side Blob only — Decision F)                         */
/* ------------------------------------------------------------------ */

function UploadPanel({ dispatch, onActionDone }: PanelProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (file: File) => {
    // Decision F (owner-sealed 2026-12-21): client-side Blob / data URL
    // only. No server upload, no FormData, no signed URLs. Session-only.
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const src: EmbeddedImageRef = {
        kind: 'objectUrl',
        value: url,
        originalName: file.name,
      };
      dispatch({
        type: 'add-image',
        src,
        naturalWidth: img.naturalWidth,
        naturalHeight: img.naturalHeight,
      });
      onActionDone?.();
    };
    img.onerror = () => {
      const src: EmbeddedImageRef = {
        kind: 'objectUrl',
        value: url,
        originalName: file.name,
      };
      dispatch({ type: 'add-image', src });
      onActionDone?.();
    };
    img.src = url;
  };

  return (
    <div className="p-3 space-y-3 text-white">
      <p className="text-xs text-white/60">
        Add a photo from your device. Photos stay on this device — nothing is
        uploaded anywhere. Close the editor and the photo is gone, so Save
        your design when you&apos;re happy with it.
      </p>

      <label className="block">
        <div className="rounded-xl border border-dashed border-white/20 bg-white/5 hover:bg-white/10 cursor-pointer p-6 text-center">
          <div className="text-3xl leading-none">⤴</div>
          <div className="mt-2 text-sm font-medium">Choose a photo</div>
          <div className="text-[11px] text-white/50 mt-0.5">
            JPG, PNG or WebP · stays on this device
          </div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleFile(f);
            if (fileRef.current) fileRef.current.value = '';
          }}
        />
      </label>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Text                                                                */
/* ------------------------------------------------------------------ */

function TextPanel({ dispatch, onActionDone }: PanelProps) {
  const addText = () => { dispatch({ type: 'add-text' }); onActionDone?.(); };
  const addPrice = () => { dispatch({ type: 'add-price' }); onActionDone?.(); };

  return (
    <div className="p-3 space-y-3 text-white">
      <p className="text-xs text-white/60">
        Tap to drop plain text onto your design. You can double-tap on the
        canvas to change the words, then use the right-side settings to
        change the colour, size and font.
      </p>

      <div className="space-y-2">
        <button
          type="button"
          onClick={addText}
          className="w-full text-left rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-3"
        >
          <div className="text-xl font-bold">Add a heading</div>
          <div className="text-[11px] text-white/60 mt-0.5">Big bold text</div>
        </button>

        <button
          type="button"
          onClick={addText}
          className="w-full text-left rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-3"
        >
          <div className="text-sm">Add a line of text</div>
          <div className="text-[11px] text-white/60 mt-0.5">Shorter copy</div>
        </button>

        <button
          type="button"
          onClick={addPrice}
          className="w-full text-left rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-3"
        >
          <div className="text-xl font-bold text-amber-300">$9.99</div>
          <div className="text-[11px] text-white/60 mt-0.5">Add a price tag</div>
        </button>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Stickers (shape primitives + simple badges)                         */
/* ------------------------------------------------------------------ */

type Sticker =
  | { kind: 'shape'; shape: ShapeLayer['shape']; label: string }
  | { kind: 'badge'; label: string };

const STICKERS: readonly Sticker[] = [
  { kind: 'shape', shape: 'rect',     label: 'Rectangle' },
  { kind: 'shape', shape: 'rounded',  label: 'Rounded box' },
  { kind: 'shape', shape: 'circle',   label: 'Circle' },
  { kind: 'shape', shape: 'line',     label: 'Line' },
  { kind: 'shape', shape: 'triangle', label: 'Triangle' },
];

function StickersPanel({ dispatch, onActionDone }: PanelProps) {
  const addShape = (s: ShapeLayer['shape']) => {
    dispatch({ type: 'add-shape', shape: s });
    onActionDone?.();
  };

  return (
    <div className="p-3 space-y-3 text-white">
      <p className="text-xs text-white/60">
        Add a background shape or a badge. Tap one, then drag it around and
        resize it on the canvas. Change the colour with the settings on the
        right.
      </p>

      <div className="grid grid-cols-3 gap-2">
        {STICKERS.map((s) => (
          <button
            key={s.kind === 'shape' ? `shape-${s.shape}` : `badge-${s.label}`}
            type="button"
            onClick={() => s.kind === 'shape' && addShape(s.shape)}
            className="rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 p-3 flex flex-col items-center gap-1.5 aspect-square"
          >
            <ShapePreview kind={s.kind === 'shape' ? s.shape : 'rounded'} />
            <span className="text-[10px] text-white/80 text-center leading-tight">{s.label}</span>
          </button>
        ))}
      </div>

      <div className="text-[11px] text-white/50 pt-1">
        Owner-authored promotional badges (SALE, NEW, 50% OFF etc.) will appear
        here in a later batch. For now, pick a shape and add your own text on
        top.
      </div>
    </div>
  );
}

function ShapePreview({ kind }: { kind: ShapeLayer['shape'] }) {
  const base = 'w-8 h-8 bg-white/70';
  if (kind === 'rect')     return <span className={base} />;
  if (kind === 'rounded')  return <span className={`${base} rounded-md`} />;
  if (kind === 'circle')   return <span className={`${base} rounded-full`} />;
  if (kind === 'triangle') return <span className="w-0 h-0 border-l-[18px] border-r-[18px] border-b-[28px] border-l-transparent border-r-transparent border-b-white/70" />;
  /* line */                return <span className="w-10 h-1 bg-white/70 rounded-full" />;
}

/* ------------------------------------------------------------------ */
/* Layers (reuses existing BannerLayers)                               */
/* ------------------------------------------------------------------ */

function LayersPanel({ project, selectedId, dispatch }: PanelProps) {
  return (
    <BannerLayers
      layers={project.master.layers}
      selectedId={selectedId}
      dispatch={dispatch}
    />
  );
}
