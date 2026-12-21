'use client';

/**
 * StatusCreator — real, wired creator sheet for the NEX Status feature.
 *
 * Owner directive 2026-12-20 BUILD AUTHORISATION expanded this
 * component from the text-only Batch 2 skeleton into a mobile-first
 * image editor. Scope of this revision:
 *
 *   TEXT MODE (unchanged from Batch 2):
 *     - 8-swatch background picker, 2200-char caption, optional single
 *       text overlay. Still uses the existing PALETTE + submit path so
 *       every Batch-2 test continues to pass.
 *
 *   PHOTO MODE (new, Batch 3):
 *     - User picks an image (file input, no camera access yet — camera
 *       is `capture=environment` supported but gated on real-device
 *       testing).
 *     - 9:16 live preview with pan (drag the photo) + zoom (slider) +
 *       90° rotate.
 *     - 5 CSS filter presets (Original / Warm / Cool / Night / Mono)
 *       with three fine sliders on top (brightness / contrast /
 *       saturation). Preview uses CSS `filter:`; publish bakes the
 *       SAME filter string into a canvas so WYSIWYG is literal.
 *     - Multi-overlay authoring: tap "Text" or "Sticker" to add; drag
 *       to position; pinch/slider to scale; corner handle to rotate.
 *     - Freehand drawing with 6 colours + 3 stroke widths + undo +
 *       clear. Baked at publish time into the final JPEG.
 *     - On publish, the whole composition is baked to a 1080×1920 JPEG
 *       (`src/lib/status/compose.ts`), size-capped, POSTed as a data
 *       URL (transitional — see storage gate note below).
 *
 *   VIDEO MODE (new, Batch 3 editor only):
 *     - File picker + HTMLVideoElement preview + trim markers capped at
 *       15 s. Publish is intentionally gated until the Supabase Storage
 *       binding is cleared; the UI shows the exact pending approval so
 *       the owner (not Claude) chooses when to unlock it. The editor
 *       itself is fully functional so verification can proceed in
 *       parallel.
 *
 *   STORAGE GATE (owner directive §9, §12):
 *     - This revision does NOT introduce a Supabase project, migration
 *       or third-party service. Image publish writes the composed JPEG
 *       as a data URL into the existing dev-store transitional path
 *       (store.json). A 400KB server-side cap keeps store.json
 *       bounded — anything above falls back to an in-editor banner
 *       asking the user to simplify, surfacing the exact `code` the
 *       server returned so Claude B can audit the rejection path.
 *
 *   GOVERNANCE INVARIANTS PRESERVED:
 *     - `usePreviewMode().preview === true` → all writes refuse with
 *       `preview_mode_blocked`; no fetch escapes the guard.
 *     - Audience picker behaviour unchanged; server-side accepted-
 *       contact validation unchanged; 24h expiry unchanged.
 *     - Music: no field, no picker (sealed exclusion).
 *     - Cross-user contribution: no UI entry (sealed exclusion).
 */

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import dynamic from 'next/dynamic';
import { usePreviewMode } from '@/lib/preview-mode';
import { createStatus, type CreateStatusInput } from '@/lib/status/client';
import type { Status } from '@/lib/types';
import { StatusAudiencePicker } from './StatusAudiencePicker';
import { StatusFramesPanel } from './StatusFrames';

/**
 * Banner Studio is lazy-loaded so the ~10-file Banner module graph
 * (canvas / inspector / layers / toolbar / sidebar / formats /
 * templates-modal / projects-modal / publish-modal) is NOT parsed
 * when the user just opens the + picker. Only fetched when the user
 * taps the Banner card. Keeps the picker mount cheap. ssr:false is
 * safe because StatusCreator is already a client component.
 */
const BannerStudio = dynamic(() => import('./banner/BannerStudio'), {
  ssr: false,
  loading: () => (
    <div className="h-full w-full grid place-items-center bg-neutral-950 text-white/60 text-sm">
      Loading Banner Studio…
    </div>
  ),
});
// Banner template selector — the 4-banner picker shown between the
// mode picker and the editor (owner direction 2026-12-21: "when user
// select banner it will divert").
//
// Owner feedback 2026-12-21: the "+" → menu page open was perceived as
// too slow. Root cause: this was previously lazy-loaded via
// `next/dynamic`, so the first "+" press triggered a dev-mode chunk
// fetch before the 4-card menu could render. StatusCreator's initial
// mode is `'banner-templates'`, so this selector mounts on every +
// press — lazy-loading penalises the hot path. Switched to a direct
// eager import; the menu renders synchronously with the Creator root.
// BannerStudio above stays lazy because it is only mounted AFTER the
// user taps the Banner tile.
import BannerTemplateSelector from './banner/BannerTemplateSelector';
import type { BannerProject } from '@/lib/status/banner/project';
import { frameById } from '@/lib/status/frames';
import { buildFrameInsideMask } from '@/lib/status/frame-mask';
import {
  STATUS_STICKERS,
  StickerGlyph,
  stickerSrc,
} from './StatusStickers';
import {
  bakeStatusImage,
  cssFilter,
  DEFAULT_DISPLAY_MODE,
  DEFAULT_FILTER,
  DEFAULT_TRANSFORM,
  loadImage,
  type DisplayMode,
  type DrawStroke,
  type FilterPreset,
  type FilterSpec,
  type ImageTransform,
  type OverlaySpec,
} from '@/lib/status/compose';

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const TEXT_PALETTE = [
  '#0a0a1a',
  '#1f2937',
  '#1e3a8a',
  '#065f46',
  '#7c2d12',
  '#9d174d',
  '#4c1d95',
  '#374151',
] as const;

const TEXT_OVERLAY_COLORS = [
  '#ffffff',
  '#1F2430',
  '#FF7200',
  '#FF4D7E',
  '#10B981',
  '#38BDF8',
  '#F5C842',
  '#8B5CF6',
] as const;

const TEXT_FONT_FAMILIES = [
  { id: 'system-ui', label: 'Sans', css: 'system-ui, -apple-system, Segoe UI, Roboto, sans-serif' },
  { id: 'serif', label: 'Serif', css: 'Georgia, Cambria, Times New Roman, serif' },
  { id: 'mono', label: 'Mono', css: 'ui-monospace, SFMono-Regular, Menlo, monospace' },
] as const;

const DRAW_COLORS = ['#ffffff', '#1F2430', '#FF7200', '#FF4D7E', '#10B981', '#38BDF8'] as const;
const DRAW_WIDTHS = [3, 6, 10] as const;

const FILTER_PRESETS: { id: FilterPreset; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'warm',     label: 'Warm' },
  { id: 'cool',     label: 'Cool' },
  { id: 'night',    label: 'Night' },
  { id: 'mono',     label: 'Mono' },
];

const MAX_OVERLAYS = 20;        // matches server cap
const VIDEO_MAX_MS = 15_000;    // owner directive §3

/* ---------- Source-media caps (crash/freeze prevention, 2026-12-20) ---
 *
 * The editor accepts user-picked images/videos directly via <input
 * type=file>. Without caps a user can pick a 50MP RAW-converted JPEG
 * or a 2GB phone capture and either (a) crash the tab on decode or
 * (b) wedge the UI for seconds while the browser decodes.
 *
 * Caps are chosen conservatively so a typical phone photo (6–12MP at
 * 2–4MB) passes with room to spare. Numbers we enforce:
 *
 *   - IMAGE raw file: 25MB (modern phone HEIC-converted JPEGs land at
 *     3–8MB; RAW-exports hit 20MB; above that is unusual and risks
 *     decode OOM on low-end devices).
 *   - IMAGE decoded pixels: 40 megapixels (≈ 6324×6324). Composed
 *     output is 1080×1920 = 2.07MP so 40MP is >19× overshoot — plenty
 *     for any reasonable source.
 *   - VIDEO raw file: 200MB (a 15s H.264 1080p ≈ 10–30MB; 200MB
 *     covers over-ambitious captures without opening the door to a
 *     multi-GB upload).
 *
 * Reject MIMEs that can't be drawn by canvas (image/svg+xml bypasses
 * the magic-byte path), and reject MIMEs the server will refuse so
 * the user gets a local-first error instead of a round-trip.
 */
const MAX_SOURCE_IMAGE_BYTES = 25 * 1024 * 1024;
const MAX_SOURCE_IMAGE_PIXELS = 40_000_000;
const MAX_SOURCE_VIDEO_BYTES = 200 * 1024 * 1024;
const BAKE_TIMEOUT_MS = 15_000;

const ACCEPTED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const ACCEPTED_VIDEO_MIMES_PREFIX = 'video/';

/* ------------------------------------------------------------------ */
/* Local overlay type (supersedes compose's OverlaySpec for state —    */
/* we augment with selection + draft text).                            */
/* ------------------------------------------------------------------ */

type UiOverlay =
  | {
      kind: 'text';
      id: string;
      text: string;
      x: number; y: number;
      scale: number;
      rotationDeg: number;
      layer: number;
      fontFamily: string;
      fontSizePx: number;
      color: string;
      backgroundColor: string | null;
    }
  | {
      kind: 'sticker';
      id: string;
      stickerId: string;
      x: number; y: number;
      scale: number;
      rotationDeg: number;
      layer: number;
    };

function uid(): string {
  return 'ov-' + Math.random().toString(36).slice(2, 10);
}

/* ------------------------------------------------------------------ */
/* Props                                                               */
/* ------------------------------------------------------------------ */

export type StatusCreatorProps = {
  onClose: () => void;
  onCreated?: (status: Status) => void;
};

// Phase 2 (2026-12-21): 'banner' added as 4th publishing mode. The
// mode routes to a BannerStudio stub only — no bake, no publish, no
// schema change. Full Banner Studio is a later phase.
// 2026-12-21: 'banner-templates' inserted between 'picker' and
// 'banner' so the Banner button diverts to a 4-image selector screen
// before the editor opens with the chosen banner loaded.
// 2026-12-21 (owner directive — "REPLACE THE BANNER FORMAT-SELECTION
// PAGE"): the creator now opens *directly* on 'banner-templates'. The
// prior 'picker' intermediate (Text/Photo/Video/Banner cards) is no
// longer the first screen. Mode `'picker'` + its branch below are
// retained so the code paths for T/P/V remain in place and can be
// re-wired in without a refactor if the owner later adds a separate
// Text/Photo/Video entry — current directive is scoped to the
// banner entry flow only.
type Mode = 'picker' | 'text' | 'image' | 'video' | 'banner-templates' | 'banner';
type ImageTool = 'transform' | 'filter' | 'frame' | 'text' | 'draw' | 'sticker';

