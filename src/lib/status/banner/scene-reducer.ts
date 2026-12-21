/**
 * NEX Banner Studio — scene reducer.
 *
 * Pure reducer managing the editable project state plus undo/redo
 * history as a bounded stack of full project snapshots. Snapshot-based
 * history is correct-by-construction and small enough for typical
 * editing sessions (banners are tens of layers, not thousands).
 *
 * The reducer is pure. The React component holds the state via
 * useReducer. No DOM, no fetch, no side effects here.
 */

import {
  type BannerProject,
  type Background,
  type FitMode,
  type FormatKey,
  type FormatOverride,
  type Layer,
  type TextLayer,
  type ImageLayer,
  type ShapeLayer,
  newTextLayer,
  newPriceLayer,
  newShapeLayer,
  newImageLayer,
  type EmbeddedImageRef,
} from './project';

const HISTORY_CAP = 50;

export type SceneState = {
  project: BannerProject;
  selectedId: string | null;
  activeFormat: FormatKey;
  history: BannerProject[];      // past states; most recent last
  future: BannerProject[];       // for redo; most recent last
};

export type SceneAction =
  | { type: 'select'; id: string | null }
  | { type: 'set-active-format'; format: FormatKey }
  | { type: 'rename-project'; name: string }
  | { type: 'set-background'; background: Background }
  | { type: 'add-text' }
  | { type: 'add-price' }
  | { type: 'add-shape'; shape: ShapeLayer['shape'] }
  | { type: 'add-image'; src: EmbeddedImageRef; naturalWidth?: number; naturalHeight?: number }
  | { type: 'update-layer'; id: string; patch: Partial<Layer> }
  | { type: 'delete-layer'; id: string }
  | { type: 'duplicate-layer'; id: string }
  | { type: 'reorder-layer'; id: string; toIndex: number }
  | { type: 'bring-forward'; id: string }
  | { type: 'send-backward'; id: string }
  | { type: 'bring-to-front'; id: string }
  | { type: 'send-to-back'; id: string }
  | { type: 'toggle-visibility'; id: string }
  | { type: 'toggle-locked'; id: string }
  | { type: 'override-format'; format: Exclude<FormatKey, 'master-16x9'>; override: FormatOverride | null }
  | { type: 'set-format-mode'; format: Exclude<FormatKey, 'master-16x9'>; mode: FitMode }
  | { type: 'load-project'; project: BannerProject }
  | { type: 'undo' }
  | { type: 'redo' };

function stamp(p: BannerProject): BannerProject {
  return { ...p, updatedAt: new Date().toISOString() };
}

function pushHistory(state: SceneState, nextProject: BannerProject): SceneState {
  const history = [...state.history, state.project].slice(-HISTORY_CAP);
  return { ...state, project: stamp(nextProject), history, future: [] };
}

function mapMasterLayers(p: BannerProject, fn: (l: Layer) => Layer): BannerProject {
  return { ...p, master: { ...p.master, layers: p.master.layers.map(fn) } };
}

function replaceMasterLayers(p: BannerProject, layers: Layer[]): BannerProject {
  return { ...p, master: { ...p.master, layers } };
}

