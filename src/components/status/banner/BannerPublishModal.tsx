'use client';

/**
 * NEX Banner Studio — publish / download / share modal.
 *
 * Honesty contract (owner directive 2026-12-20):
 *   • "Publish to NEX Status" posts a real image to /api/statuses.
 *   • "Download" triggers a local browser file download.
 *   • "Share" uses the browser's navigator.share() API. It only runs if
 *     the browser supports it; otherwise we offer a copy-link button on
 *     the downloaded file's data URL only after the user has saved it.
 *   • We NEVER claim a post was made to Instagram / Facebook / etc. on
 *     a download. External platforms are the user's own action.
 *
 * All three actions bake the current scene first (via bake.ts). The bake
 * is deterministic and runs in-browser; nothing is sent anywhere unless
 * the user clicks a specific outbound action.
 */

import React, { useEffect, useMemo, useState } from 'react';
import type { BannerProject, FormatKey } from '@/lib/status/banner/project';
import { FORMAT_BAKE_DIMS, FORMAT_LABELS } from '@/lib/status/banner/project';
import { sceneForFormat } from '@/lib/status/banner/format-adapt';
import { bakeBanner, downloadDataUrl, type BakeResult } from '@/lib/status/banner/bake';

type Props = {
  project: BannerProject;
  onClose: () => void;
};

const ALL_FORMATS: FormatKey[] = [
  'master-16x9',
  'status-9x16',
  'square-1x1',
];

type BakeMap = Partial<Record<FormatKey, BakeResult>>;

type ExportMime = 'image/jpeg' | 'image/png';