export default function StatusCreator({ onClose, onCreated }: StatusCreatorProps) {
  const { preview } = usePreviewMode();

  /* ---------- mode + audience + caption (shared) ---------- */
  // Owner directive 2026-12-21: entry = banner library, not picker.
  const [mode, setMode] = useState<Mode>('banner-templates');
  // Project pre-populated by the Banner template selector; null when
  // the user hasn't picked a template yet (the editor then opens
  // with a fresh blank project, same as the pre-2026-12-21 flow).
  const [bannerInitialProject, setBannerInitialProject] = useState<BannerProject | null>(null);
  const [audience, setAudience] = useState<'private' | 'contacts' | 'selected'>('contacts');
  const [audienceUserIds, setAudienceUserIds] = useState<string[]>([]);
  const [caption, setCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ code: string; status: number } | null>(null);

  /* ---------- text mode ---------- */
  const [textBg, setTextBg] = useState<string>(TEXT_PALETTE[0]!);
  const [overlayOn, setOverlayOn] = useState(false);
  const [overlayText, setOverlayText] = useState('');

  /* ---------- image mode ---------- */
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [transform, setTransform] = useState<ImageTransform>({ ...DEFAULT_TRANSFORM });
  // Owner directive 2026-12-20: three display modes + per-mode
  // transform memory. Switching Fit→Fill→Fit must preserve the
  // user's previous crop in each mode. We keep a ref map of the
  // last-seen transform per mode and swap it in on switch.
  const [displayMode, setDisplayMode] = useState<DisplayMode>(DEFAULT_DISPLAY_MODE);
  const transformsByModeRef = useRef<Record<DisplayMode, ImageTransform>>({
    fill: { ...DEFAULT_TRANSFORM },
    fit: { ...DEFAULT_TRANSFORM },
    original: { ...DEFAULT_TRANSFORM },
  });
  const [filter, setFilter] = useState<FilterSpec>({ ...DEFAULT_FILTER });
  const [overlays, setOverlays] = useState<UiOverlay[]>([]);
  const [strokes, setStrokes] = useState<DrawStroke[]>([]);
  const [imageTool, setImageTool] = useState<ImageTool>('transform');
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  // Frame library state. frameId is the user's chosen frame
  // (serialisable); frameImage is the decoded HTMLImageElement the
  // bake needs. We decode on APPLY (not on hover) so idle users
  // don't trigger 9 decodes just browsing the gallery.
  const [frameId, setFrameId] = useState<string | null>(null);
  const [frameImage, setFrameImage] = useState<HTMLImageElement | null>(null);
  const [frameLoading, setFrameLoading] = useState(false);
  // Pre-computed PNG data URL of the frame's outer silhouette mask.
  // Driven by the same applyFrame flow so it stays in sync with
  // frameImage. Consumed by the preview layer (CSS mask-image) to
  // clip the user photo to inside the frame's silhouette — mirrors
  // the destination-in clip compose.ts performs in the bake.
  const [frameMaskUrl, setFrameMaskUrl] = useState<string | null>(null);
  const [drawColor, setDrawColor] = useState<string>(DRAW_COLORS[0]!);
  const [drawWidth, setDrawWidth] = useState<number>(DRAW_WIDTHS[1]!);

  /* ---------- video mode ---------- */
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoDuration, setVideoDuration] = useState<number | null>(null);
  const [trimStart, setTrimStart] = useState<number>(0);
  const [trimEnd, setTrimEnd] = useState<number>(0);

  /* ---------- derived ---------- */
  const audienceOk = audience !== 'selected' || audienceUserIds.length > 0;

  /* ---------- object URL cleanup ---------- */
  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [imageUrl, videoUrl]);

  /* ---------- Image loading ---------- */
  const onPickImage = useCallback(async (file: File) => {
    // Preflight the file before we spend memory decoding it. These
    // caps are documented up-top; the checks run in cheap-first order
    // (type → size → decode → megapixels).
    if (file.type && !ACCEPTED_IMAGE_MIMES.has(file.type)) {
      setErr({ code: 'image_type_unsupported', status: 0 });
      return;
    }
    if (file.size > MAX_SOURCE_IMAGE_BYTES) {
      setErr({ code: 'image_file_too_large', status: 0 });
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      // Megapixel cap — a 50MP source will decode successfully on
      // desktop but OOM mid-bake on low-end mobile. Reject early.
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) {
        URL.revokeObjectURL(url);
        setErr({ code: 'image_load_failed', status: 0 });
        return;
      }
      if (w * h > MAX_SOURCE_IMAGE_PIXELS) {
        URL.revokeObjectURL(url);
        setErr({ code: 'image_dimensions_too_large', status: 0 });
        return;
      }
      // Replacing an existing picked image — revoke the old URL so we
      // don't leak the previous blob while the editor is open.
      setImageUrl((prev) => {
        if (prev && prev !== url) URL.revokeObjectURL(prev);
        return url;
      });
      setImage(img);
      setTransform({ ...DEFAULT_TRANSFORM });
      // New image — clear per-mode transform memory so a stale crop
      // from a previous photo doesn't leak into this one.
      transformsByModeRef.current = {
        fill: { ...DEFAULT_TRANSFORM },
        fit: { ...DEFAULT_TRANSFORM },
        original: { ...DEFAULT_TRANSFORM },
      };
      setDisplayMode(DEFAULT_DISPLAY_MODE);
      setFilter({ ...DEFAULT_FILTER });
      setOverlays([]);
      setStrokes([]);
      setImageTool('transform');
      setSelectedOverlayId(null);
      // New image — clear any previously-chosen frame. The user
      // should actively choose a frame for THIS photo, not inherit
      // a frame that was fitting a different composition.
      setFrameId(null);
      setFrameImage(null);
      setMode('image');
    } catch {
      URL.revokeObjectURL(url);
      setErr({ code: 'image_load_failed', status: 0 });
    }
  }, []);

  /* ---------- Video loading ---------- */
  const onPickVideo = useCallback((file: File) => {
    // Preflight checks mirror the image path (type → size). Duration
    // is validated on `loadedmetadata` inside VideoModeBody because
    // we can't read it without decoding a bit.
    if (file.type && !file.type.startsWith(ACCEPTED_VIDEO_MIMES_PREFIX)) {
      setErr({ code: 'video_type_unsupported', status: 0 });
      return;
    }
    if (file.size > MAX_SOURCE_VIDEO_BYTES) {
      setErr({ code: 'video_file_too_large', status: 0 });
      return;
    }
    const url = URL.createObjectURL(file);
    setVideoUrl((prev) => {
      if (prev && prev !== url) URL.revokeObjectURL(prev);
      return url;
    });
    setMode('video');
    setVideoDuration(null);
    setTrimStart(0);
    setTrimEnd(0);
  }, []);

  /* ---------- Add overlays ---------- */
  const addTextOverlay = useCallback(() => {
    if (overlays.length >= MAX_OVERLAYS) {
      setErr({ code: 'too_many_overlays', status: 0 });
      return;
    }
    const nextLayer = overlays.reduce((m, o) => Math.max(m, o.layer), 0) + 1;
    const id = uid();
    setOverlays((xs) => [
      ...xs,
      {
        kind: 'text',
        id,
        text: 'Tap to edit',
        x: 0.5,
        y: 0.45,
        scale: 1,
        rotationDeg: 0,
        layer: nextLayer,
        fontFamily: 'system-ui',
        fontSizePx: 28,
        color: '#ffffff',
        backgroundColor: null,
      },
    ]);
    setSelectedOverlayId(id);
    setImageTool('text');
  }, [overlays]);

  const addSticker = useCallback(
    (stickerId: string) => {
      if (overlays.length >= MAX_OVERLAYS) {
        setErr({ code: 'too_many_overlays', status: 0 });
        return;
      }
      const nextLayer = overlays.reduce((m, o) => Math.max(m, o.layer), 0) + 1;
      const id = uid();
      setOverlays((xs) => [
        ...xs,
        {
          kind: 'sticker',
          id,
          stickerId,
          x: 0.5,
          y: 0.5,
          scale: 1,
          rotationDeg: 0,
          layer: nextLayer,
        },
      ]);
      setSelectedOverlayId(id);
    },
    [overlays],
  );

  const updateOverlay = useCallback(
    (id: string, patch: Partial<UiOverlay>) => {
      setOverlays((xs) =>
        xs.map((o) => (o.id === id ? ({ ...o, ...patch } as UiOverlay) : o)),
      );
    },
    [],
  );

  const deleteOverlay = useCallback((id: string) => {
    setOverlays((xs) => xs.filter((o) => o.id !== id));
    setSelectedOverlayId((cur) => (cur === id ? null : cur));
  }, []);

  /* ---------- Draw state ---------- */
  const undoStroke = useCallback(() => {
    setStrokes((xs) => xs.slice(0, -1));
  }, []);
  const clearStrokes = useCallback(() => setStrokes([]), []);

  /* ---------- Display-mode switching ----------
   *
   * Owner directive 2026-12-20 recommendation: "save the user's
   * framing while they edit, so if they change from Fit to Fill
   * and back, their previous crop isn't lost."
   *
   * We stash the current `transform` into the ref under the OLD
   * mode, then load the transform for the NEW mode from the ref
   * (which was either seeded from DEFAULT_TRANSFORM when the image
   * was picked, or carries whatever the user last did in that mode).
   */
  const switchDisplayMode = useCallback(
    (next: DisplayMode) => {
      if (next === displayMode) return;
      transformsByModeRef.current[displayMode] = transform;
      setTransform(transformsByModeRef.current[next]);
      setDisplayMode(next);
    },
    [displayMode, transform],
  );

  const resetFraming = useCallback(() => {
    // Reset applies to the CURRENT mode only. Other modes keep
    // whatever the user did there — matches the "preserve per-mode
    // framing" recommendation.
    transformsByModeRef.current[displayMode] = { ...DEFAULT_TRANSFORM };
    setTransform({ ...DEFAULT_TRANSFORM });
  }, [displayMode]);

  /* ---------- Frame apply / clear ---------- */
  const applyFrame = useCallback(async (nextId: string | null) => {
    if (nextId === null) {
      setFrameId(null);
      setFrameImage(null);
      setFrameMaskUrl(null);
      return;
    }
    const frame = frameById(nextId);
    if (!frame) {
      // Unknown id — silently fall back to no-frame. Caller UI
      // never surfaces a frame that isn't in the registry so this
      // branch is defensive.
      setFrameId(null);
      setFrameImage(null);
      setFrameMaskUrl(null);
      return;
    }
    setFrameLoading(true);
    try {
      const img = await loadImage(frame.assetUrl);
      // Precompute the outer-silhouette mask once per frame load so
      // the preview CSS mask-image is ready before the user sees
      // the image under the frame. Rasterised at the frame's native
      // size (941×1672 for shipped artwork) — CSS stretches it to
      // 100%/100% in the preview container, which matches the
      // cover-scale used by the bake.
      const maskCanvas = buildFrameInsideMask(
        img,
        img.naturalWidth || img.width,
        img.naturalHeight || img.height,
      );
      const maskUrl = maskCanvas.toDataURL('image/png');
      setFrameId(nextId);
      setFrameImage(img);
      setFrameMaskUrl(maskUrl);
    } catch {
      // Keep the previous frame in place and surface an error so
      // the user isn't left in a confusing "I clicked Use frame
      // and nothing happened" state.
      setErr({ code: 'frame_load_failed', status: 0 });
    } finally {
      setFrameLoading(false);
    }
  }, []);

  const clearFrame = useCallback(() => {
    setFrameId(null);
    setFrameImage(null);
    setFrameMaskUrl(null);
  }, []);

  /* ---------- Serialise to server overlays ---------- */
  const toServerOverlays = useCallback((): Status['overlays'] => {
    return overlays.map((o) => {
      if (o.kind === 'text') {
        return {
          id: o.id,
          kind: 'text',
          text: o.text,
          src: null,
          x: o.x,
          y: o.y,
          scale: o.scale,
          rotationDeg: o.rotationDeg,
          layer: o.layer,
          fontFamily: o.fontFamily,
          fontSizePx: o.fontSizePx,
          color: o.color,
          backgroundColor: o.backgroundColor,
          href: null,
        };
      }
      return {
        id: o.id,
        kind: 'sticker',
        text: null,
        src: stickerSrc(o.stickerId),
        x: o.x,
        y: o.y,
        scale: o.scale,
        rotationDeg: o.rotationDeg,
        layer: o.layer,
        fontFamily: null,
        fontSizePx: null,
        color: null,
        backgroundColor: null,
        href: null,
      };
    });
  }, [overlays]);

  /* ---------- Submit ---------- */
  async function onSubmit() {
    if (busy) return;
    if (preview) {
      setErr({ code: 'preview_mode_blocked', status: 0 });
      return;
    }
    setErr(null);
    setBusy(true);
    try {
      if (mode === 'text') {
        const result = await createStatus(buildTextInput(audience, audienceUserIds, textBg, caption, overlayOn, overlayText));
        if (!result.ok) {
          setErr({ code: result.code, status: result.status });
          return;
        }
        onCreated?.(result.data.status);
        onClose();
        return;
      }
      if (mode === 'image') {
        if (!image) {
          setErr({ code: 'no_image_picked', status: 0 });
          return;
        }
        // Bake composite to a 1080x1920 JPEG. Overlays included in the
        // bake → published pixels === preview pixels.
        //
        // Freeze protection: wrap the bake in a timeout. Canvas 2D
        // can't be aborted but we can stop waiting on it so the UI
        // remains responsive and the user sees a real error instead
        // of a stuck Post button.
        let baked;
        try {
          baked = await Promise.race([
            bakeStatusImage({
              image,
              transform,
              displayMode,
              frame: frameImage,
              filter,
              overlays: overlays.map(toComposeOverlay),
              strokes,
            }),
            new Promise<never>((_, reject) =>
              setTimeout(() => reject(new Error('bake_timeout')), BAKE_TIMEOUT_MS),
            ),
          ]);
        } catch (e) {
          const msg = e instanceof Error ? e.message : '';
          setErr({ code: msg === 'bake_timeout' ? 'image_bake_timeout' : 'image_bake_failed', status: 0 });
          return;
        }
        // Transitional: server accepts a data URL as media.src and
        // size-caps server-side. See compose.ts header for rationale.
        const input: CreateStatusInput = {
          audience,
          audienceUserIds: audience === 'selected' ? audienceUserIds : [],
          media: {
            kind: 'image',
            src: baked.dataUrl,
            mimeType: baked.mimeType,
            width: baked.width,
            height: baked.height,
            durationMs: null,
            backgroundColor: null,
          },
          caption: caption.trim() || null,
          // overlays in the server payload are the SEMANTIC overlays so
          // future viewer features (tappable mentions, link overlays)
          // know where they sit. The pixels are already baked; this is
          // metadata fidelity, not re-rendering.
          overlays: toServerOverlays(),
          link: null,
          contributionPolicy: 'nobody',
          contributionAllowlist: [],
        };
        const result = await createStatus(input);
        if (!result.ok) {
          setErr({ code: result.code, status: result.status });
          return;
        }
        onCreated?.(result.data.status);
        onClose();
        return;
      }
      if (mode === 'video') {
        // Publish deliberately gated — see storage gate note at top.
        setErr({ code: 'video_publish_pending_storage_approval', status: 0 });
        return;
      }
    } finally {
      setBusy(false);
    }
  }

  /* ---------- Can submit? ---------- */
  const canSubmit = (() => {
    if (busy) return false;
    if (!audienceOk) return false;
    if (mode === 'text') {
      return caption.trim().length > 0 || (overlayOn && overlayText.trim().length > 0);
    }
    if (mode === 'image') return image !== null;
    if (mode === 'video') return false; // gated
    return false;
  })();

  /* ---------- Shared chrome ---------- */
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create status"
      className={`${preview ? 'absolute' : 'fixed'} inset-0 z-50 flex flex-col bg-ink-900 text-white`}
      style={{
        paddingTop: 'env(safe-area-inset-top)',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {/* Header — hidden on banner-templates mode (owner directive
          2026-12-21): the menu directory page is presented chrome-free,
          with no top bar and no title. BannerTemplateSelector provides
          its own minimal floating close affordance. */}
      {mode !== 'banner-templates' && (
      <div className="flex items-center justify-between px-4 pt-4 pb-3 shrink-0">
        <button
          type="button"
          onClick={onClose}
          className="w-9 h-9 grid place-items-center rounded-full hover:bg-white/10"
          aria-label="Cancel"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="6" y1="6" x2="18" y2="18" />
            <line x1="18" y1="6" x2="6" y2="18" />
          </svg>
        </button>
        <div className="font-semibold text-sm">
          {mode === 'picker' ? 'New Status' :
           mode === 'text'   ? 'Text Status' :
           mode === 'image'  ? 'Photo Status' :
           mode === 'video'  ? 'Video Status' :
                               'Banner Studio'}
        </div>
        {(mode === 'picker' || mode === 'banner') ? (
          <div className="w-9 h-9" aria-hidden="true" />
        ) : (
          <button
            type="button"
            onClick={onSubmit}
            disabled={!canSubmit}
            className="px-4 py-1.5 rounded-full bg-brand-500 text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed hover:bg-brand-600 transition"
          >
            {busy ? 'Posting…' : 'Post'}
          </button>
        )}
      </div>
      )}

      {/* Body — on banner-templates mode the menu must fit the
          available height exactly (owner: "page menu does not
          scrolling"), so scroll is disabled for that mode and the
          selector's four tiles size themselves with flex-1. */}
      <div className={`flex-1 min-h-0 ${mode === 'banner-templates' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
        {mode === 'picker' && (
          <ModePicker
            onPickText={() => setMode('text')}
            onPickImage={onPickImage}
            onPickVideo={onPickVideo}
            onPickBanner={() => setMode('banner-templates')}
          />
        )}

        {mode === 'banner-templates' && (
          // Owner directive 2026-12-21: the "Choose a banner" page is
          // the menu directory for the editor sections, not a
          // template picker. The four banner PNGs are visual labels
          // for Text / Photo / Video / Banner entries — each routes
          // to its respective editor.
          <BannerTemplateSelector
            onPickText={() => setMode('text')}
            onPickImage={onPickImage}
            onPickVideo={onPickVideo}
            onPickBanner={() => {
              // Banner entry opens BannerStudio with a blank project
              // (no template is pre-loaded — templates are no longer
              // part of this flow).
              setBannerInitialProject(null);
              setMode('banner');
            }}
            // The selector is the creator's root screen, so Back
            // closes the creator entirely.
            onBack={onClose}
          />
        )}

        {mode === 'banner' && (
          <BannerStudio
            initialProject={bannerInitialProject ?? undefined}
            onBack={() => {
              // Back from editor returns to the menu directory so
              // the user can pick a different editor section.
              setBannerInitialProject(null);
              setMode('banner-templates');
            }}
          />
        )}

        {mode === 'text' && (
          <TextModeBody
            bg={textBg}
            setBg={setTextBg}
            caption={caption}
            setCaption={setCaption}
            overlayOn={overlayOn}
            setOverlayOn={setOverlayOn}
            overlayText={overlayText}
            setOverlayText={setOverlayText}
          />
        )}

        {mode === 'image' && image && (
          <ImageModeBody
            image={image}
            transform={transform}
            setTransform={setTransform}
            displayMode={displayMode}
            switchDisplayMode={switchDisplayMode}
            resetFraming={resetFraming}
            filter={filter}
            setFilter={setFilter}
            overlays={overlays}
            setOverlays={setOverlays}
            strokes={strokes}
            setStrokes={setStrokes}
            activeTool={imageTool}
            setActiveTool={setImageTool}
            selectedOverlayId={selectedOverlayId}
            setSelectedOverlayId={setSelectedOverlayId}
            drawColor={drawColor}
            setDrawColor={setDrawColor}
            drawWidth={drawWidth}
            setDrawWidth={setDrawWidth}
            onAddText={addTextOverlay}
            onAddSticker={addSticker}
            onUpdateOverlay={updateOverlay}
            onDeleteOverlay={deleteOverlay}
            onUndoStroke={undoStroke}
            onClearStrokes={clearStrokes}
            frameId={frameId}
            frameImage={frameImage}
            frameMaskUrl={frameMaskUrl}
            frameLoading={frameLoading}
            onApplyFrame={applyFrame}
            onClearFrame={clearFrame}
          />
        )}

        {mode === 'video' && (
          <VideoModeBody
            videoUrl={videoUrl}
            duration={videoDuration}
            setDuration={(d) => {
              // Reject non-finite durations (Infinity for some live
              // captures; NaN for malformed files). Without this the
              // trim sliders compute Infinity/NaN bounds and the UI
              // wedges.
              if (!Number.isFinite(d) || d <= 0) {
                setErr({ code: 'video_duration_unreadable', status: 0 });
                return;
              }
              setVideoDuration(d);
              setTrimStart(0);
              setTrimEnd(Math.min(d, VIDEO_MAX_MS));
            }}
            trimStart={trimStart}
            trimEnd={trimEnd}
            setTrimStart={setTrimStart}
            setTrimEnd={setTrimEnd}
            onDecodeError={() => setErr({ code: 'video_decode_failed', status: 0 })}
          />
        )}

        {/* Shared footer controls (audience + caption + err) — hidden
            on the mode picker, on banner mode (banner is a Phase 2
            stub with no publish path yet), and on the banner-templates
            menu directory (owner directive 2026-12-21: the menu page
            must not show Audience / Private / Contacts / Selected /
            Caption controls — it is a navigation surface, not an
            editor). */}
        {mode !== 'picker' && mode !== 'banner' && mode !== 'banner-templates' && (
          <div className="px-4 pt-3 pb-4 space-y-4 border-t border-white/5 mt-2">
            {/* Audience */}
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Audience</label>
              <div className="flex gap-2">
                {(['private', 'contacts', 'selected'] as const).map((a) => (
                  <button
                    key={a}
                    type="button"
                    onClick={() => {
                      setAudience(a);
                      if (a !== 'selected') setAudienceUserIds([]);
                    }}
                    className={`flex-1 px-3 py-2 rounded-lg text-sm font-medium transition ${
                      audience === a
                        ? 'bg-brand-500 text-white'
                        : 'bg-white/10 text-white/80 hover:bg-white/20'
                    }`}
                  >
                    {a === 'private' ? 'Private' : a === 'contacts' ? 'Contacts' : 'Selected'}
                  </button>
                ))}
              </div>
              {audience === 'selected' && (
                <div className="mt-2">
                  <StatusAudiencePicker
                    selected={audienceUserIds}
                    onChange={setAudienceUserIds}
                  />
                  {audienceUserIds.length === 0 && (
                    <div className="text-[11px] text-white/50 mt-1.5">
                      Pick at least one contact to enable posting.
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Caption (shared across modes; short in image/video) */}
            <div>
              <label className="block text-xs text-white/60 mb-1.5">Caption (optional)</label>
              <textarea
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                maxLength={2200}
                rows={mode === 'text' ? 4 : 2}
                placeholder="Add a note…"
                className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
              />
              <div className="text-[10px] text-white/40 mt-1 text-right">
                {caption.length}/2200
              </div>
            </div>

            {/* Error surface */}
            {err && (
              <div
                role="alert"
                className="rounded-lg bg-red-500/15 border border-red-500/30 px-3 py-2 text-sm text-red-200"
              >
                <div className="font-semibold">Couldn&apos;t post</div>
                <div className="text-xs text-red-200/80 mt-0.5">
                  {errMessage(err.code, err.status)}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ================================================================= */
/* MODE PICKER                                                        */
/* ================================================================= */

function ModePicker({
  onPickText,
  onPickImage,
  onPickVideo,
  onPickBanner,
}: {
  onPickText: () => void;
  onPickImage: (file: File) => void | Promise<void>;
  onPickVideo: (file: File) => void;
  /**
   * Phase 2 (2026-12-21): fourth publishing format. Opens the
   * BannerStudio stub inside the same StatusCreator shell. No file
   * picker — banners are designed inside the app, not uploaded.
   */
  onPickBanner: () => void;
}) {
  const imageRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  return (
    <div className="px-6 pt-10 pb-8 space-y-4">
      <div className="text-center text-white/60 text-xs uppercase tracking-wide mb-4">
        Choose a format
      </div>

      <button
        type="button"
        onClick={onPickText}
        className="w-full rounded-2xl bg-gradient-to-br from-indigo-700 to-violet-700 p-6 flex items-center gap-4 hover:brightness-110 active:scale-[0.99] transition"
      >
        <PickerIcon kind="text" />
        <div className="text-left">
          <div className="font-semibold text-white">Text</div>
          <div className="text-xs text-white/70">A quick thought on a coloured card</div>
        </div>
      </button>

      <button
        type="button"
        onClick={() => imageRef.current?.click()}
        className="w-full rounded-2xl bg-gradient-to-br from-brand-500 to-pink-600 p-6 flex items-center gap-4 hover:brightness-110 active:scale-[0.99] transition"
      >
        <PickerIcon kind="image" />
        <div className="text-left">
          <div className="font-semibold text-white">Photo</div>
          <div className="text-xs text-white/80">Move, filter, draw, stickers</div>
        </div>
      </button>
      <input
        ref={imageRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) void onPickImage(f);
          e.currentTarget.value = '';
        }}
      />

      <button
        type="button"
        onClick={() => videoRef.current?.click()}
        className="w-full rounded-2xl bg-gradient-to-br from-emerald-600 to-sky-700 p-6 flex items-center gap-4 hover:brightness-110 active:scale-[0.99] transition"
      >
        <PickerIcon kind="video" />
        <div className="text-left">
          <div className="font-semibold text-white">Video</div>
          <div className="text-xs text-white/80">Trim up to 15 seconds</div>
          <div className="text-[10px] text-white/60 mt-1">
            Preview and trim only — posting coming soon
          </div>
        </div>
      </button>
      {/*
        `capture="environment"` tells mobile browsers to prefer the
        rear camera for live capture when the user taps this input.
        On desktop the attribute is ignored and the standard file
        picker opens. Users still get a "Choose file" option on
        mobile — `capture` is a hint, not a lock.
      */}
      <input
        ref={videoRef}
        type="file"
        accept="video/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const f = e.currentTarget.files?.[0];
          if (f) onPickVideo(f);
          e.currentTarget.value = '';
        }}
      />

      {/*
        Phase 2 (2026-12-21) — 4th format tile: Banner.
        Opens BannerStudio stub inside the same creator shell. The
        stub is not a finished Banner Studio; it exists to establish
        the mode entry point and the component boundary. Full canvas
        engine, templates, library consumption and bake pipeline are
        scheduled for later phases.
      */}
      <button
        type="button"
        onClick={onPickBanner}
        className="w-full rounded-2xl bg-gradient-to-br from-amber-600 to-rose-600 p-6 flex items-center gap-4 hover:brightness-110 active:scale-[0.99] transition"
      >
        <PickerIcon kind="banner" />
        <div className="text-left">
          <div className="font-semibold text-white">Banner</div>
          <div className="text-xs text-white/80">Design a graphic in the app</div>
          <div className="text-[10px] text-white/60 mt-1">
            Facebook, Instagram &amp; Status sizes
          </div>
        </div>
      </button>
    </div>
  );
}

function PickerIcon({ kind }: { kind: 'text' | 'image' | 'video' | 'banner' }) {
  if (kind === 'text') {
    return (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <path d="M5 7h14M5 12h14M5 17h9" />
      </svg>
    );
  }
  if (kind === 'image') {
    return (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <circle cx="9" cy="10" r="1.5" />
        <path d="M3 17l5-5 4 4 3-3 6 6" />
      </svg>
    );
  }
  if (kind === 'video') {
    return (
      <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="5" width="14" height="14" rx="2" />
        <path d="M17 10l4-2v8l-4-2z" />
      </svg>
    );
  }
  // banner — card-with-text-and-shapes glyph
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <path d="M7 10h10M7 14h6" />
      <circle cx="17" cy="14" r="1.5" />
    </svg>
  );
}

/* ================================================================= */
/* TEXT MODE                                                          */
/* ================================================================= */

function TextModeBody({
  bg,
  setBg,
  caption,
  setCaption,
  overlayOn,
  setOverlayOn,
  overlayText,
  setOverlayText,
}: {
  bg: string;
  setBg: (v: string) => void;
  caption: string;
  setCaption: (v: string) => void;
  overlayOn: boolean;
  setOverlayOn: (v: boolean) => void;
  overlayText: string;
  setOverlayText: (v: string) => void;
}) {
  return (
    <div className="px-4 pt-3">
      {/* Live preview */}
      <div className="mx-auto mb-3 rounded-xl overflow-hidden w-full max-w-[280px]" style={{ aspectRatio: '9 / 16' }}>
        <div
          className="w-full h-full relative flex items-center justify-center px-6 text-center"
          style={{ backgroundColor: bg }}
        >
          <p className="text-white text-lg font-semibold leading-snug whitespace-pre-wrap max-w-[90%]">
            {caption || (
              <span className="text-white/40 font-normal">Your caption appears here</span>
            )}
          </p>
          {overlayOn && overlayText.trim() && (
            <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
              <span className="text-white text-lg font-semibold">{overlayText}</span>
            </div>
          )}
        </div>
      </div>

      {/* Background swatches */}
      <div className="mb-4">
        <label className="block text-xs text-white/60 mb-1.5">Background</label>
        <div className="flex gap-2 flex-wrap">
          {TEXT_PALETTE.map((hex) => (
            <button
              key={hex}
              type="button"
              onClick={() => setBg(hex)}
              aria-label={`Background ${hex}`}
              className={`w-8 h-8 rounded-full border-2 transition ${
                bg === hex ? 'border-white' : 'border-white/20'
              }`}
              style={{ backgroundColor: hex }}
            />
          ))}
        </div>
      </div>

      {/* Overlay toggle */}
      <div className="mb-2">
        <label className="flex items-center justify-between mb-1.5">
          <span className="text-xs text-white/60">Text overlay (optional)</span>
          <button
            type="button"
            onClick={() => setOverlayOn(!overlayOn)}
            className={`w-10 h-6 rounded-full relative transition ${
              overlayOn ? 'bg-brand-500' : 'bg-white/20'
            }`}
            aria-pressed={overlayOn}
          >
            <span
              className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
                overlayOn ? 'left-4' : 'left-0.5'
              }`}
            />
          </button>
        </label>
        {overlayOn && (
          <input
            type="text"
            value={overlayText}
            onChange={(e) => setOverlayText(e.target.value)}
            maxLength={140}
            placeholder="e.g., Live now"
            className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:ring-2 focus:ring-brand-500/40 focus:border-brand-500"
          />
        )}
      </div>
    </div>
  );
}