export function sceneReducer(state: SceneState, action: SceneAction): SceneState {
  switch (action.type) {
    case 'select':
      return { ...state, selectedId: action.id };

    case 'set-active-format':
      return { ...state, activeFormat: action.format };

    case 'rename-project':
      return pushHistory(state, { ...state.project, name: action.name });

    case 'set-background':
      return pushHistory(state, {
        ...state.project,
        master: { ...state.project.master, background: action.background },
      });

    case 'add-text': {
      const layer = newTextLayer();
      return {
        ...pushHistory(state, replaceMasterLayers(state.project, [...state.project.master.layers, layer])),
        selectedId: layer.id,
      };
    }

    case 'add-price': {
      const layer = newPriceLayer();
      return {
        ...pushHistory(state, replaceMasterLayers(state.project, [...state.project.master.layers, layer])),
        selectedId: layer.id,
      };
    }

    case 'add-shape': {
      const layer = newShapeLayer({ shape: action.shape, name: labelForShape(action.shape) });
      return {
        ...pushHistory(state, replaceMasterLayers(state.project, [...state.project.master.layers, layer])),
        selectedId: layer.id,
      };
    }

    case 'add-image': {
      // Fit the natural aspect into a centred default box.
      const aspect = action.naturalWidth && action.naturalHeight
        ? action.naturalWidth / action.naturalHeight
        : 1;
      const masterAspect = 16 / 9;
      // Default width 50% of master; height derived from aspect, measured
      // in master-y space where height-unit == width-unit / masterAspect.
      const w = 0.5;
      const h = (w * masterAspect) / aspect;
      const box = { x: 0.5 - w / 2, y: 0.5 - h / 2, w, h };
      const layer = newImageLayer(action.src, { box });
      return {
        ...pushHistory(state, replaceMasterLayers(state.project, [...state.project.master.layers, layer])),
        selectedId: layer.id,
      };
    }

    case 'update-layer': {
      const next = mapMasterLayers(state.project, (l) =>
        l.id === action.id ? ({ ...l, ...action.patch } as Layer) : l
      );
      return pushHistory(state, next);
    }

    case 'delete-layer': {
      const next = replaceMasterLayers(
        state.project,
        state.project.master.layers.filter((l) => l.id !== action.id)
      );
      return {
        ...pushHistory(state, next),
        selectedId: state.selectedId === action.id ? null : state.selectedId,
      };
    }

    case 'duplicate-layer': {
      const src = state.project.master.layers.find((l) => l.id === action.id);
      if (!src) return state;
      const clone: Layer = {
        ...src,
        id: 'ly-' + Math.random().toString(36).slice(2, 10),
        name: src.name + ' copy',
        box: { ...src.box, x: src.box.x + 0.03, y: src.box.y + 0.03 },
      } as Layer;
      return {
        ...pushHistory(state, replaceMasterLayers(state.project, [...state.project.master.layers, clone])),
        selectedId: clone.id,
      };
    }

    case 'reorder-layer': {
      const layers = [...state.project.master.layers];
      const idx = layers.findIndex((l) => l.id === action.id);
      if (idx < 0) return state;
      const [layer] = layers.splice(idx, 1);
      layers.splice(action.toIndex, 0, layer!);
      return pushHistory(state, replaceMasterLayers(state.project, layers));
    }

    case 'bring-forward':
    case 'send-backward':
    case 'bring-to-front':
    case 'send-to-back': {
      const layers = [...state.project.master.layers];
      const idx = layers.findIndex((l) => l.id === action.id);
      if (idx < 0) return state;
      const [layer] = layers.splice(idx, 1);
      let newIdx = idx;
      if (action.type === 'bring-forward') newIdx = Math.min(layers.length, idx + 1);
      else if (action.type === 'send-backward') newIdx = Math.max(0, idx - 1);
      else if (action.type === 'bring-to-front') newIdx = layers.length;
      else newIdx = 0;
      layers.splice(newIdx, 0, layer!);
      return pushHistory(state, replaceMasterLayers(state.project, layers));
    }

    case 'toggle-visibility': {
      const next = mapMasterLayers(state.project, (l) =>
        l.id === action.id ? ({ ...l, visible: !l.visible } as Layer) : l
      );
      return pushHistory(state, next);
    }

    case 'toggle-locked': {
      const next = mapMasterLayers(state.project, (l) =>
        l.id === action.id ? ({ ...l, locked: !l.locked } as Layer) : l
      );
      return pushHistory(state, next);
    }

    case 'override-format':
      return pushHistory(state, {
        ...state.project,
        formats: { ...state.project.formats, [action.format]: action.override },
      });

    case 'set-format-mode':
      // Changing the mode clears any override on that format so the
      // user sees the pure projection first. If they wanted the old
      // override back, undo restores it.
      return pushHistory(state, {
        ...state.project,
        formats: { ...state.project.formats, [action.format]: null },
        formatModes: { ...(state.project.formatModes ?? {}), [action.format]: action.mode },
      });

    case 'load-project':
      return {
        project: stamp(action.project),
        selectedId: null,
        activeFormat: 'master-16x9',
        history: [],
        future: [],
      };

    case 'undo': {
      if (state.history.length === 0) return state;
      const prev = state.history[state.history.length - 1]!;
      const history = state.history.slice(0, -1);
      const future = [...state.future, state.project].slice(-HISTORY_CAP);
      return { ...state, project: prev, history, future };
    }

    case 'redo': {
      if (state.future.length === 0) return state;
      const next = state.future[state.future.length - 1]!;
      const future = state.future.slice(0, -1);
      const history = [...state.history, state.project].slice(-HISTORY_CAP);
      return { ...state, project: next, history, future };
    }

    default:
      return state;
  }
}

export function initScene(project: BannerProject): SceneState {
  return {
    project,
    selectedId: null,
    activeFormat: 'master-16x9',
    history: [],
    future: [],
  };
}

function labelForShape(s: ShapeLayer['shape']): string {
  switch (s) {
    case 'rect':      return 'Rectangle';
    case 'rounded':   return 'Rounded rect';
    case 'circle':    return 'Circle';
    case 'line':      return 'Line';
    case 'triangle':  return 'Triangle';
  }
}

export function canUndo(s: SceneState): boolean { return s.history.length > 0; }
export function canRedo(s: SceneState): boolean { return s.future.length > 0; }

export function findLayer(s: SceneState, id: string | null): Layer | null {
  if (!id) return null;
  return s.project.master.layers.find((l) => l.id === id) ?? null;
}

// Narrow helpers so inspector components can be typed cleanly.
export function isTextLayer(l: Layer | null): l is TextLayer {
  return !!l && (l.kind === 'text' || l.kind === 'price');
}
export function isShapeLayer(l: Layer | null): l is ShapeLayer {
  return !!l && l.kind === 'shape';
}
export function isImageLayer(l: Layer | null): l is ImageLayer {
  return !!l && l.kind === 'image';
}
