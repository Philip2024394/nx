'use client';

/**
 * NEX Banner Studio — professional business banner editor.
 *
 * Phase 3 (2026-12-21): full implementation of the banner editor inside
 * the existing NEX Status creator shell. Replaces the Phase 2 stub.
 *
 * Owner directives still binding (OWNER-SEALED 2026-12-20 & 2026-12-21):
 *   • No new dependencies; built on built-in Canvas 2D + DOM.
 *   • No migrations / destructive DB / prod data changes.
 *   • No nexapp access; no 450-image library transfer.
 *   • No third-party API integrations (OpenAI / Canva / Figma / etc).
 *   • No commit / push / deploy from this component.
 *   • Preserves existing Text / Photo / Video functionality.
 *   • Honest publishing surface: downloads never claim an external post.
 *
 * Layout (owner direction 2026-12-21, supersedes earlier H refinement):
 *   All widths — mirrors the image-editor (Photo mode) layout:
 *     • Canvas on the left (flex-1).
 *     • Thin vertical tool rail on the RIGHT (56px) with six category
 *       icons: Templates, Photos, Upload, Text, Stickers, Layers.
 *     • Contextual panel below the row. When a layer is selected the
 *       panel shows the layer inspector; otherwise it shows the active
 *       category content. Closed by default — the canvas uses the full
 *       height.
 *   The banner editor is rendered inside StatusCreator's phone chassis
 *   (~390px wide), so there is no desktop 3-column grid and no mobile
 *   bottom tray. Both were eliminated in favour of a single layout
 *   shared with the image editor.
 *
 * Theme: brand accent is NEX orange (`brand-500` = #FF7200). The
 * banner UI chrome (active-state buttons, selection rings, format
 * pills, publish/save buttons) uses `brand-*` tokens. The inspector's
 * colour-swatch palette is user content and keeps its full range,
 * including blues.
 *
 * Project name: removed from the inspector (owner question 2026-12-21:
 * "why do we need name for banner"). The name defaults to "Untitled
 * banner" internally; users rename only at Save/Open time where the
 * name matters.
 */

import React, { useEffect, useReducer, useRef, useState } from 'react';
import { newProject, type BannerProject, type FormatKey } from '@/lib/status/banner/project';
import {
  canRedo,
  canUndo,
  findLayer,
  initScene,
  sceneReducer,
  type SceneAction,
} from '@/lib/status/banner/scene-reducer';
import { sceneForFormat } from '@/lib/status/banner/format-adapt';
import BannerCanvas from './BannerCanvas';
import BannerInspector from './BannerInspector';
import {
  CategoryPanel,
  CATEGORY_ORDER,
  CATEGORY_META,
  type Category,
} from './BannerSidebar';
import BannerToolbar from './BannerToolbar';
import BannerFormats from './BannerFormats';
import BannerProjectsModal from './BannerProjectsModal';
import BannerPublishModal from './BannerPublishModal';
import BannerOrientationHint from './BannerOrientationHint';
import {
  useOrientation,
  useLandscapeHintDismissed,
} from '@/lib/status/banner/use-orientation';

type Props = {
  onBack: () => void;
  /**
   * Optional pre-populated project. Passed when the user picked a
   * template via the BannerTemplateSelector so the editor opens with
   * the chosen banner image already loaded (owner direction
   * 2026-12-21: "when user select banner it will divert").
   */
  initialProject?: BannerProject;
};

