'use client';

/**
 * NEX Banner Studio — interactive canvas (DOM-based).
 *
 * Why DOM, not Canvas 2D: Phase 3 exclusions forbid new dependencies,
 * so Fabric/Konva are out. DOM gives us real HTML text (live kerning +
 * inline edit), native drag events, and CSS transforms for rotation.
 * Bake-time rendering still uses Canvas 2D (see bake.ts) for pixel-exact
 * export; this file is the editor view, not the exported image.
 *
 * Coordinates
 * ───────────
 * Scene coords are normalised 0..1 against the current format's canvas.
 * Pixel coords = scene × wrapperPx. Handlers convert both ways.
 *
 * Interactions (Phase 4A — Pointer Events, mouse + touch)
 * ───────────────────────────────────────────────────────
 * - Tap / click a layer → select it.
 * - Drag selected       → translate.
 * - Drag a handle       → resize from that corner/edge.
 * - Drag the rotate pin → rotate around layer centre (correct geometry).
 * - Double-click text   → inline edit (contentEditable).
 *
 * Touch sizing: handles bump to ~24px / rotate pin ~32px when
 * `pointer: coarse` to meet the ~44px recommended tap-target area
 * while leaving fine pointers precise.
 */

import React, { useEffect, useRef, useState } from 'react';
import type {
  Background,
  Layer,
  MasterCanvas,
  FormatKey,
} from '@/lib/status/banner/project';
import { FORMAT_BAKE_DIMS } from '@/lib/status/banner/project';
import { clamp } from '@/lib/status/banner/geometry';
import { cssFilter } from '@/lib/status/compose';
import { frameById } from '@/lib/status/frames';

/* ------------------------------------------------------------------ */
/* Props                                                               */
/* ------------------------------------------------------------------ */

type CanvasProps = {
  scene: MasterCanvas;
  format: FormatKey;
  selectedId: string | null;
  onSelect: (id: string | null) => void;
  onUpdateLayer: (id: string, patch: Partial<Layer>) => void;
  /** Max editor canvas width in px; height derives from format aspect. */
  maxWidthPx?: number;
};