/* ================================================================= */
/* IMAGE MODE                                                         */
/* ================================================================= */

type ImageBodyProps = {
  image: HTMLImageElement;
  transform: ImageTransform;
  setTransform: (t: ImageTransform) => void;
  displayMode: DisplayMode;
  switchDisplayMode: (m: DisplayMode) => void;
  resetFraming: () => void;
  filter: FilterSpec;
  setFilter: (f: FilterSpec) => void;
  overlays: UiOverlay[];
  setOverlays: (xs: UiOverlay[] | ((p: UiOverlay[]) => UiOverlay[])) => void;
  strokes: DrawStroke[];
  setStrokes: (xs: DrawStroke[] | ((p: DrawStroke[]) => DrawStroke[])) => void;
  activeTool: ImageTool;
  setActiveTool: (t: ImageTool) => void;
  selectedOverlayId: string | null;
  setSelectedOverlayId: (id: string | null) => void;
  drawColor: string;
  setDrawColor: (c: string) => void;
  drawWidth: number;
  setDrawWidth: (w: number) => void;
  onAddText: () => void;
  onAddSticker: (stickerId: string) => void;
  onUpdateOverlay: (id: string, patch: Partial<UiOverlay>) => void;
  onDeleteOverlay: (id: string) => void;
  onUndoStroke: () => void;
  onClearStrokes: () => void;
  /** Currently-applied frame id (null = no frame). */
  frameId: string | null;
  /** Decoded frame image for the preview compositing + bake. */
  frameImage: HTMLImageElement | null;
  /**
   * PNG data URL of the frame's outer-silhouette mask (opaque inside,
   * transparent outside). When present, the preview wraps the user
   * image + blur-backdrop in a CSS mask so pixels outside the frame's
   * silhouette are hidden and the black container shows through.
   * Owner directive 2026-12-20: "frame is last border and outside is
   * black color only if small corners or sides still not fully
   * covered with frame". Null = no frame applied, no masking.
   */
  frameMaskUrl: string | null;
  /** True while a frame is being fetched + decoded. */
  frameLoading: boolean;
  /** Parent handler that loads the asset and updates frameImage. */
  onApplyFrame: (id: string | null) => void;
  /** Parent handler that clears the active frame. */
  onClearFrame: () => void;
};

