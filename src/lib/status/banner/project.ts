/**
 * NEX Banner Studio — project model.
 *
 * Phase 3 (2026-12-21): shared design engine.
 *
 * ARCHITECTURE RECAP
 * ──────────────────
 * The Banner project is pure JSON. One master 16:9 canvas is the source
 * of truth. Three adapted formats (9:16, 1:1, 1.91:1) are deterministic
 * projections of the master until the user edits them — at which point
 * a `FormatOverride` captures the diff so the adapted format becomes
 * independently editable (owner directive 2026-12-21 §2:
 * "each adapted version must remain independently editable").
 *
 * Positions and sizes are normalised to 0..1 against the master canvas
 * so (a) bake dimensions can change without re-authoring and (b) format
 * adapters can scale deterministically.
 *
 * All image references are either session-only object URLs (fast, no
 * upload) or base64 data URLs (persistable). The editor is honest about
 * which: object URLs do not survive page reload until cloud storage is
 * separately authorised (storage gate, Batch 8).
 */

import type { FilterSpec } from '@/lib/status/compose';

/* ------------------------------------------------------------------ */
/* Geometry primitives                                                 */
/* ------------------------------------------------------------------ */

/** Position + size in 0..1 of the master canvas. w,h > 0. */
export type Box = { x: number; y: number; w: number; h: number };

/** Normalised crop rectangle inside an image's own 0..1 space. */
export type Rect = { x: number; y: number; w: number; h: number };

/* ------------------------------------------------------------------ */
/* Image references                                                    */
/* ------------------------------------------------------------------ */

/**
 * dataUrl  — base64, large but persists in localStorage.
 * objectUrl — session-only; MUST be rehydrated on reopen.
 * frame    — reference to the in-repo FRAME_REGISTRY (no upload).
 */
export type EmbeddedImageRef =
  | { kind: 'dataUrl';   value: string }
  | { kind: 'objectUrl'; value: string; originalName?: string }
  | { kind: 'frame';     frameId: string };

/* ------------------------------------------------------------------ */
/* Layers                                                              */
/* ------------------------------------------------------------------ */

type LayerBase = {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number;        // 0..1
  rotationDeg: number;
  groupId: string | null;
};

export type ImageLayer = LayerBase & {
  kind: 'image';
  src: EmbeddedImageRef;
  box: Box;
  crop: Rect;             // 0..1 rect inside the source image
  filter: FilterSpec;
};

export type TextLayer = LayerBase & {
  kind: 'text' | 'price';
  text: string;
  box: Box;
  fontFamily: string;     // one of the approved stacks (see fonts.ts)
  fontSizePx: number;     // nominal at master-canvas scale
  fontWeight: 400 | 500 | 600 | 700 | 800;
  color: string;
  backgroundColor: string | null;
  alignment: 'left' | 'center' | 'right';
  letterSpacing: number;  // em
  lineHeight: number;     // multiplier
};

export type ShapeLayer = LayerBase & {
  kind: 'shape';
  shape: 'rect' | 'rounded' | 'circle' | 'line' | 'triangle';
  box: Box;
  fill: string | null;
  stroke: string | null;
  strokeWidth: number;    // px at master-canvas scale
  cornerRadius: number;   // px at master-canvas scale
};

export type Layer = ImageLayer | TextLayer | ShapeLayer;

/* ------------------------------------------------------------------ */
/* Background + canvas                                                 */
/* ------------------------------------------------------------------ */

export type Background =
  | { kind: 'color'; value: string }
  | { kind: 'image'; src: EmbeddedImageRef; crop: Rect; filter: FilterSpec }
  | { kind: 'frame'; frameId: string };

export type MasterCanvas = {
  aspect: '16:9';         // locked for Phase 3
  background: Background;
  layers: Layer[];
};

/* ------------------------------------------------------------------ */
/* Format overrides                                                    */
/* ------------------------------------------------------------------ */

/**
 * Per-format edits. `null` for a given format means "auto-adapt from
 * master". Any field here overrides the master-derived value.
 *
 * Phase 3 stores per-layer overrides keyed by layer id. Keeping this
 * sparse (only the edited layers appear) means the master's layer set
 * remains the index, and new master layers automatically appear in
 * adapted formats without additional authoring.
 */
export type FormatOverride = {
  background?: Background;
  layers?: Record<string, Partial<Layer>>;
  /** Layers removed from this specific format (e.g. hidden in square). */
  hiddenLayerIds?: string[];
};

export type FormatKey = 'master-16x9' | 'status-9x16' | 'square-1x1';

/**
 * How an adapted format projects master content.
 *
 *  fit    — scale master to fit inside the target canvas, preserving
 *           every layer's position and relative size. Blank bands on
 *           the shorter axis. Owner-approved default (2026-12-21).
 *  fill   — scale master to fill the target canvas; content outside
 *           the target aspect is clipped (center-cropped).
 *  manual — master layers appear in the target canvas with no
 *           re-projection, so the user can reposition freely.
 */
export type FitMode = 'fit' | 'fill' | 'manual';
export const DEFAULT_FIT_MODE: FitMode = 'fit';