export default function BannerStudio({ onBack, initialProject }: Props) {
  const [state, dispatchRaw] = useReducer(
    sceneReducer,
    undefined as unknown as never,
    () => initScene(initialProject ?? newProject('Untitled banner'))
  );

  const dispatch = (a: SceneAction) => dispatchRaw(a);

  const [showProjects, setShowProjects] = useState(false);
  const [showPublish, setShowPublish] = useState(false);
  // Active category for the right-side tool rail. Null = no category
  // panel open (user is just looking at the canvas). Selecting a layer
  // takes visual precedence — the panel then shows the layer inspector
  // instead of the category panel.
  const [activeCategory, setActiveCategory] = useState<Category | null>(null);

  const selected = findLayer(state, state.selectedId);
  const activeScene = sceneForFormat(state.project, state.activeFormat);

  // Stage 1 addendum (2026-12-21, owner-approved): orientation-aware
  // layout. Portrait keeps the existing shape (rail right, panel
  // below). Landscape switches to 3 columns (rail LEFT, canvas
  // CENTER, drawer RIGHT) so the extra width is used for tools+panel
  // and the canvas keeps the vertical real estate it needs.
  const orientation = useOrientation();
  const [hintDismissed, dismissHint] = useLandscapeHintDismissed();

  // Container-aware 3-col: the owner's intent is "when phone is sideways
  // use the width". But when BannerStudio sits inside a clamped chassis
  // (e.g. the dev PhoneFrame at `sm:w-[380px]`), 3-col has no room —
  // 56 rail + 280 drawer + gaps already exceeds 380. We therefore
  // engage 3-col only when BOTH the device is landscape AND the
  // editor's own container has >= 500px of width. Otherwise the layout
  // gracefully degrades to the portrait stack (canvas + rail row,
  // drawer below). Orientation detection still runs — the hint still
  // hides in landscape even if we can't widen to 3-col.
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  useEffect(() => {
    const el = rootRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const apply = (w: number) => setContainerWidth(w);
    apply(el.clientWidth);
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) apply(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const isLandscape = orientation === 'landscape';
  const canFit3Col = containerWidth >= 500;
  const useLandscapeLayout = isLandscape && canFit3Col;

  const setFormat = (f: FormatKey) =>
    dispatch({ type: 'set-active-format', format: f });

  const loadProject = (p: BannerProject) =>
    dispatch({ type: 'load-project', project: p });

  return (
    <div ref={rootRef} className="h-full w-full flex flex-col bg-neutral-950 text-white overflow-hidden">
      <BannerToolbar
        canUndo={canUndo(state)}
        canRedo={canRedo(state)}
        dispatch={dispatch}
        onOpenProjects={() => setShowProjects(true)}
        onOpenPublish={() => setShowPublish(true)}
        onBack={onBack}
      />

      <BannerFormats
        active={state.activeFormat}
        project={state.project}
        onChange={setFormat}
        dispatch={dispatch}
      />

      <BannerOrientationHint
        activeFormat={state.activeFormat}
        orientation={orientation}
        dismissed={hintDismissed}
        onDismiss={dismissHint}
      />

      {/* Shared canvas + tool rail + contextual drawer. React tree is
          the SAME across orientations — only flex-direction and child
          ordering change, so the scene reducer, undo stack, selection,
          Fit/Fill/Manual mode and picked template all survive
          rotation (no unmount). */}
      {(() => {
        const canvasBlock = (
          <div
            data-banner-canvas-wrap
            className="flex-1 min-h-0 min-w-0 overflow-auto rounded-xl bg-neutral-900 flex items-center justify-center"
          >
            <BannerCanvas
              scene={activeScene}
              format={state.activeFormat}
              selectedId={state.selectedId}
              onSelect={(id) => dispatch({ type: 'select', id })}
              onUpdateLayer={(id, patch) => {
                // When editing an adapted (non-master) format, write
                // the patch as an override so the master isn't retro-
                // actively reshaped. Writing to master-16x9 mutates
                // the master.
                if (state.activeFormat === 'master-16x9') {
                  dispatch({ type: 'update-layer', id, patch });
                  return;
                }
                const fmt = state.activeFormat;
                const existing = state.project.formats[fmt] ?? {};
                const existingLayers = existing.layers ?? {};
                const existingPatch = existingLayers[id] ?? {};
                const merged = { ...existingPatch, ...patch };
                dispatch({
                  type: 'override-format',
                  format: fmt,
                  override: {
                    ...existing,
                    layers: { ...existingLayers, [id]: merged },
                  },
                });
              }}
            />
          </div>
        );

        const railBlock = (
          <div
            data-banner-tool-rail
            data-orientation={orientation}
            data-layout={useLandscapeLayout ? 'landscape-3col' : 'stacked'}
            className={
              useLandscapeLayout
                ? 'flex flex-col gap-1 shrink-0 overflow-y-auto'
                : 'flex flex-col gap-1 shrink-0'
            }
            style={{ width: 56 }}
            role="toolbar"
            aria-label="Banner tools"
          >
            {CATEGORY_ORDER.map((c) => {
              const isActive = activeCategory === c;
              return (
                <button
                  key={c}
                  type="button"
                  onClick={() => {
                    const next = isActive ? null : c;
                    setActiveCategory(next);
                    if (next && next !== 'layers') {
                      dispatch({ type: 'select', id: null });
                    }
                  }}
                  title={CATEGORY_META[c].hint}
                  aria-pressed={isActive}
                  className={
                    'relative w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition ' +
                    (isActive
                      ? 'bg-brand-500 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.15)]'
                      : 'bg-white/5 text-white/70 hover:bg-white/10')
                  }
                  style={{ minHeight: 52 }}
                >
                  <span aria-hidden className="text-base leading-none">
                    {CATEGORY_META[c].icon}
                  </span>
                  <span className="text-[10px] leading-none">
                    {CATEGORY_META[c].label}
                  </span>
                </button>
              );
            })}
          </div>
        );

        const drawerBlock =
          selected || activeCategory ? (
            <div
              data-banner-drawer
              data-orientation={orientation}
              data-layout={useLandscapeLayout ? 'landscape-3col' : 'stacked'}
              className={
                useLandscapeLayout
                  ? // Landscape 3-col: right-hand column, full
                    // remaining height, independent scroll. Only
                    // engaged when the editor's container has >=500px
                    // of width — otherwise we fall back to the stacked
                    // layout below.
                    'rounded-xl bg-white/5 border border-white/10 overflow-hidden flex flex-col shrink-0 h-full'
                  : // Stacked (portrait, or landscape too narrow for
                    // 3-col): below-canvas panel, capped height.
                    'rounded-xl bg-white/5 border border-white/10 overflow-hidden flex flex-col shrink-0 max-h-[45vh]'
              }
              style={useLandscapeLayout ? { width: 280 } : undefined}
            >
              {selected ? (
                <>
                  <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 text-xs text-white/70 shrink-0">
                    <span>Edit: <span className="text-white">{selected.name}</span></span>
                    <button
                      type="button"
                      onClick={() => dispatch({ type: 'select', id: null })}
                      className="text-white/60 hover:text-white text-base leading-none"
                      aria-label="Close inspector"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    <BannerInspector
                      selected={selected}
                      background={activeScene.background}
                      projectName={state.project.name}
                      dispatch={dispatch}
                    />
                  </div>
                </>
              ) : activeCategory ? (
                <>
                  <div className="flex items-center justify-between px-3 py-2 border-b border-white/10 text-xs text-white/70 shrink-0">
                    <span>{CATEGORY_META[activeCategory].label}</span>
                    <button
                      type="button"
                      onClick={() => setActiveCategory(null)}
                      className="text-white/60 hover:text-white text-base leading-none"
                      aria-label="Close panel"
                    >
                      ✕
                    </button>
                  </div>
                  <div className="flex-1 min-h-0 overflow-y-auto">
                    <CategoryPanel
                      category={activeCategory}
                      project={state.project}
                      selectedId={state.selectedId}
                      dispatch={dispatch}
                      onLoadProject={(p) => {
                        loadProject(p);
                        setActiveCategory(null);
                      }}
                      onActionDone={() => setActiveCategory(null)}
                    />
                  </div>
                </>
              ) : null}
            </div>
          ) : null;

        if (useLandscapeLayout) {
          // LANDSCAPE 3-col — rail LEFT · canvas CENTER · drawer RIGHT.
          // Only engaged when the editor's container has >= 500px of
          // width; narrow landscape containers fall through to the
          // stacked branch below.
          return (
            <div
              data-banner-main
              data-orientation="landscape"
              data-layout="landscape-3col"
              className="flex-1 min-h-0 flex flex-row gap-2 px-2 py-2 items-stretch"
            >
              {railBlock}
              {canvasBlock}
              {drawerBlock}
            </div>
          );
        }

        // STACKED — portrait, OR landscape in a container too narrow
        // for 3-col (e.g. the dev PhoneFrame chassis that clamps the
        // editor to ~380px). Rail right of canvas, panel below.
        return (
          <div
            data-banner-main
            data-orientation={orientation}
            data-layout="stacked"
            className="flex-1 min-h-0 flex flex-col px-2 py-2 gap-2"
          >
            <div className="flex gap-2 items-stretch min-h-0 flex-1">
              {canvasBlock}
              {railBlock}
            </div>
            {drawerBlock}
          </div>
        );
      })()}

      {showProjects && (
        <BannerProjectsModal
          current={state.project}
          onClose={() => setShowProjects(false)}
          onLoad={(p) => loadProject(p)}
        />
      )}
      {showPublish && (
        <BannerPublishModal
          project={state.project}
          onClose={() => setShowPublish(false)}
        />
      )}
    </div>
  );
}