function ImageModeBody(p: ImageBodyProps) {
  const previewRef = useRef<HTMLDivElement>(null);
  const strokeCanvasRef = useRef<HTMLCanvasElement>(null);

  // Keep stroke canvas resized to preview box
  useEffect(() => {
    const canvas = strokeCanvasRef.current;
    const box = previewRef.current;
    if (!canvas || !box) return;
    const observer = new ResizeObserver(() => {
      const rect = box.getBoundingClientRect();
      canvas.width = rect.width * window.devicePixelRatio;
      canvas.height = rect.height * window.devicePixelRatio;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      redrawStrokes();
    });
    observer.observe(box);
    return () => observer.disconnect();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw strokes whenever list changes
  useEffect(() => { redrawStrokes(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [p.strokes]);

  function redrawStrokes() {
    const canvas = strokeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
    for (const s of p.strokes) {
      if (s.points.length < 2) continue;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      const rect = canvas.getBoundingClientRect();
      const first = s.points[0]!;
      ctx.moveTo(first.x * rect.width, first.y * rect.height);
      for (let i = 1; i < s.points.length; i++) {
        const pt = s.points[i]!;
        ctx.lineTo(pt.x * rect.width, pt.y * rect.height);
      }
      ctx.stroke();
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  /* ---- Pan + pinch gesture on image (transform tool) ----
   *
   * Owner directive 2026-12-20: "Allow pinch-to-zoom on mobile."
   *
   * We track every active pointer in a Map. One pointer = pan drag.
   * Two or more = pinch gesture: midpoint drives pan; distance ratio
   * (vs the distance when the second finger landed) drives scale.
   *
   * This path shares the same ImageTransform used by the single-
   * pointer drag so a user can seamlessly go from drag to pinch to
   * drag during a single gesture without a jump.
   */
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panState = useRef<{ startX: number; startY: number; startTx: number; startTy: number } | null>(null);
  const pinchState = useRef<{
    startDist: number;
    startMidX: number;
    startMidY: number;
    startScale: number;
    startTx: number;
    startTy: number;
  } | null>(null);

  function pointerMid(): { x: number; y: number; dist: number } | null {
    if (pointers.current.size < 2) return null;
    const vals = Array.from(pointers.current.values());
    const a = vals[0]!;
    const b = vals[1]!;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      dist: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }

  function onImagePointerDown(e: ReactPointerEvent) {
    if (p.activeTool !== 'transform') return;
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointers.current.size === 1) {
      // Start pan.
      panState.current = {
        startX: e.clientX,
        startY: e.clientY,
        startTx: p.transform.tx,
        startTy: p.transform.ty,
      };
      pinchState.current = null;
    } else if (pointers.current.size === 2) {
      // Second finger landed — switch to pinch. Snapshot the midpoint
      // and distance so onMove measures DELTAS from here, which
      // eliminates the "jump" you get from measuring absolute values.
      const mid = pointerMid();
      if (mid) {
        pinchState.current = {
          startDist: mid.dist,
          startMidX: mid.x,
          startMidY: mid.y,
          startScale: p.transform.scale,
          startTx: p.transform.tx,
          startTy: p.transform.ty,
        };
      }
      // Pan baseline becomes stale once two fingers are down.
      panState.current = null;
    }
  }

  function onImagePointerMove(e: ReactPointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    const box = previewRef.current?.getBoundingClientRect();
    if (!box) return;

    // Two-pointer: pinch + pan via midpoint.
    if (pointers.current.size >= 2 && pinchState.current) {
      const s = pinchState.current;
      const mid = pointerMid();
      if (!mid) return;
      const distRatio = mid.dist / Math.max(1, s.startDist);
      // Clamp scale: allow modest zoom-out in Fit/Original, cap at 3×.
      const nextScale = clamp(s.startScale * distRatio, 0.4, 3);
      const dx = (mid.x - s.startMidX) / box.width * 2;
      const dy = (mid.y - s.startMidY) / box.height * 2;
      p.setTransform({
        ...p.transform,
        scale: nextScale,
        tx: clamp(s.startTx + dx, -1.5, 1.5),
        ty: clamp(s.startTy + dy, -1.5, 1.5),
      });
      return;
    }

    // Single-pointer pan.
    const s = panState.current;
    if (!s) return;
    const dx = (e.clientX - s.startX) / box.width * 2;
    const dy = (e.clientY - s.startY) / box.height * 2;
    p.setTransform({
      ...p.transform,
      tx: clamp(s.startTx + dx, -1.5, 1.5),
      ty: clamp(s.startTy + dy, -1.5, 1.5),
    });
  }

  function onImagePointerUp(e: ReactPointerEvent) {
    pointers.current.delete(e.pointerId);
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    // Dropping below 2 pointers ends pinch. If one finger is still
    // down, re-baseline pan from here so the gesture doesn't jump.
    if (pointers.current.size < 2) {
      pinchState.current = null;
    }
    if (pointers.current.size === 1) {
      const remaining = pointers.current.values().next().value;
      if (remaining) {
        panState.current = {
          startX: remaining.x,
          startY: remaining.y,
          startTx: p.transform.tx,
          startTy: p.transform.ty,
        };
      }
    } else if (pointers.current.size === 0) {
      panState.current = null;
    }
  }

  /* ---- Draw tool ---- */
  const drawState = useRef<DrawStroke | null>(null);
  function onDrawPointerDown(e: ReactPointerEvent) {
    if (p.activeTool !== 'draw') return;
    const canvas = strokeCanvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    drawState.current = {
      color: p.drawColor,
      width: p.drawWidth,
      points: [{ x: (e.clientX - rect.left) / rect.width, y: (e.clientY - rect.top) / rect.height }],
    };
  }
  function onDrawPointerMove(e: ReactPointerEvent) {
    if (!drawState.current) return;
    const canvas = strokeCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    drawState.current.points.push({ x, y });
    // Incremental paint for responsiveness
    const ctx = canvas.getContext('2d');
    if (ctx && drawState.current.points.length > 1) {
      const prev = drawState.current.points[drawState.current.points.length - 2]!;
      ctx.save();
      ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
      ctx.strokeStyle = drawState.current.color;
      ctx.lineWidth = drawState.current.width;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(prev.x * rect.width, prev.y * rect.height);
      ctx.lineTo(x * rect.width, y * rect.height);
      ctx.stroke();
      ctx.restore();
    }
  }
  function onDrawPointerUp(e: ReactPointerEvent) {
    const s = drawState.current;
    drawState.current = null;
    const canvas = strokeCanvasRef.current;
    try { canvas?.releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (s && s.points.length >= 2) {
      p.setStrokes((xs) => [...xs, s]);
    }
  }

  /* ---- Overlay drag (shared) ---- */
  const overlayDragRef = useRef<{ id: string; startX: number; startY: number; startOx: number; startOy: number } | null>(null);
  function onOverlayPointerDown(e: ReactPointerEvent, id: string) {
    e.stopPropagation();
    (e.target as Element).setPointerCapture(e.pointerId);
    p.setSelectedOverlayId(id);
    const ov = p.overlays.find((o) => o.id === id);
    if (!ov) return;
    overlayDragRef.current = {
      id,
      startX: e.clientX,
      startY: e.clientY,
      startOx: ov.x,
      startOy: ov.y,
    };
  }
  function onOverlayPointerMove(e: ReactPointerEvent) {
    const s = overlayDragRef.current;
    if (!s) return;
    const rect = previewRef.current?.getBoundingClientRect();
    if (!rect) return;
    const dx = (e.clientX - s.startX) / rect.width;
    const dy = (e.clientY - s.startY) / rect.height;
    p.onUpdateOverlay(s.id, {
      x: clamp(s.startOx + dx, 0, 1),
      y: clamp(s.startOy + dy, 0, 1),
    });
  }
  function onOverlayPointerUp(e: ReactPointerEvent) {
    overlayDragRef.current = null;
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
  }

  const selected = p.selectedOverlayId
    ? p.overlays.find((o) => o.id === p.selectedOverlayId) ?? null
    : null;

  return (
    <div className="px-2">
      {/*
        Canvas-dominant layout (owner directive 2026-12-20 §5):
        preview on the left, compact vertical rail on the right.
        The rail is ~48px wide so the 9:16 canvas keeps the
        remaining width on both 390×844 and 360×780 mobile
        chassis. Panel slides in below the row — canvas remains
        dominant above the fold.
      */}
      <div className="mt-2 flex gap-2 items-start justify-center">
        {/* 9:16 preview area */}
        <div
          ref={previewRef}
          className="relative rounded-xl overflow-hidden bg-black select-none touch-none flex-1"
          style={{ aspectRatio: '9 / 16', maxWidth: 'min(100%, 272px)' }}
          onPointerDown={(e) => {
            if (p.activeTool === 'transform') onImagePointerDown(e);
            if (p.activeTool === 'draw') onDrawPointerDown(e);
            if (p.activeTool !== 'transform' && p.activeTool !== 'draw') {
              // tapping empty canvas deselects overlays
              p.setSelectedOverlayId(null);
            }
          }}
          onPointerMove={(e) => {
            onImagePointerMove(e);
            onDrawPointerMove(e);
            onOverlayPointerMove(e);
          }}
          onPointerUp={(e) => {
            onImagePointerUp(e);
            onDrawPointerUp(e);
            onOverlayPointerUp(e);
          }}
          onPointerCancel={(e) => {
            onImagePointerUp(e);
            onDrawPointerUp(e);
            onOverlayPointerUp(e);
          }}
        >
          {/* Outer-silhouette clip wrapper.
              Owner directive 2026-12-20 (mid-session): "frame is last
              border and outside is black color only if small corners
              or sides still not fully covered with frame".
              When a frame is applied, we wrap the backdrop + main
              image in a div with a CSS alpha mask so anything outside
              the frame's silhouette is hidden; the black backdrop of
              the preview container shows through in those uncovered
              gaps. The frame <img> that follows is NOT masked — it
              sits intact on top. Mirrors the destination-in clip
              compose.ts performs during the bake, so WYSIWYG holds. */}
          <div
            aria-hidden
            style={{
              position: 'absolute',
              inset: 0,
              backgroundColor: '#000000',
              overflow: 'hidden',
              pointerEvents: 'none',
              ...(p.frameMaskUrl
                ? {
                    WebkitMaskImage: `url(${p.frameMaskUrl})`,
                    maskImage: `url(${p.frameMaskUrl})`,
                    WebkitMaskSize: '100% 100%',
                    maskSize: '100% 100%',
                    WebkitMaskRepeat: 'no-repeat',
                    maskRepeat: 'no-repeat',
                    WebkitMaskPosition: 'center',
                    maskPosition: 'center',
                  }
                : null),
            }}
          >
            {/* Blurred ambient backdrop — only in Fit mode. Matches the
                bake path (compose.ts) which paints a blur(24px) cover
                copy of the same image behind a contained foreground.
                The backdrop does NOT receive the user pan/zoom because
                that would make the ambient fill fight the foreground.
                It DOES receive the CSS filter so a Night/Warm look is
                consistent across the whole frame. */}
            {p.displayMode === 'fit' && (
              <img
                alt=""
                src={p.image.src}
                draggable={false}
                aria-hidden
                style={{
                  position: 'absolute',
                  left: '50%',
                  top: '50%',
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  transform: 'translate(-50%, -50%)',
                  filter: cssFilter(p.filter) + ' blur(24px) brightness(0.65)',
                  pointerEvents: 'none',
                }}
              />
            )}
            {/* Main image — CSS filter + transform live. The bake path
                uses the SAME filter string and the SAME displayMode logic
                so what you see is what you get.
                - Fill:     object-fit cover  (fills canvas, pan/zoom crops)
                - Fit:      object-fit contain (whole frame visible, ambient blur bg)
                - Original: object-fit contain (whole frame visible, black bg) */}
            <img
              alt=""
              src={p.image.src}
              draggable={false}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: '100%',
                height: '100%',
                objectFit: p.displayMode === 'fill' ? 'cover' : 'contain',
                transform: `translate(-50%, -50%) rotate(${p.transform.rotationDeg}deg) translate(${p.transform.tx * 50}%, ${p.transform.ty * 50}%) scale(${p.transform.scale})`,
                filter: cssFilter(p.filter),
                transformOrigin: 'center center',
                pointerEvents: 'none',
              }}
            />
          </div>

          {/* Frame layer — transparent artwork drawn above the user
              image, below strokes/overlays. Fixed position: the
              frame NEVER receives user pan/pinch — only the photo
              underneath moves (owner directive: "The frame stays
              fixed while the user moves and zooms their photograph
              underneath it"). pointerEvents:none lets the gesture
              layer underneath see every pointer. object-fit:cover
              + inset-0 matches the bake's cover-scale fill. */}
          {p.frameImage && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              alt=""
              src={p.frameImage.src}
              draggable={false}
              aria-hidden
              style={{
                position: 'absolute',
                inset: 0,
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                pointerEvents: 'none',
                // Frame is authored artwork; NOT filtered. Matches
                // the bake behaviour so what the user sees is what
                // the published JPEG shows.
              }}
            />
          )}

          {/* Freehand draw canvas */}
          <canvas
            ref={strokeCanvasRef}
            className="absolute inset-0"
            style={{ pointerEvents: p.activeTool === 'draw' ? 'auto' : 'none' }}
          />

          {/*
            Dashed selection frame — owner directive 2026-12-20:
            "Display a subtle dashed selection outline ... Make the
            selected media visually distinguishable from the Status
            canvas."
            Visible whenever the user is in Move/Transform mode (tool
            renamed from "Crop" 2026-12-21: images uploaded are not
            cropped — the user moves and scales them behind the fixed
            frame).
            Purely visual; no pointer events — all interaction goes
            through the preview container above.
          */}
          {p.activeTool === 'transform' && (
            <div
              aria-hidden
              className="absolute inset-1 rounded-lg pointer-events-none"
              style={{
                border: '1.5px dashed rgba(255,255,255,0.75)',
                boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.3)',
              }}
            />
          )}

          {/* Overlays */}
          {[...p.overlays].sort((a, b) => a.layer - b.layer).map((o) => (
            <OverlayView
              key={o.id}
              overlay={o}
              selected={p.selectedOverlayId === o.id}
              onPointerDown={(e) => onOverlayPointerDown(e, o.id)}
            />
          ))}
        </div>

        {/* Compact vertical tool rail */}
        <div
          className="flex flex-col gap-1 shrink-0"
          style={{ width: 48 }}
          role="toolbar"
          aria-label="Editing tools"
        >
          <ToolButton label="Move"    active={p.activeTool === 'transform'} onClick={() => { p.setActiveTool('transform'); p.setSelectedOverlayId(null); }} glyph="transform" />
          <ToolButton label="Filter"  active={p.activeTool === 'filter'}    onClick={() => { p.setActiveTool('filter');    p.setSelectedOverlayId(null); }} glyph="filter" />
          <ToolButton
            label="Frame"
            active={p.activeTool === 'frame'}
            onClick={() => { p.setActiveTool('frame'); p.setSelectedOverlayId(null); }}
            glyph="frame"
            /* Subtle green pip if a frame is applied, so users
               scanning the rail know "oh right, I have a frame on". */
            indicator={p.frameId ? 'applied' : null}
          />
          <ToolButton label="Text"    active={p.activeTool === 'text'}      onClick={() => { p.setActiveTool('text'); }} glyph="text" />
          <ToolButton label="Draw"    active={p.activeTool === 'draw'}      onClick={() => { p.setActiveTool('draw');     p.setSelectedOverlayId(null); }} glyph="draw" />
          <ToolButton label="Sticker" active={p.activeTool === 'sticker'}   onClick={() => { p.setActiveTool('sticker'); }} glyph="sticker" />
        </div>
      </div>

      {/* Tool panel */}
      <div className="mt-3 rounded-xl bg-white/5 border border-white/10 p-3">
        {p.activeTool === 'transform' && (
          <TransformPanel
            transform={p.transform}
            setTransform={p.setTransform}
            displayMode={p.displayMode}
            switchDisplayMode={p.switchDisplayMode}
            resetFraming={p.resetFraming}
          />
        )}
        {p.activeTool === 'filter' && (
          <FilterPanel filter={p.filter} setFilter={p.setFilter} />
        )}
        {p.activeTool === 'frame' && (
          <>
            <StatusFramesPanel
              activeFrameId={p.frameId}
              onApplyFrame={p.onApplyFrame}
              onClearFrame={p.onClearFrame}
            />
            {p.frameLoading && (
              <div
                role="status"
                className="mt-2 text-[11px] text-white/60"
              >
                Loading frame…
              </div>
            )}
          </>
        )}
        {p.activeTool === 'text' && (
          <TextPanel
            onAdd={p.onAddText}
            selected={selected?.kind === 'text' ? selected : null}
            onUpdate={p.onUpdateOverlay}
            onDelete={p.onDeleteOverlay}
          />
        )}
        {p.activeTool === 'draw' && (
          <DrawPanel
            color={p.drawColor}
            setColor={p.setDrawColor}
            width={p.drawWidth}
            setWidth={p.setDrawWidth}
            onUndo={p.onUndoStroke}
            onClear={p.onClearStrokes}
            strokesCount={p.strokes.length}
          />
        )}
        {p.activeTool === 'sticker' && (
          <StickerPanel onAdd={p.onAddSticker} />
        )}
        {/* Selected overlay secondary controls (scale/rotate/delete) */}
        {(p.activeTool === 'text' || p.activeTool === 'sticker') && selected && (
          <OverlayControls
            overlay={selected}
            onUpdate={p.onUpdateOverlay}
            onDelete={p.onDeleteOverlay}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- small building blocks ---------- */

function ToolButton({
  label,
  active,
  onClick,
  glyph,
  indicator,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  glyph: 'transform' | 'filter' | 'frame' | 'text' | 'draw' | 'sticker';
  /**
   * Optional status dot. 'applied' = green pip, used by the Frame
   * button to signal "you have a frame on this Status". null hides
   * the dot entirely.
   */
  indicator?: 'applied' | null;
}) {
  // Rail buttons are 48×52 — large enough for a comfortable finger
  // target (Apple HIG 44pt minimum) without crowding the canvas, and
  // tall enough to stack 6 of them inside a 9:16 canvas on a 390×844
  // chassis. Label is below the icon at 10px so it reads on 360×780
  // without truncation for "Sticker" (7 chars).
  return (
    <button
      type="button"
      onClick={onClick}
      className={`relative w-full flex flex-col items-center justify-center gap-0.5 py-1.5 rounded-lg transition ${
        active
          ? 'bg-brand-500 text-white shadow-[0_0_0_1px_rgba(255,255,255,0.15)]'
          : 'bg-white/5 text-white/70 hover:bg-white/10'
      }`}
      style={{ minHeight: 52 }}
      aria-pressed={active}
      title={label}
    >
      <ToolIcon glyph={glyph} />
      <span className="text-[10px] leading-none">{label}</span>
      {indicator === 'applied' && (
        <span
          aria-hidden
          className="absolute top-1 right-1 inline-block w-1.5 h-1.5 rounded-full bg-emerald-400"
        />
      )}
    </button>
  );
}

function ToolIcon({ glyph }: { glyph: 'transform' | 'filter' | 'frame' | 'text' | 'draw' | 'sticker' }) {
  const common = { width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  if (glyph === 'transform') return (<svg {...common}><path d="M6 4v5h5" /><path d="M18 20v-5h-5" /><path d="M20 6a8 8 0 0 0-14 1" /><path d="M4 18a8 8 0 0 0 14-1" /></svg>);
  if (glyph === 'filter')    return (<svg {...common}><circle cx="8" cy="10" r="4" /><circle cx="16" cy="14" r="4" /></svg>);
  if (glyph === 'frame')     return (<svg {...common}><rect x="3" y="3" width="18" height="18" rx="2" /><rect x="7" y="7" width="10" height="10" rx="1" /></svg>);
  if (glyph === 'text')      return (<svg {...common}><path d="M6 6h12M12 6v12" /></svg>);
  if (glyph === 'draw')      return (<svg {...common}><path d="M4 20l4-1 11-11-3-3L5 16l-1 4z" /></svg>);
  return (<svg {...common}><circle cx="12" cy="12" r="9" /><path d="M9 10h.01M15 10h.01M8 14c1 1.5 3 2.5 4 2.5s3-1 4-2.5" /></svg>);
}

function TransformPanel({
  transform,
  setTransform,
  displayMode,
  switchDisplayMode,
  resetFraming,
}: {
  transform: ImageTransform;
  setTransform: (t: ImageTransform) => void;
  displayMode: DisplayMode;
  switchDisplayMode: (m: DisplayMode) => void;
  resetFraming: () => void;
}) {
  // Zoom slider range depends on display mode. In Fill the natural
  // position is cover (scale=1), zoom-in only. In Fit/Original the
  // natural position is contain (scale=1), and the user may want to
  // zoom BEYOND contain to crop into the image — so the slider lets
  // them go to 3× while still letting them zoom OUT a touch (0.6).
  const zoomMin = displayMode === 'fill' ? 1 : 0.6;
  const zoomMax = 3;
  return (
    <div className="space-y-3">
      {/*
        Fit / Fill / Original — owner-approved 2026-12-20.
        Fill is the default. Switching modes preserves each mode's
        last transform so the user can bounce between them without
        losing their crop.
      */}
      <div>
        <div className="text-[11px] text-white/60 mb-1.5">Display</div>
        <div
          className="flex rounded-lg bg-white/5 border border-white/10 p-0.5"
          role="group"
          aria-label="Display mode"
        >
          {(
            [
              { id: 'fill',     label: 'Fill',     hint: 'Fill the canvas, crop sides' },
              { id: 'fit',      label: 'Fit',      hint: 'Whole image visible, blurred backdrop' },
              { id: 'original', label: 'Original', hint: 'Native aspect, black backdrop' },
            ] as const
          ).map((m) => {
            const active = displayMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => switchDisplayMode(m.id)}
                title={m.hint}
                aria-pressed={active}
                className={`flex-1 py-1.5 rounded-md text-[11px] font-semibold transition ${
                  active ? 'bg-white/90 text-ink-900' : 'text-white/75 hover:bg-white/5'
                }`}
              >
                {m.label}
              </button>
            );
          })}
        </div>
      </div>
      <div className="text-[11px] text-white/60">
        Drag the photo to reposition. Pinch with two fingers to zoom, or use the slider.
      </div>
      <Slider
        label="Zoom"
        value={transform.scale}
        min={zoomMin}
        max={zoomMax}
        step={0.01}
        onChange={(v) => setTransform({ ...transform, scale: v })}
      />
      <div className="flex items-center justify-between">
        <span className="text-xs text-white/60">Rotation</span>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTransform({ ...transform, rotationDeg: ((transform.rotationDeg - 90) % 360) })}
            className="px-3 py-1 rounded-md bg-white/10 text-sm hover:bg-white/20"
            aria-label="Rotate 90 left"
          >
            ⟲ 90°
          </button>
          <button
            type="button"
            onClick={() => setTransform({ ...transform, rotationDeg: ((transform.rotationDeg + 90) % 360) })}
            className="px-3 py-1 rounded-md bg-white/10 text-sm hover:bg-white/20"
            aria-label="Rotate 90 right"
          >
            ⟳ 90°
          </button>
        </div>
      </div>
      <button
        type="button"
        onClick={resetFraming}
        className="w-full text-xs text-white/60 py-1 rounded-md hover:bg-white/5"
      >
        Reset framing
      </button>
    </div>
  );
}

function FilterPanel({
  filter,
  setFilter,
}: {
  filter: FilterSpec;
  setFilter: (f: FilterSpec) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex gap-2 flex-wrap">
        {FILTER_PRESETS.map((pre) => (
          <button
            key={pre.id}
            type="button"
            onClick={() => setFilter({ ...filter, preset: pre.id })}
            className={`px-3 py-1.5 rounded-full text-xs transition ${
              filter.preset === pre.id
                ? 'bg-brand-500 text-white'
                : 'bg-white/10 text-white/80 hover:bg-white/20'
            }`}
          >
            {pre.label}
          </button>
        ))}
      </div>
      <Slider label="Brightness" value={filter.brightness} min={0.5} max={1.5} step={0.01} onChange={(v) => setFilter({ ...filter, brightness: v })} />
      <Slider label="Contrast"   value={filter.contrast}   min={0.5} max={1.5} step={0.01} onChange={(v) => setFilter({ ...filter, contrast: v })} />
      <Slider label="Saturation" value={filter.saturation} min={0}   max={2}   step={0.01} onChange={(v) => setFilter({ ...filter, saturation: v })} />
      <button
        type="button"
        onClick={() => setFilter({ ...DEFAULT_FILTER })}
        className="w-full text-xs text-white/60 py-1 rounded-md hover:bg-white/5"
      >
        Reset filter
      </button>
    </div>
  );
}

function TextPanel({
  onAdd,
  selected,
  onUpdate,
  onDelete: _onDelete,
}: {
  onAdd: () => void;
  selected: (UiOverlay & { kind: 'text' }) | null;
  onUpdate: (id: string, patch: Partial<UiOverlay>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={onAdd}
        className="w-full py-2 rounded-lg bg-brand-500 text-white text-sm font-semibold hover:bg-brand-600"
      >
        Add text
      </button>
      {selected && (
        <>
          <input
            type="text"
            value={selected.text}
            onChange={(e) => onUpdate(selected.id, { text: e.target.value })}
            maxLength={140}
            placeholder="Your text"
            className="w-full rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-sm text-white placeholder-white/30"
          />
          <div className="flex gap-2 flex-wrap">
            {TEXT_FONT_FAMILIES.map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => onUpdate(selected.id, { fontFamily: f.id })}
                className={`px-3 py-1 rounded-full text-xs ${
                  selected.fontFamily === f.id ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80'
                }`}
                style={{ fontFamily: f.css }}
              >
                {f.label}
              </button>
            ))}
          </div>
          <Slider label="Size" value={selected.fontSizePx} min={14} max={72} step={1} onChange={(v) => onUpdate(selected.id, { fontSizePx: v })} />
          <div>
            <div className="text-xs text-white/60 mb-1.5">Colour</div>
            <div className="flex gap-2 flex-wrap">
              {TEXT_OVERLAY_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdate(selected.id, { color: c })}
                  aria-label={`Text colour ${c}`}
                  className={`w-7 h-7 rounded-full border-2 ${
                    selected.color === c ? 'border-white' : 'border-white/20'
                  }`}
                  style={{ backgroundColor: c }}
                />
              ))}
            </div>
          </div>
          <div>
            <label className="flex items-center justify-between">
              <span className="text-xs text-white/60">Pill background</span>
              <button
                type="button"
                onClick={() => onUpdate(selected.id, { backgroundColor: selected.backgroundColor ? null : '#000000CC' })}
                className={`w-10 h-6 rounded-full relative transition ${
                  selected.backgroundColor ? 'bg-brand-500' : 'bg-white/20'
                }`}
                aria-pressed={!!selected.backgroundColor}
              >
                <span
                  className={`absolute top-0.5 w-5 h-5 rounded-full bg-white transition ${
                    selected.backgroundColor ? 'left-4' : 'left-0.5'
                  }`}
                />
              </button>
            </label>
          </div>
        </>
      )}
      {!selected && (
        <div className="text-[11px] text-white/50">Tap &ldquo;Add text&rdquo; to drop a label on your photo. Drag to position, then tweak size, font and colour here.</div>
      )}
    </div>
  );
}