export default function BannerPublishModal({ project, onClose }: Props) {
  const [bakes, setBakes] = useState<BakeMap>({});
  const [baking, setBaking] = useState(false);
  const [bakeError, setBakeError] = useState<string | null>(null);

  // Decision B (owner-sealed 2026-12-21): JPEG q=0.85 @1x default,
  // plus a PNG toggle for users who need lossless output (transparent
  // backgrounds, flat-colour graphics). Changing the toggle re-bakes
  // all 4 formats in place.
  const [exportMime, setExportMime] = useState<ExportMime>('image/jpeg');

  const [publishState, setPublishState] = useState<
    { kind: 'idle' }
    | { kind: 'publishing' }
    | { kind: 'ok'; statusId?: string }
    | { kind: 'error'; message: string }
  >({ kind: 'idle' });

  // Bake all 4 formats on open and whenever the export format changes.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setBaking(true);
      setBakeError(null);
      setBakes({});
      const out: BakeMap = {};
      try {
        for (const fmt of ALL_FORMATS) {
          const scene = sceneForFormat(project, fmt);
          const r = await bakeBanner(scene, fmt, {
            mime: exportMime,
            quality: 0.85,
            // Phase 4A: watermark on for all users until Phase 4C
            // (Stripe entitlement) toggles it off for paid subscribers.
            watermark: true,
          });
          if (cancelled) return;
          out[fmt] = r;
          setBakes({ ...out });
        }
      } catch (err) {
        if (!cancelled) setBakeError(String(err));
      } finally {
        if (!cancelled) setBaking(false);
      }
    })();
    return () => { cancelled = true; };
  }, [project, exportMime]);

  const totalBytes = useMemo(
    () => Object.values(bakes).reduce((s, b) => s + (b?.byteSize ?? 0), 0),
    [bakes]
  );

  const safeName = sanitiseFilename(project.name);

  /* --------------- Publish to NEX Status --------------- */

  const publishStatus = async () => {
    const r = bakes['status-9x16'];
    if (!r) return;
    setPublishState({ kind: 'publishing' });
    try {
      const resp = await fetch('/api/statuses', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          audience: 'contacts',
          audienceUserIds: [],
          media: {
            kind: 'image',
            src: r.dataUrl,
            mimeType: exportMime,
            width: r.width,
            height: r.height,
            durationMs: null,
            backgroundColor: null,
          },
          caption: null,
          overlays: [],
          link: null,
          contributionPolicy: 'contacts',
          contributionAllowlist: [],
        }),
      });
      if (!resp.ok) {
        const t = await resp.text();
        setPublishState({ kind: 'error', message: `HTTP ${resp.status}: ${t.slice(0, 200)}` });
        return;
      }
      const json = await resp.json().catch(() => ({} as { status?: { id?: string } }));
      setPublishState({ kind: 'ok', statusId: json?.status?.id });
    } catch (err) {
      setPublishState({ kind: 'error', message: String(err) });
    }
  };

  /* --------------- Download --------------- */

  const fileExt = exportMime === 'image/png' ? 'png' : 'jpg';

  const download = (fmt: FormatKey) => {
    const r = bakes[fmt];
    if (!r) return;
    const dims = FORMAT_BAKE_DIMS[fmt];
    const name = `${safeName}-${fmt}-${dims.w}x${dims.h}.${fileExt}`;
    downloadDataUrl(r.dataUrl, name);
  };

  const downloadAll = () => {
    ALL_FORMATS.forEach((f) => download(f));
  };

  /* --------------- Share (browser) --------------- */

  const canShare = typeof navigator !== 'undefined' && !!(navigator as Navigator & { share?: unknown }).share;

  const shareOne = async (fmt: FormatKey) => {
    const r = bakes[fmt];
    if (!r || !canShare) return;
    try {
      const file = new File([r.blob], `${safeName}-${fmt}.${fileExt}`, { type: exportMime });
      const navAny = navigator as Navigator & {
        canShare?: (data: ShareData & { files?: File[] }) => boolean;
        share: (data: ShareData & { files?: File[] }) => Promise<void>;
      };
      const data = { title: project.name, files: [file] };
      if (navAny.canShare && !navAny.canShare(data)) {
        // eslint-disable-next-line no-alert
        alert('This browser can share, but not this file type. Use Download instead.');
        return;
      }
      await navAny.share(data);
    } catch (err) {
      const msg = String(err);
      // AbortError is normal — the user dismissed the sheet.
      if (/abort/i.test(msg)) return;
      // eslint-disable-next-line no-alert
      alert('Share failed: ' + msg);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
      <div className="bg-neutral-900 border border-white/10 rounded-2xl w-full max-w-3xl max-h-[85vh] overflow-hidden flex flex-col text-white">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
          <div className="font-semibold">Publish &amp; share</div>
          <button type="button" onClick={onClose} className="text-white/60 hover:text-white">✕</button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Export format toggle (Decision B: JPEG default, PNG optional) */}
          <div className="flex items-center gap-3">
            <span className="text-xs text-white/60">File type</span>
            <div className="inline-flex rounded-md overflow-hidden border border-white/10">
              <button
                type="button"
                onClick={() => setExportMime('image/jpeg')}
                className={`px-3 py-1 text-xs ${exportMime === 'image/jpeg' ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
              >JPEG (smaller)</button>
              <button
                type="button"
                onClick={() => setExportMime('image/png')}
                className={`px-3 py-1 text-xs ${exportMime === 'image/png' ? 'bg-brand-500 text-white' : 'bg-white/10 text-white/80 hover:bg-white/20'}`}
              >PNG (sharper)</button>
            </div>
          </div>

          {baking && (
            <div className="text-xs text-white/60">Baking {Object.keys(bakes).length} / {ALL_FORMATS.length} formats…</div>
          )}
          {bakeError && (
            <div className="text-xs text-red-400">Bake failed: {bakeError}</div>
          )}

          {/* Previews grid — 1 column on mobile, 2 on sm+ (H refinement 2026-12-21) */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {ALL_FORMATS.map((fmt) => {
              const r = bakes[fmt];
              return (
                <div key={fmt} className="rounded-xl border border-white/10 bg-white/5 p-2">
                  <div className="aspect-[4/3] bg-neutral-800 rounded grid place-items-center overflow-hidden">
                    {r
                      ? <img src={r.dataUrl} alt={fmt} className="max-w-full max-h-full object-contain" />
                      : <div className="text-xs text-white/40">Baking…</div>}
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium">{FORMAT_LABELS[fmt]}</div>
                      {r && <div className="text-white/50">{r.width}×{r.height} · {Math.round(r.byteSize / 1024)} KB · {fileExt.toUpperCase()}</div>}
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => download(fmt)}
                        disabled={!r}
                        className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-40"
                      >Download</button>
                      {canShare && (
                        <button
                          type="button"
                          onClick={() => shareOne(fmt)}
                          disabled={!r}
                          className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 disabled:opacity-40"
                        >Share…</button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 pt-1">
            <button
              type="button"
              onClick={downloadAll}
              disabled={Object.keys(bakes).length !== ALL_FORMATS.length}
              className="px-3 py-1.5 rounded bg-white/10 hover:bg-white/20 text-xs disabled:opacity-40"
            >Download all</button>
            <div className="text-xs text-white/50">Total: {Math.round(totalBytes / 1024)} KB</div>
          </div>

          <div className="rounded-xl border border-white/10 bg-white/5 p-3 space-y-2">
            <div className="text-sm font-semibold">Publish to NEX Status</div>
            <div className="text-xs text-white/60">
              Uses the 9:16 bake. Audience = your contacts. You can edit the audience in the Status feed after publishing.
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={publishStatus}
                disabled={!bakes['status-9x16'] || publishState.kind === 'publishing'}
                className="px-3 py-1.5 rounded bg-brand-500 hover:bg-brand-400 disabled:opacity-40 text-white font-semibold text-xs"
              >
                {publishState.kind === 'publishing' ? 'Publishing…' : 'Publish to NEX Status'}
              </button>
              {publishState.kind === 'ok' && (
                <span className="text-xs text-emerald-400">Posted to your Status.</span>
              )}
              {publishState.kind === 'error' && (
                <span className="text-xs text-red-400">Failed: {publishState.message}</span>
              )}
            </div>
          </div>

          {/* Watermark notice (Phase 4A). Phase 4C will swap this for a
              real "Remove watermark £4.99/month" CTA wired to Stripe. */}
          <div className="rounded-xl border border-white/10 bg-white/5 p-3 flex items-start gap-3">
            <div className="text-lg leading-none mt-0.5">💧</div>
            <div className="flex-1">
              <div className="text-sm font-semibold">Watermark: asknexapp.com</div>
              <div className="text-xs text-white/60 mt-0.5">
                Every free-tier banner is marked bottom-right with
                <span className="font-mono text-white/80"> asknexapp.com</span>.
                Remove from <span className="font-semibold text-white/80">£4.99/month + VAT</span>
                <span className="text-white/50"> (£2.99 + VAT in Asia)</span>.
              </div>
              <button
                type="button"
                disabled
                title="Subscriptions coming soon"
                className="mt-2 px-2 py-1 rounded bg-white/10 text-xs text-white/50 cursor-not-allowed"
              >
                Remove watermark — coming soon
              </button>
            </div>
          </div>

          <div className="text-[11px] text-white/40 leading-relaxed">
            Downloads save to your device only — they don&apos;t post to Instagram, Facebook, WhatsApp or any other platform. Use your phone&apos;s share sheet from the saved file, or the Share… button on each preview if your browser supports it.
          </div>
        </div>
      </div>
    </div>
  );
}

function sanitiseFilename(name: string): string {
  return (name || 'banner').replace(/[^a-zA-Z0-9-_]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'banner';
}