/**
 * User-facing labels use the simplest possible platform names so a
 * business owner knows which bake to use without having to understand
 * aspect ratios. Owner directive 2026-12-21: keep it to Facebook /
 * Instagram / Status; do not mention YouTube, LinkedIn or Snapchat.
 * Order mirrors FormatKey literal order.
 */
export const FORMAT_LABELS: Record<FormatKey, string> = {
  'master-16x9':        'Facebook size',
  'status-9x16':        'Status size',
  'square-1x1':         'Instagram size',
};

/**
 * Baked output dimensions per format (CSS pixels before DPR).
 * Chosen for cross-platform quality bands common to the respective
 * surfaces — no invention, documented constants only.
 */
export const FORMAT_BAKE_DIMS: Record<FormatKey, { w: number; h: number }> = {
  'master-16x9':       { w: 1920, h: 1080 },
  'status-9x16':       { w: 1080, h: 1920 },
  'square-1x1':        { w: 1080, h: 1080 },
};

/* ------------------------------------------------------------------ */
/* Top-level project                                                   */
/* ------------------------------------------------------------------ */

export type BannerProject = {
  id: string;
  name: string;
  createdAt: string;       // ISO
  updatedAt: string;       // ISO
  schemaVersion: 1;
  master: MasterCanvas;
  formats: {
    'status-9x16':      FormatOverride | null;
    'square-1x1':       FormatOverride | null;
  };
  /**
   * Per-adapted-format projection mode. Absent → DEFAULT_FIT_MODE ('fit').
   * Optional for backwards compatibility with saved drafts authored
   * before 2026-12-21.
   */
  formatModes?: Partial<Record<Exclude<FormatKey, 'master-16x9'>, FitMode>>;
};

/* ------------------------------------------------------------------ */
/* Defaults + helpers                                                  */
/* ------------------------------------------------------------------ */

export const DEFAULT_BACKGROUND: Background = { kind: 'color', value: '#111827' };

export const DEFAULT_FILTER: FilterSpec = {
  preset: 'original',
  brightness: 1,
  contrast: 1,
  saturation: 1,
};

export function newProject(name = 'Untitled banner'): BannerProject {
  const now = new Date().toISOString();
  return {
    id: 'bp-' + Math.random().toString(36).slice(2, 10),
    name,
    createdAt: now,
    updatedAt: now,
    schemaVersion: 1,
    master: {
      aspect: '16:9',
      background: { ...DEFAULT_BACKGROUND },
      layers: [],
    },
    formats: {
      'status-9x16': null,
      'square-1x1': null,
    },
    formatModes: {
      'status-9x16': DEFAULT_FIT_MODE,
      'square-1x1':  DEFAULT_FIT_MODE,
    },
  };
}

export function newLayerId(): string {
  return 'ly-' + Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------------------ */
/* Layer factories                                                    */
/* ------------------------------------------------------------------ */

export function newTextLayer(partial: Partial<TextLayer> = {}): TextLayer {
  return {
    id: newLayerId(),
    kind: 'text',
    name: 'Text',
    visible: true,
    locked: false,
    opacity: 1,
    rotationDeg: 0,
    groupId: null,
    text: 'Your text',
    box: { x: 0.1, y: 0.4, w: 0.8, h: 0.2 },
    fontFamily: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif',
    fontSizePx: 72,
    fontWeight: 700,
    color: '#ffffff',
    backgroundColor: null,
    alignment: 'center',
    letterSpacing: 0,
    lineHeight: 1.1,
    ...partial,
  };
}

export function newPriceLayer(partial: Partial<TextLayer> = {}): TextLayer {
  return newTextLayer({
    kind: 'price',
    name: 'Price',
    text: '$9.99',
    fontSizePx: 96,
    fontWeight: 800,
    color: '#FFD84D',
    alignment: 'center',
    box: { x: 0.6, y: 0.65, w: 0.35, h: 0.18 },
    ...partial,
  });
}

export function newShapeLayer(partial: Partial<ShapeLayer> = {}): ShapeLayer {
  return {
    id: newLayerId(),
    kind: 'shape',
    name: 'Rectangle',
    visible: true,
    locked: false,
    opacity: 1,
    rotationDeg: 0,
    groupId: null,
    shape: 'rect',
    box: { x: 0.3, y: 0.3, w: 0.4, h: 0.2 },
    fill: '#FF7200',
    stroke: null,
    strokeWidth: 0,
    cornerRadius: 16,
    ...partial,
  };
}

export function newImageLayer(src: EmbeddedImageRef, partial: Partial<ImageLayer> = {}): ImageLayer {
  return {
    id: newLayerId(),
    kind: 'image',
    name: 'Image',
    visible: true,
    locked: false,
    opacity: 1,
    rotationDeg: 0,
    groupId: null,
    src,
    box: { x: 0.2, y: 0.2, w: 0.6, h: 0.6 },
    crop: { x: 0, y: 0, w: 1, h: 1 },
    filter: { ...DEFAULT_FILTER },
    ...partial,
  };
}