function DrawPanel({
  color,
  setColor,
  width,
  setWidth,
  onUndo,
  onClear,
  strokesCount,
}: {
  color: string;
  setColor: (c: string) => void;
  width: number;
  setWidth: (w: number) => void;
  onUndo: () => void;
  onClear: () => void;
  strokesCount: number;
}) {
  return (
    <div className="space-y-3">
      <div>
        <div className="text-xs text-white/60 mb-1.5">Colour</div>
        <div className="flex gap-2 flex-wrap">
          {DRAW_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setColor(c)}
              aria-label={`Draw colour ${c}`}
              className={`w-7 h-7 rounded-full border-2 ${
                color === c ? 'border-white' : 'border-white/20'
              }`}
              style={{ backgroundColor: c }}
            />
          ))}
        </div>
      </div>
      <div>
        <div className="text-xs text-white/60 mb-1.5">Stroke</div>
        <div className="flex gap-2">
          {DRAW_WIDTHS.map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => setWidth(w)}
              className={`flex-1 py-2 rounded-lg border flex items-center justify-center ${
                width === w ? 'bg-brand-500 border-brand-500 text-white' : 'border-white/10 bg-white/5 text-white/80'
              }`}
            >
              <span style={{ display: 'inline-block', width: w * 2, height: w, borderRadius: w, backgroundColor: 'currentColor' }} />
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onUndo} disabled={strokesCount === 0} className="flex-1 py-2 rounded-lg bg-white/10 text-sm disabled:opacity-40">Undo</button>
        <button type="button" onClick={onClear} disabled={strokesCount === 0} className="flex-1 py-2 rounded-lg bg-red-900/90 text-white text-sm disabled:opacity-40 hover:bg-red-800">Clear</button>
      </div>
    </div>
  );
}

