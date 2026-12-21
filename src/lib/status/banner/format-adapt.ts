/**
 * NEX Banner Studio — format adapters.
 *
 * Deterministic projection from the 16:9 master onto adapted outputs
 * (9:16, 1:1). NOT AI. Not an LLM. Pure math.
 *
 * Projection modes (owner-approved 2026-12-21, Stage 1):
 * ──────────────────────────────────────────────────────
 *  fit    — DEFAULT. Scale the master uniformly to fit inside the
 *           target canvas. Preserves every layer's position + size
 *           relative to the master. Blank bands appear on the shorter
 *           axis. This fixes the pre-Stage-1 bug where layers placed
 *           outside the format's "safe area" were projected outside
 *           0..1 and clipped by the canvas (making them appear to
 *           "disappear" when switching to Status or Instagram).
 *
 *  fill   — Scale the master uniformly to fill the target canvas. The
 *           longer master axis is center-cropped. Equivalent to the
 *           previous "safe-area" projection: content centred in master
 *           remains centred, content near the edges may fall outside
 *           the target.
 *
 *  manual — No re-projection. Master layer coordinates map 1-to-1 into
 *           the target canvas 0..1 space, so the user can drag each
 *           element where they want it without losing any work.
 *
 * `FormatOverride` is still applied on top of the projection, exactly
 * as before — so once the user drags a layer in an adapted format, its
 * position is pinned there regardless of mode changes until the
 * override is cleared.
 */

import type {
  BannerProject,
  FitMode,
  FormatKey,
  FormatOverride,
  Layer,
  MasterCanvas,
} from './project';
import { DEFAULT_FIT_MODE } from './project';

/* ------------------------------------------------------------------ */
/* Aspect helpers                                                      */
/* ------------------------------------------------------------------ */

const MASTER_ASPECT = 16 / 9;

/** Target pixel aspect (width / height). */
function targetAspect(format: FormatKey): number {
  switch (format) {
    case 'master-16x9':         return 16 / 9;
    case 'status-9x16':         return 9 / 16;
    case 'square-1x1':          return 1;
  }
}

/**
 * Where the master content sits inside the adapted canvas 0..1 space.
 *
 * Master unit-square represents the full 16:9 master canvas. The
 * adapted canvas is its own unit-square with pixel aspect `ta`. We need
 * to decide where to place the master rect inside the adapted canvas.
 *
 * For FIT:  smallest rect containing the entire master, inside 0..1.
 *           May have letterbox/pillarbox blank bands.
 *
 * For FILL: smallest rect covering the entire target, extending beyond
 *           0..1 on the axis where master overflows. Edges clipped.
 *
 * For MANUAL: identity (0,0,1,1). Master layers appear at their master
 *             coordinates in the target space without scaling.
 */
export function masterPlacement(
  format: FormatKey,
  mode: FitMode,
): { x: number; y: number; w: number; h: number } {
  if (format === 'master-16x9' || mode === 'manual') {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const ta = targetAspect(format);
  const ma = MASTER_ASPECT;

  if (mode === 'fit') {
    if (ta < ma) {
      // Target narrower than master → letterbox: master fills target
      // width, shorter on height.
      const w = 1;
      const h = ta / ma;
      return { x: 0, y: (1 - h) / 2, w, h };
    }
    // Target wider than or equal to master → pillarbox: master fills
    // height, shorter on width.
    const h = 1;
    const w = ma / ta;
    return { x: (1 - w) / 2, y: 0, w, h };
  }

  // Fill — master overflows target on the opposite axis.
  if (ta < ma) {
    // Target narrower than master → master fills target height, overflows width.
    const h = 1;
    const w = ma / ta;
    return { x: (1 - w) / 2, y: 0, w, h };
  }
  const w = 1;
  const h = ta / ma;
  return { x: 0, y: (1 - h) / 2, w, h };
}

/* ------------------------------------------------------------------ */
/* Safe area (export for publisher / safe-area guides)                 */
/* ------------------------------------------------------------------ */

/**
 * Where the adapted canvas "safe content area" sits inside master
 * 0..1 space when exporting in fill mode. Kept for callers that still
 * need the pre-Stage-1 shape (publisher / future safe-area guides).
 */
export function safeAreaInMaster(format: FormatKey) {
  const ta = targetAspect(format);
  const scaleY = (1 / ta) / (1 / MASTER_ASPECT);
  if (scaleY <= 1) {
    const w = 1;
    const h = scaleY;
    return { x: 0, y: (1 - h) / 2, w, h };
  }
  const h = 1;
  const w = 1 / scaleY;
  return { x: (1 - w) / 2, y: 0, w, h };
}

/* ------------------------------------------------------------------ */
/* Projection                                                          */
/* ------------------------------------------------------------------ */

function projectBox(
  masterBox: { x: number; y: number; w: number; h: number },
  placement: { x: number; y: number; w: number; h: number },
) {
  return {
    x: placement.x + masterBox.x * placement.w,
    y: placement.y + masterBox.y * placement.h,
    w: masterBox.w * placement.w,
    h: masterBox.h * placement.h,
  };
}

/* ------------------------------------------------------------------ */
/* Adaptation                                                          */
/* ------------------------------------------------------------------ */

export function adaptMaster(
  master: MasterCanvas,
  format: FormatKey,
  mode: FitMode = DEFAULT_FIT_MODE,
): MasterCanvas {
  if (format === 'master-16x9') return master;
  const placement = masterPlacement(format, mode);
  const adaptedLayers = master.layers.map((l) => ({
    ...l,
    box: projectBox(l.box, placement),
  }) as Layer);
  return { aspect: '16:9', background: master.background, layers: adaptedLayers };
}

/**
 * Apply a format override on top of an adapted master.
 */
export function applyOverride(base: MasterCanvas, override: FormatOverride | null): MasterCanvas {
  if (!override) return base;
  const hidden = new Set(override.hiddenLayerIds ?? []);
  const next: MasterCanvas = {
    aspect: '16:9',
    background: override.background ?? base.background,
    layers: base.layers
      .filter((l) => !hidden.has(l.id))
      .map((l) => {
        const patch = override.layers?.[l.id];
        return patch ? ({ ...l, ...patch } as Layer) : l;
      }),
  };
  return next;
}

/**
 * Pick the active fit mode for a given format, falling back to the
 * sealed default when the project predates the Stage-1 schema.
 */
export function fitModeFor(project: BannerProject, format: FormatKey): FitMode {
  if (format === 'master-16x9') return DEFAULT_FIT_MODE;
  const key = format as Exclude<FormatKey, 'master-16x9'>;
  return project.formatModes?.[key] ?? DEFAULT_FIT_MODE;
}

/**
 * Convenience: given a project and target format, return the concrete
 * MasterCanvas-shaped scene to render/bake.
 */
export function sceneForFormat(project: BannerProject, format: FormatKey): MasterCanvas {
  if (format === 'master-16x9') return project.master;
  const mode = fitModeFor(project, format);
  const adapted = adaptMaster(project.master, format, mode);
  const override = project.formats[format];
  return applyOverride(adapted, override);
}