export default function BannerCanvas({
  scene,
  format,
  selectedId,
  onSelect,
  onUpdateLayer,
  maxWidthPx = 640,
}: CanvasProps) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLDivElement | null>(null);
  const [wrapW, setWrapW] = useState(0);

  const dims = FORMAT_BAKE_DIMS[format];
  const aspect = dims.w / dims.h;

  const editorW = Math.min(maxWidthPx, wrapW || maxWidthPx);
  const editorH = editorW / aspect;

  useEffect(() => {
    if (!wrapRef.current) return;
    const el = wrapRef.current;
    const ro = new ResizeObserver(() => {
      setWrapW(el.clientWidth);
    });
    ro.observe(el);
    setWrapW(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={wrapRef}
      className="w-full flex items-center justify-center p-4"
      onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}
    >
      <div
        ref={canvasRef}
        className="relative shadow-2xl ring-1 ring-black/40 banner-canvas-root"
        style={{ width: editorW, height: editorH, overflow: 'hidden', touchAction: 'none' }}
        onPointerDown={(e) => { if (e.target === e.currentTarget) onSelect(null); }}
      >
        <BackgroundLayer bg={scene.background} />
        {scene.layers.map((layer) => (
          <LayerView
            key={layer.id}
            layer={layer}
            selected={layer.id === selectedId}
            onSelect={() => onSelect(layer.id)}
            onChange={(patch) => onUpdateLayer(layer.id, patch)}
            canvasRef={canvasRef}
            canvasW={editorW}
            canvasH={editorH}
          />
        ))}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Background                                                          */
/* ------------------------------------------------------------------ */

function BackgroundLayer({ bg }: { bg: Background }) {
  const [resolvedUrl, setResolvedUrl] = useState<string | null>(null);

  useEffect(() => {
    if (bg.kind === 'color') { setResolvedUrl(null); return; }
    if (bg.kind === 'frame') {
      const f = frameById(bg.frameId);
      setResolvedUrl(f ? f.assetUrl : null);
      return;
    }
    // image
    const ref = bg.src;
    if (ref.kind === 'dataUrl' || ref.kind === 'objectUrl') {
      setResolvedUrl(ref.value);
    } else if (ref.kind === 'frame') {
      const f = frameById(ref.frameId);
      setResolvedUrl(f ? f.assetUrl : null);
    }
  }, [bg]);

  if (bg.kind === 'color') {
    return <div className="absolute inset-0" style={{ backgroundColor: bg.value }} />;
  }

  const style: React.CSSProperties = {
    backgroundColor: '#000',
    backgroundImage: resolvedUrl ? `url(${JSON.stringify(resolvedUrl)})` : undefined,
    backgroundSize: 'cover',
    backgroundPosition: 'center',
    backgroundRepeat: 'no-repeat',
    filter: bg.kind === 'image' ? cssFilter(bg.filter) : undefined,
  };
  return <div className="absolute inset-0" style={style} />;
}

/* ------------------------------------------------------------------ */
/* Layer                                                               */
/* ------------------------------------------------------------------ */

type LayerViewProps = {
  layer: Layer;
  selected: boolean;
  onSelect: () => void;
  onChange: (patch: Partial<Layer>) => void;
  canvasRef: React.RefObject<HTMLDivElement | null>;
  canvasW: number;
  canvasH: number;
};

function LayerView({ layer, selected, onSelect, onChange, canvasRef, canvasW, canvasH }: LayerViewProps) {
  const bx = layer.box.x * canvasW;
  const by = layer.box.y * canvasH;
  const bw = layer.box.w * canvasW;
  const bh = layer.box.h * canvasH;

  const beginMove = (e: React.PointerEvent) => {
    if (layer.locked) return;
    e.stopPropagation();
    onSelect();
    const start = { x: e.clientX, y: e.clientY, box: { ...layer.box } };
    const onMove = (pe: PointerEvent) => {
      const dx = (pe.clientX - start.x) / canvasW;
      const dy = (pe.clientY - start.y) / canvasH;
      onChange({
        box: {
          x: clamp(start.box.x + dx, -start.box.w + 0.02, 1 - 0.02),
          y: clamp(start.box.y + dy, -start.box.h + 0.02, 1 - 0.02),
          w: start.box.w,
          h: start.box.h,
        },
      });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const beginResize = (handle: Handle, e: React.PointerEvent) => {
    if (layer.locked) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    const start = { x: e.clientX, y: e.clientY, box: { ...layer.box } };
    const onMove = (pe: PointerEvent) => {
      const dx = (pe.clientX - start.x) / canvasW;
      const dy = (pe.clientY - start.y) / canvasH;
      onChange({ box: resizeBox(start.box, handle, dx, dy) });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const beginRotate = (e: React.PointerEvent) => {
    if (layer.locked) return;
    e.stopPropagation();
    e.preventDefault();
    onSelect();
    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;
    const cx = canvasRect.left + (layer.box.x + layer.box.w / 2) * canvasW;
    const cy = canvasRect.top + (layer.box.y + layer.box.h / 2) * canvasH;
    const startAngle = Math.atan2(e.clientY - cy, e.clientX - cx);
    const startRot = layer.rotationDeg;
    const onMove = (pe: PointerEvent) => {
      const a = Math.atan2(pe.clientY - cy, pe.clientX - cx);
      const deltaDeg = ((a - startAngle) * 180) / Math.PI;
      onChange({ rotationDeg: startRot + deltaDeg });
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  };

  const isText = layer.kind === 'text' || layer.kind === 'price';

  return (
    <div
      className="absolute"
      style={{
        left: bx,
        top: by,
        width: bw,
        height: bh,
        transform: `rotate(${layer.rotationDeg}deg)`,
        transformOrigin: 'center center',
        opacity: layer.visible ? layer.opacity : 0.2,
        cursor: layer.locked ? 'not-allowed' : 'move',
        outline: selected ? '2px solid #38BDF8' : 'none',
        outlineOffset: '-1px',
      }}
      onPointerDown={beginMove}
      onClick={(e) => { e.stopPropagation(); onSelect(); }}
    >
      {layer.kind === 'image' && <ImageLayerBody layer={layer} />}
      {isText && (
        <TextLayerBody
          layer={layer as Extract<Layer, { kind: 'text' | 'price' }>}
          canvasW={canvasW}
          onTextChange={(text) => onChange({ text } as Partial<Layer>)}
        />
      )}
      {layer.kind === 'shape' && (
        <ShapeLayerBody layer={layer} w={bw} h={bh} canvasW={canvasW} />
      )}

      {selected && !layer.locked && (
        <SelectionAdornments onHandleDown={beginResize} onRotateDown={beginRotate} />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Layer bodies                                                        */
/* ------------------------------------------------------------------ */

function ImageLayerBody({ layer }: { layer: Extract<Layer, { kind: 'image' }> }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (layer.src.kind === 'dataUrl' || layer.src.kind === 'objectUrl') {
      setUrl(layer.src.value);
    } else if (layer.src.kind === 'frame') {
      const f = frameById(layer.src.frameId);
      setUrl(f ? f.assetUrl : null);
    }
  }, [layer.src]);
  if (!url) {
    return (
      <div className="w-full h-full grid place-items-center text-xs text-white/50 bg-black/30">
        Image missing
      </div>
    );
  }
  const scaleX = 1 / layer.crop.w;
  const scaleY = 1 / layer.crop.h;
  return (
    <div
      className="w-full h-full"
      style={{
        backgroundImage: `url(${JSON.stringify(url)})`,
        backgroundSize: `${scaleX * 100}% ${scaleY * 100}%`,
        backgroundPosition: `${(-layer.crop.x / layer.crop.w) * 100}% ${(-layer.crop.y / layer.crop.h) * 100}%`,
        backgroundRepeat: 'no-repeat',
        filter: cssFilter(layer.filter),
      }}
    />
  );
}

function TextLayerBody({
  layer,
  canvasW,
  onTextChange,
}: {
  layer: Extract<Layer, { kind: 'text' | 'price' }>;
  canvasW: number;
  onTextChange: (text: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const spanRef = useRef<HTMLDivElement | null>(null);
  const scale = canvasW / 1920;
  const fontSize = layer.fontSizePx * scale;
  return (
    <div
      className="w-full h-full flex items-center"
      style={{
        backgroundColor: layer.backgroundColor ?? undefined,
        justifyContent:
          layer.alignment === 'left' ? 'flex-start' :
          layer.alignment === 'right' ? 'flex-end' : 'center',
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        setEditing(true);
        setTimeout(() => {
          const el = spanRef.current;
          if (el) {
            el.focus();
            const sel = window.getSelection();
            const range = document.createRange();
            range.selectNodeContents(el);
            sel?.removeAllRanges();
            sel?.addRange(range);
          }
        }, 0);
      }}
    >
      <div
        ref={spanRef}
        contentEditable={editing}
        suppressContentEditableWarning
        onBlur={(e) => {
          setEditing(false);
          onTextChange(e.currentTarget.innerText);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            (e.currentTarget as HTMLDivElement).blur();
          }
        }}
        style={{
          fontFamily: layer.fontFamily,
          fontWeight: layer.fontWeight,
          color: layer.color,
          fontSize,
          textAlign: layer.alignment,
          letterSpacing: `${layer.letterSpacing}em`,
          lineHeight: layer.lineHeight,
          outline: 'none',
          width: '100%',
          whiteSpace: 'pre-wrap',
          pointerEvents: editing ? 'auto' : 'none',
          userSelect: editing ? 'text' : 'none',
        }}
      >
        {layer.text}
      </div>
    </div>
  );
}

function ShapeLayerBody({
  layer,
  w,
  h,
  canvasW,
}: {
  layer: Extract<Layer, { kind: 'shape' }>;
  w: number;
  h: number;
  canvasW: number;
}) {
  const scale = canvasW / 1920;
  const stroke = layer.strokeWidth * scale;
  const borderStyle = layer.stroke
    ? `${Math.max(1, stroke)}px solid ${layer.stroke}`
    : undefined;
  if (layer.shape === 'rect') {
    return (
      <div
        className="w-full h-full"
        style={{ background: layer.fill ?? 'transparent', border: borderStyle }}
      />
    );
  }
  if (layer.shape === 'rounded') {
    const r = Math.min(w / 2, h / 2, layer.cornerRadius * scale);
    return (
      <div
        className="w-full h-full"
        style={{
          background: layer.fill ?? 'transparent',
          border: borderStyle,
          borderRadius: r,
        }}
      />
    );
  }
  if (layer.shape === 'circle') {
    return (
      <div
        className="w-full h-full"
        style={{
          background: layer.fill ?? 'transparent',
          border: borderStyle,
          borderRadius: '50%',
        }}
      />
    );
  }
  if (layer.shape === 'line') {
    const thick = Math.max(2, (layer.strokeWidth || h) * scale);
    return (
      <div
        className="w-full"
        style={{
          height: thick,
          background: layer.stroke ?? layer.fill ?? '#ffffff',
          marginTop: Math.max(0, h / 2 - thick / 2),
        }}
      />
    );
  }
  if (layer.shape === 'triangle') {
    return (
      <svg width="100%" height="100%" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        <polygon
          points={`${w / 2},0 ${w},${h} 0,${h}`}
          fill={layer.fill ?? 'transparent'}
          stroke={layer.stroke ?? undefined}
          strokeWidth={layer.stroke ? stroke : 0}
        />
      </svg>
    );
  }
  return null;
}

/* ------------------------------------------------------------------ */
/* Selection handles                                                   */
/* ------------------------------------------------------------------ */

type Handle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

function SelectionAdornments({
  onHandleDown,
  onRotateDown,
}: {
  onHandleDown: (h: Handle, e: React.PointerEvent) => void;
  onRotateDown: (e: React.PointerEvent) => void;
}) {
  // Detect coarse pointers (touch) at render time and enlarge targets.
  // Falls back to mouse-size on SSR / fine pointers.
  const coarse =
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(pointer: coarse)').matches
      : false;
  const sz = coarse ? 24 : 12;
  const half = sz / 2;
  const base: React.CSSProperties = {
    position: 'absolute',
    width: sz,
    height: sz,
    background: '#38BDF8',
    border: '2px solid #ffffff',
    borderRadius: 3,
    zIndex: 10,
    touchAction: 'none',
  };
  const h = (pos: Handle, pstyle: React.CSSProperties): React.ReactNode => (
    <div
      key={pos}
      onPointerDown={(e) => onHandleDown(pos, e)}
      style={{ ...base, ...pstyle, cursor: cursorFor(pos) }}
    />
  );
  const rotSz = coarse ? 32 : 18;
  const rotHalf = rotSz / 2;
  const stemLen = coarse ? 20 : 14;
  return (
    <>
      {h('nw', { left: -half, top: -half })}
      {h('n',  { left: `calc(50% - ${half}px)`, top: -half })}
      {h('ne', { right: -half, top: -half })}
      {h('e',  { right: -half, top: `calc(50% - ${half}px)` })}
      {h('se', { right: -half, bottom: -half })}
      {h('s',  { left: `calc(50% - ${half}px)`, bottom: -half })}
      {h('sw', { left: -half, bottom: -half })}
      {h('w',  { left: -half, top: `calc(50% - ${half}px)` })}
      <div
        onPointerDown={(e) => onRotateDown(e)}
        style={{
          position: 'absolute',
          top: -(rotSz + stemLen),
          left: `calc(50% - ${rotHalf}px)`,
          width: rotSz,
          height: rotSz,
          borderRadius: rotHalf,
          background: '#38BDF8',
          border: '2px solid #ffffff',
          cursor: 'grab',
          zIndex: 10,
          touchAction: 'none',
        }}
        title="Rotate"
        aria-label="Rotate"
      />
      <div
        style={{
          position: 'absolute',
          top: -stemLen,
          left: '50%',
          width: 1,
          height: stemLen,
          background: '#38BDF8',
        }}
      />
    </>
  );
}

function cursorFor(h: Handle): string {
  switch (h) {
    case 'nw': case 'se': return 'nwse-resize';
    case 'ne': case 'sw': return 'nesw-resize';
    case 'n':  case 's':  return 'ns-resize';
    case 'e':  case 'w':  return 'ew-resize';
  }
}

/* ------------------------------------------------------------------ */
/* Resize math                                                         */
/* ------------------------------------------------------------------ */

function resizeBox(start: Layer['box'], handle: Handle, dx: number, dy: number): Layer['box'] {
  let { x, y, w, h } = start;
  if (handle.includes('e')) w = Math.max(0.02, start.w + dx);
  if (handle.includes('s')) h = Math.max(0.02, start.h + dy);
  if (handle.includes('w')) {
    const nw = Math.max(0.02, start.w - dx);
    x = start.x + (start.w - nw);
    w = nw;
  }
  if (handle.includes('n')) {
    const nh = Math.max(0.02, start.h - dy);
    y = start.y + (start.h - nh);
    h = nh;
  }
  return { x, y, w, h };
}