function StickerPanel({ onAdd }: { onAdd: (id: string) => void }) {
  return (
    <div>
      <div className="text-xs text-white/60 mb-2">Tap a sticker to add it</div>
      <div className="grid grid-cols-5 gap-2">
        {STATUS_STICKERS.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => onAdd(s.id)}
            aria-label={s.label}
            className="aspect-square rounded-lg bg-white/5 hover:bg-white/10 grid place-items-center"
          >
            <StickerGlyph id={s.id} size={40} />
          </button>
        ))}
      </div>
    </div>
  );
}

function OverlayControls({
  overlay,
  onUpdate,
  onDelete,
}: {
  overlay: UiOverlay;
  onUpdate: (id: string, patch: Partial<UiOverlay>) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <div className="mt-3 pt-3 border-t border-white/10 space-y-3">
      <div className="text-[11px] text-white/50">Selected: {overlay.kind === 'text' ? '"' + ((overlay as UiOverlay & {kind:'text'}).text || '').slice(0,16) + '"' : 'sticker'}</div>
      <Slider label="Scale" value={overlay.scale} min={0.4} max={3} step={0.01} onChange={(v) => onUpdate(overlay.id, { scale: v })} />
      <Slider label="Rotate" value={overlay.rotationDeg} min={-180} max={180} step={1} onChange={(v) => onUpdate(overlay.id, { rotationDeg: v })} />
      <button
        type="button"
        onClick={() => onDelete(overlay.id)}
        className="w-full py-2 rounded-lg bg-red-500/15 border border-red-500/30 text-red-200 text-sm"
      >
        Remove
      </button>
    </div>
  );
}

function OverlayView({
  overlay,
  selected,
  onPointerDown,
}: {
  overlay: UiOverlay;
  selected: boolean;
  onPointerDown: (e: ReactPointerEvent) => void;
}) {
  const common = {
    position: 'absolute' as const,
    left: `${overlay.x * 100}%`,
    top: `${overlay.y * 100}%`,
    transform: `translate(-50%, -50%) rotate(${overlay.rotationDeg}deg) scale(${overlay.scale})`,
    touchAction: 'none' as const,
    cursor: 'grab' as const,
  };
  if (overlay.kind === 'text') {
    return (
      <div
        onPointerDown={onPointerDown}
        style={{
          ...common,
          padding: overlay.backgroundColor ? '4px 10px' : 0,
          backgroundColor: overlay.backgroundColor ?? 'transparent',
          borderRadius: overlay.backgroundColor ? 6 : 0,
          color: overlay.color,
          fontFamily: resolveFontFamily(overlay.fontFamily),
          fontWeight: 600,
          fontSize: overlay.fontSizePx,
          textShadow: overlay.backgroundColor ? 'none' : '0 1px 3px rgba(0,0,0,0.6)',
          whiteSpace: 'pre',
          outline: selected ? '2px dashed rgba(255,255,255,0.8)' : 'none',
          outlineOffset: 4,
        }}
      >
        {overlay.text || ' '}
      </div>
    );
  }
  return (
    <div
      onPointerDown={onPointerDown}
      style={{
        ...common,
        outline: selected ? '2px dashed rgba(255,255,255,0.8)' : 'none',
        outlineOffset: 4,
        padding: 4,
        borderRadius: 8,
      }}
    >
      <StickerGlyph id={overlay.stickerId} size={64} />
    </div>
  );
}

function Slider({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-xs text-white/60">{label}</span>
        <span className="text-[10px] text-white/40 tabular-nums">{value.toFixed(step < 1 ? 2 : 0)}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.currentTarget.value))}
        className="w-full accent-brand-500"
      />
    </div>
  );
}

/* ================================================================= */
/* VIDEO MODE                                                         */
/* ================================================================= */

function VideoModeBody({
  videoUrl,
  duration,
  setDuration,
  trimStart,
  trimEnd,
  setTrimStart,
  setTrimEnd,
  onDecodeError,
}: {
  videoUrl: string | null;
  duration: number | null;
  setDuration: (ms: number) => void;
  trimStart: number;
  trimEnd: number;
  setTrimStart: (v: number) => void;
  setTrimEnd: (v: number) => void;
  onDecodeError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [sourceAspect, setSourceAspect] = useState<number | null>(null);

  /* ---- Framing state (local — bake is still sealed) --------------
   *
   * Owner directive 2026-12-20 ("INTERACTIVE IMAGE AND VIDEO
   * FRAMING") requires the same three display modes on video as on
   * image: Fill (crop), Fit (whole frame + ambient backdrop),
   * Original (native aspect, no backdrop). We also allow drag,
   * pinch, and rotation.
   *
   * CRITICAL honesty note (owner directive §6):
   *   "If video framing cannot yet be baked into the final output,
   *    clearly identify that limitation and do not claim it is
   *    complete."
   * Our video bake path is still gated behind Batch 8 storage
   * approval, so these controls are PREVIEW ONLY. We do not surface
   * displayMode / transform to the parent because the parent has
   * nothing to persist them with today — raising them to parent
   * would imply a publish path that does not exist. The banner at
   * the bottom tells the user explicitly.
   */
  const [displayMode, setDisplayMode] = useState<DisplayMode>(DEFAULT_DISPLAY_MODE);
  const [transform, setTransform] = useState<ImageTransform>({ ...DEFAULT_TRANSFORM });
  const transformsByModeRef = useRef<Record<DisplayMode, ImageTransform>>({
    fill: { ...DEFAULT_TRANSFORM },
    fit: { ...DEFAULT_TRANSFORM },
    original: { ...DEFAULT_TRANSFORM },
  });

  // Reset framing when the source changes so one video's crop
  // doesn't bleed into the next. videoUrl is the natural signal
  // because the editor replaces it when the user picks a new file.
  useEffect(() => {
    transformsByModeRef.current = {
      fill: { ...DEFAULT_TRANSFORM },
      fit: { ...DEFAULT_TRANSFORM },
      original: { ...DEFAULT_TRANSFORM },
    };
    setTransform({ ...DEFAULT_TRANSFORM });
    setDisplayMode(DEFAULT_DISPLAY_MODE);
  }, [videoUrl]);

  const switchDisplayMode = useCallback((next: DisplayMode) => {
    if (next === displayMode) return;
    // Owner recommendation: preserve each mode's framing so toggling
    // Fit ⇄ Fill doesn't lose the user's previous crop.
    transformsByModeRef.current[displayMode] = transform;
    setTransform(transformsByModeRef.current[next]);
    setDisplayMode(next);
  }, [displayMode, transform]);

  const resetFraming = useCallback(() => {
    transformsByModeRef.current[displayMode] = { ...DEFAULT_TRANSFORM };
    setTransform({ ...DEFAULT_TRANSFORM });
  }, [displayMode]);

  const visibleEnd = useMemo(() => {
    if (duration == null) return VIDEO_MAX_MS;
    return Math.min(duration, VIDEO_MAX_MS);
  }, [duration]);

  // Keep preview playback inside the trim range
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      if (v.currentTime * 1000 > trimEnd) {
        v.currentTime = trimStart / 1000;
      }
    };
    v.addEventListener('timeupdate', onTime);
    return () => v.removeEventListener('timeupdate', onTime);
  }, [trimStart, trimEnd]);

  // Pause + detach source on unmount so a background <video> isn't
  // still decoding after the editor sheet closes. Without this the
  // browser keeps buffering + decoding frames until GC fires.
  useEffect(() => {
    const v = videoRef.current;
    return () => {
      if (v) {
        try {
          v.pause();
          v.removeAttribute('src');
          v.load();
        } catch {
          // ignore — element already detached from DOM
        }
      }
    };
  }, []);

  /* ---- Pointer gestures on video (drag + pinch) -------------------
   *
   * Identical gesture math to the image path so the user gets the
   * same muscle memory on both media types. Single pointer = drag;
   * two pointers = pinch-to-zoom + midpoint pan.
   *
   * We removed the native <video controls> attribute because its
   * scrubber bar steals pointer events — the user cannot
   * meaningfully drag/pinch a preview that has a native controls
   * overlay. Playback still loops muted via autoplay (set in
   * onLoadedMetadata below). The user controls the output window
   * via the Start/End trim sliders beneath.
   */
  const pointers = useRef<Map<number, { x: number; y: number }>>(new Map());
  const panState = useRef<{ startX: number; startY: number; startTx: number; startTy: number } | null>(null);
  const pinchState = useRef<{
    startDist: number;
    startMidX: number;
    startMidY: number;
    startScale: number;
    startTx: number;
    startTy: number;
  } | null>(null);

  function pointerMid(): { x: number; y: number; dist: number } | null {
    if (pointers.current.size < 2) return null;
    const vals = Array.from(pointers.current.values());
    const a = vals[0]!;
    const b = vals[1]!;
    return {
      x: (a.x + b.x) / 2,
      y: (a.y + b.y) / 2,
      dist: Math.hypot(a.x - b.x, a.y - b.y),
    };
  }

  function onVideoPointerDown(e: ReactPointerEvent) {
    (e.target as Element).setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.current.size === 1) {
      panState.current = {
        startX: e.clientX,
        startY: e.clientY,
        startTx: transform.tx,
        startTy: transform.ty,
      };
      pinchState.current = null;
    } else if (pointers.current.size === 2) {
      const mid = pointerMid();
      if (mid) {
        pinchState.current = {
          startDist: mid.dist,
          startMidX: mid.x,
          startMidY: mid.y,
          startScale: transform.scale,
          startTx: transform.tx,
          startTy: transform.ty,
        };
      }
      panState.current = null;
    }
  }

  function onVideoPointerMove(e: ReactPointerEvent) {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const box = frameRef.current?.getBoundingClientRect();
    if (!box) return;

    if (pointers.current.size >= 2 && pinchState.current) {
      const s = pinchState.current;
      const mid = pointerMid();
      if (!mid) return;
      const distRatio = mid.dist / Math.max(1, s.startDist);
      const nextScale = clamp(s.startScale * distRatio, 0.4, 3);
      const dx = (mid.x - s.startMidX) / box.width * 2;
      const dy = (mid.y - s.startMidY) / box.height * 2;
      setTransform({
        ...transform,
        scale: nextScale,
        tx: clamp(s.startTx + dx, -1.5, 1.5),
        ty: clamp(s.startTy + dy, -1.5, 1.5),
      });
      return;
    }

    const s = panState.current;
    if (!s) return;
    const dx = (e.clientX - s.startX) / box.width * 2;
    const dy = (e.clientY - s.startY) / box.height * 2;
    setTransform({
      ...transform,
      tx: clamp(s.startTx + dx, -1.5, 1.5),
      ty: clamp(s.startTy + dy, -1.5, 1.5),
    });
  }

  function onVideoPointerUp(e: ReactPointerEvent) {
    pointers.current.delete(e.pointerId);
    try { (e.target as Element).releasePointerCapture(e.pointerId); } catch { /* ignore */ }
    if (pointers.current.size < 2) {
      pinchState.current = null;
    }
    if (pointers.current.size === 1) {
      const remaining = pointers.current.values().next().value;
      if (remaining) {
        panState.current = {
          startX: remaining.x,
          startY: remaining.y,
          startTx: transform.tx,
          startTy: transform.ty,
        };
      }
    } else if (pointers.current.size === 0) {
      panState.current = null;
    }
  }

  const zoomMin = displayMode === 'fill' ? 1 : 0.6;

  return (
    <div className="px-3 pt-2">
      <div
        ref={frameRef}
        className="mx-auto rounded-xl overflow-hidden bg-black relative select-none touch-none"
        style={{ aspectRatio: '9 / 16', maxWidth: 'min(100%, 320px)', width: '100%' }}
        onPointerDown={videoUrl ? onVideoPointerDown : undefined}
        onPointerMove={videoUrl ? onVideoPointerMove : undefined}
        onPointerUp={videoUrl ? onVideoPointerUp : undefined}
        onPointerCancel={videoUrl ? onVideoPointerUp : undefined}
      >
        {videoUrl ? (
          <>
            {/* Fit mode: solid black backdrop. Owner note — unlike
                the still-image Fit mode we do NOT render a second
                blurred <video> element as an ambient backdrop,
                because duplicating a decoded video stream would
                double GPU cost on low-end mobile for a preview-only
                effect. The published bake path (when it lands) can
                revisit this with a single-frame poster blur. */}
            <video
              ref={videoRef}
              src={videoUrl}
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                setDuration(v.duration * 1000);
                if (v.videoWidth > 0 && v.videoHeight > 0) {
                  const aspect = v.videoWidth / v.videoHeight;
                  setSourceAspect(aspect);
                  // Pick a sensible default: tall sources (≤ 9:16)
                  // fill naturally; landscape starts in Fit so the
                  // user can see the whole frame.
                  const initialMode: DisplayMode =
                    aspect <= 9 / 16 + 0.05 ? 'fill' : 'fit';
                  setDisplayMode(initialMode);
                  setTransform(transformsByModeRef.current[initialMode]);
                }
                v.muted = true;
                v.play().catch(() => { /* user-gesture required; harmless */ });
              }}
              onError={() => {
                onDecodeError();
              }}
              muted
              playsInline
              loop
              draggable={false}
              style={{
                position: 'absolute',
                left: '50%',
                top: '50%',
                width: '100%',
                height: '100%',
                objectFit: displayMode === 'fill' ? 'cover' : 'contain',
                transform: `translate(-50%, -50%) rotate(${transform.rotationDeg}deg) translate(${transform.tx * 50}%, ${transform.ty * 50}%) scale(${transform.scale})`,
                transformOrigin: 'center center',
                pointerEvents: 'none',
              }}
            />
            {/* Dashed selection frame — owner directive 2026-12-20.
                Mirrors the image editor so the user sees the same
                affordance on both media types. */}
            <div
              aria-hidden
              className="absolute inset-1 rounded-lg pointer-events-none"
              style={{
                border: '1.5px dashed rgba(255,255,255,0.75)',
                boxShadow: 'inset 0 0 0 1px rgba(0,0,0,0.3)',
              }}
            />
          </>
        ) : (
          <div className="absolute inset-0 grid place-items-center text-white/60 text-xs">
            No video selected
          </div>
        )}
      </div>

      {videoUrl && sourceAspect !== null && (
        <div className="mt-2 space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="text-[11px] text-white/50">
              {sourceAspect >= 1
                ? 'Landscape source'
                : sourceAspect < 9 / 16 - 0.05
                  ? 'Tall source'
                  : 'Portrait source'}
            </div>
            <div className="inline-flex rounded-full bg-white/5 border border-white/10 p-0.5">
              {(['fill', 'fit', 'original'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => switchDisplayMode(m)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-full transition capitalize ${
                    displayMode === m ? 'bg-white/90 text-ink-900' : 'text-white/70'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <Slider
            label={`Zoom ${transform.scale.toFixed(2)}×`}
            value={transform.scale}
            min={zoomMin}
            max={3}
            step={0.01}
            onChange={(v) => setTransform({ ...transform, scale: v })}
          />
          <Slider
            label={`Rotate ${Math.round(transform.rotationDeg)}°`}
            value={transform.rotationDeg}
            min={-180}
            max={180}
            step={1}
            onChange={(v) => setTransform({ ...transform, rotationDeg: v })}
          />
          <div className="flex items-center justify-between">
            <div className="text-[10px] text-white/40">
              Drag the video to reposition. Pinch with two fingers to zoom.
            </div>
            <button
              type="button"
              onClick={resetFraming}
              className="text-[10px] font-semibold text-white/60 hover:text-white underline underline-offset-2"
            >
              Reset framing
            </button>
          </div>
        </div>
      )}

      {duration !== null && (
        <div className="mt-3 space-y-3">
          {/*
            Owner requirement 2026-12-20: "if a person upload a
            1-minute video we must have way that our video upload
            will cut the first section as our time limit, so user
            always sure of upload." trimEnd is already pre-set to
            min(duration, 15s) when metadata loads. This banner
            makes it visible WHY the slider ends where it does, so
            the user understands they do not need to touch anything
            before publishing.
          */}
          {duration > VIDEO_MAX_MS ? (
            <div className="rounded-lg bg-brand-500/10 border border-brand-500/30 px-3 py-2 text-[11px] text-brand-100">
              <div className="font-semibold text-white/90 mb-0.5">
                First 15 seconds auto-selected
              </div>
              <div className="text-white/70 leading-snug">
                Your {Math.round(duration / 100) / 10}s video has been pre-trimmed to the first 15s so it is always ready to upload. Drag the Start slider to shift the 15-second window later in the video.
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-white/60">
              Source is {Math.round(duration / 100) / 10}s (within 15s limit).
            </div>
          )}
          <Slider
            label={`Start (${Math.round(trimStart / 100) / 10}s)`}
            value={trimStart}
            min={0}
            max={Math.max(0, duration - 500)}
            step={100}
            onChange={(v) => {
              // Owner requirement: when the source is longer than
              // 15s, dragging Start forward moves End with it so the
              // 15-second window slides along the timeline instead
              // of shrinking. This guarantees the output is always
              // exactly 15s (or the source length, whichever is
              // smaller) without the user having to think about it.
              const clampedStart = Math.max(0, Math.min(v, Math.max(0, duration - 500)));
              setTrimStart(clampedStart);
              if (duration > VIDEO_MAX_MS) {
                setTrimEnd(Math.min(duration, clampedStart + VIDEO_MAX_MS));
              } else {
                // Short source: keep end pinned to source length so
                // the full clip stays selected.
                setTrimEnd(Math.min(duration, Math.max(clampedStart + 500, trimEnd)));
              }
              const vid = videoRef.current;
              if (vid) vid.currentTime = clampedStart / 1000;
            }}
          />
          <Slider
            label={`End (${Math.round(trimEnd / 100) / 10}s)`}
            value={trimEnd}
            min={Math.min(trimStart + 500, visibleEnd)}
            max={Math.min(duration, trimStart + VIDEO_MAX_MS)}
            step={100}
            onChange={(v) =>
              setTrimEnd(
                Math.max(trimStart + 500, Math.min(v, trimStart + VIDEO_MAX_MS, duration)),
              )
            }
          />
          <div className="text-[10px] text-white/40">
            Window: {Math.round((trimEnd - trimStart) / 100) / 10}s
          </div>
        </div>
      )}

      {/*
        Honest status: trim markers DO drive the preview (playback
        snaps back to trimStart when it passes trimEnd), but the
        final encoded bytes are not cut client-side yet — that
        needs the server submission path which is still gated.
        See owner directive §3 / Batch 8 storage approval.
      */}
      <div
        role="status"
        className="mt-4 rounded-lg bg-white/5 border border-white/10 px-3 py-2 text-xs text-white/70"
      >
        <div className="font-semibold text-white/85 mb-0.5">Video posting coming soon</div>
        <div className="leading-snug">
          You can trim, preview, shift the 15-second window, and
          frame your video (Fit / Fill / Original, drag, pinch,
          rotate). Posting the trimmed, framed clip needs the storage
          path to be turned on — your choices are kept in the preview
          but the bytes are <span className="font-semibold">not</span> sent yet,
          and the framing is <span className="font-semibold">not</span> baked
          into the output. Text and Photo statuses post today.
        </div>
      </div>
    </div>
  );
}

/* ================================================================= */
/* Helpers                                                            */
/* ================================================================= */

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

function resolveFontFamily(id: string): string {
  const match = TEXT_FONT_FAMILIES.find((f) => f.id === id);
  return match?.css ?? 'system-ui, sans-serif';
}

function toComposeOverlay(o: UiOverlay): OverlaySpec {
  if (o.kind === 'text') {
    return {
      kind: 'text',
      id: o.id,
      text: o.text,
      x: o.x,
      y: o.y,
      scale: o.scale,
      rotationDeg: o.rotationDeg,
      layer: o.layer,
      fontFamily: resolveFontFamily(o.fontFamily),
      fontSizePx: o.fontSizePx,
      color: o.color,
      backgroundColor: o.backgroundColor,
    };
  }
  return {
    kind: 'sticker',
    id: o.id,
    src: stickerSrc(o.stickerId),
    x: o.x,
    y: o.y,
    scale: o.scale,
    rotationDeg: o.rotationDeg,
    layer: o.layer,
  };
}

function buildTextInput(
  audience: 'private' | 'contacts' | 'selected',
  audienceUserIds: string[],
  bg: string,
  caption: string,
  overlayOn: boolean,
  overlayText: string,
): CreateStatusInput {
  return {
    audience,
    audienceUserIds: audience === 'selected' ? audienceUserIds : [],
    media: {
      kind: 'text',
      src: null,
      mimeType: null,
      width: null,
      height: null,
      durationMs: null,
      backgroundColor: bg,
    },
    caption: caption.trim() || null,
    overlays:
      overlayOn && overlayText.trim()
        ? [
            {
              id: uid(),
              kind: 'text',
              text: overlayText.trim(),
              src: null,
              x: 0.5,
              y: 0.5,
              scale: 1,
              rotationDeg: 0,
              layer: 1,
              fontFamily: 'system-ui',
              fontSizePx: 28,
              color: '#ffffff',
              backgroundColor: null,
              href: null,
            },
          ]
        : [],
    link: null,
    contributionPolicy: 'nobody',
    contributionAllowlist: [],
  };
}

function errMessage(code: string, status: number): string {
  switch (code) {
    case 'rate_limited':
      return 'Too many posts in the last hour. Try again later.';
    case 'invalid_body':
      return 'The post was rejected — something in the form is invalid.';
    case 'preview_mode_blocked':
      return 'Posting is disabled in preview mode.';
    case 'image_load_failed':
      return 'Could not open that image. Try a smaller JPEG or PNG.';
    case 'image_type_unsupported':
      return 'That image format is not supported. Use JPEG, PNG, WebP or HEIC.';
    case 'image_file_too_large':
      return 'Image file is too large. Pick one under 25 MB.';
    case 'image_dimensions_too_large':
      return 'Image resolution is too large. Pick one under 40 megapixels.';
    case 'image_bake_timeout':
      return 'Preparing the image took too long. Try a smaller photo or fewer overlays.';
    case 'image_bake_failed':
      return 'Could not prepare the image. Try a different photo.';
    case 'no_image_picked':
      return 'Pick an image first.';
    case 'too_many_overlays':
      return 'You already have the maximum number of overlays on this status.';
    case 'video_type_unsupported':
      return 'That file is not a video.';
    case 'video_file_too_large':
      return 'Video file is too large. Pick one under 200 MB.';
    case 'video_duration_unreadable':
      return 'Could not read the video length. Try another file.';
    case 'video_decode_failed':
      return 'Your browser cannot play this video format. Try an MP4 (H.264) file.';
    case 'video_publish_pending_storage_approval':
      return 'Video publishing is not available yet.';
    case 'media_too_large':
      return 'Image is too complex for the current transitional storage. Try fewer stickers or a simpler composition.';
    case 'media_src_invalid':
      return 'The image data could not be read by the server.';
    case 'media_mime_unsupported':
      return 'Only JPEG and PNG are accepted while media storage is transitional.';
    case 'media_mime_mismatch':
      return 'The image bytes do not match the declared format. Try re-exporting the image.';
    case 'media_bytes_malformed':
      return 'The image file appears to be corrupt. Pick another image.';
    case 'media_dimensions_unreadable':
      return 'The image dimensions could not be read. Try a different JPEG or PNG.';
    case 'media_video_not_yet_enabled':
      return 'Video publishing is paused until the owner clears the storage path.';
    default:
      return `Server returned ${status} (${code}).`;
  }
}
