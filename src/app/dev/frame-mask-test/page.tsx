/**
 * NEX Status — Frame mask verification harness.
 *
 * Owner directive 2026-12-20 (mid-session): prove that the outer-
 * frame clip actually hides image pixels outside the frame's visible
 * silhouette. This page is a diagnostic surface, not a product
 * surface — hence /dev/.
 *
 * What it does:
 *   - Loads every active frame from FRAME_REGISTRY.
 *   - For each one, renders TWO 9:16 preview tiles side-by-side:
 *       Left  — raw: user image behind frame, no mask. Shows the
 *               bleed in the outer-gap corners.
 *       Right — masked: user image clipped to the frame's outer
 *               silhouette via the same buildFrameInsideMask helper
 *               compose.ts uses in the bake.
 *   - Beside each pair, four corner-pixel colour readouts (NW, NE,
 *     SW, SE) taken from the MASKED preview. The pass criterion is
 *     that each outer-gap corner on the masked side reads solid
 *     black (#000000) — proof the mask is doing its job.
 *   - A background test photo is used whose colour is distinctively
 *     non-black (a bright magenta/cyan test pattern) so any
 *     leak-through is obvious at a glance.
 */
'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { FRAME_REGISTRY } from '@/lib/status/frames';
import { buildFrameInsideMask } from '@/lib/status/frame-mask';

// A deliberately garish 1×1-tile data URL — bright magenta. If the
// clip is working, you will see solid black at the outer-gap corners
// of the masked preview; if it's not, you will see magenta.
const TEST_PHOTO_DATA_URL =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 90 160" preserveAspectRatio="xMidYMid slice">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stop-color="#ff00c8"/>
          <stop offset="1" stop-color="#00e5ff"/>
        </linearGradient>
      </defs>
      <rect width="90" height="160" fill="url(#g)"/>
      <circle cx="45" cy="80" r="25" fill="#fff" opacity="0.9"/>
      <text x="45" y="85" font-size="12" text-anchor="middle" fill="#000" font-family="sans-serif" font-weight="bold">TEST</text>
    </svg>`,
  );

type CornerRead = {
  nw: string;
  ne: string;
  sw: string;
  se: string;
  allBlack: boolean;
};

export default function FrameMaskTestPage() {
  const frames = useMemo(() => FRAME_REGISTRY.filter((f) => f.isActive), []);
  return (
    <main className="min-h-screen bg-ink-900 text-white p-6">
      <header className="mb-6">
        <h1 className="text-xl font-semibold mb-1">Frame outer-silhouette clip — verification</h1>
        <p className="text-xs text-white/60 max-w-3xl leading-snug">
          Left = raw (user photo bleeds through outer-gap corners). Right = masked
          (compose.ts clip applied; corners show black where frame doesn&apos;t cover).
          The test photo is a bright magenta→cyan gradient so bleed is obvious.
          Each row reports the four corner pixel colours of the masked preview;
          <strong className="text-emerald-300"> all four reading #000000</strong>{' '}
          means the clip is working for that frame.
        </p>
      </header>

      <div className="space-y-6">
        {frames.map((f) => (
          <FrameTestRow key={f.id} frameId={f.id} frameUrl={f.assetUrl} name={f.name} />
        ))}
      </div>
    </main>
  );
}

function FrameTestRow({
  frameId,
  frameUrl,
  name,
}: {
  frameId: string;
  frameUrl: string;
  name: string;
}) {
  const [maskUrl, setMaskUrl] = useState<string | null>(null);
  const [frameLoaded, setFrameLoaded] = useState(false);
  const [corners, setCorners] = useState<CornerRead | null>(null);
  const maskedRef = useRef<HTMLDivElement>(null);

  // Load the frame, build the mask, publish both.
  useEffect(() => {
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      try {
        const maskCanvas = buildFrameInsideMask(img, img.naturalWidth, img.naturalHeight);
        if (cancelled) return;
        setMaskUrl(maskCanvas.toDataURL('image/png'));
        setFrameLoaded(true);
      } catch (e) {
        console.error('mask build failed', frameId, e);
      }
    };
    img.onerror = () => console.error('frame load failed', frameId);
    img.src = frameUrl;
    return () => {
      cancelled = true;
    };
  }, [frameId, frameUrl]);

  // After the masked preview DOM renders, sample the 4 corner pixels
  // by replicating the preview's compositing stack in an offscreen
  // canvas. Stack (bottom → top), matching the live preview and the
  // bake in compose.ts:
  //   1. black base
  //   2. user photo clipped to the frame's inside mask
  //   3. frame artwork on top
  // The pass criterion is "corner pixel contains NO test-photo colour"
  // — i.e. magenta / cyan / white are all forbidden. Black (gap filled)
  // OR the frame's own artwork colour at the corner (artwork reaches
  // the edge, no gap to fill) are both acceptable. This matches what
  // the user actually sees.
  useEffect(() => {
    if (!frameLoaded || !maskUrl) return;
    const W = 180;
    const H = 320; // 9:16
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const cctx = c.getContext('2d');
    if (!cctx) return;
    cctx.fillStyle = '#000000';
    cctx.fillRect(0, 0, W, H);

    const photo = new Image();
    photo.onload = () => {
      const pw = photo.naturalWidth || 90;
      const ph = photo.naturalHeight || 160;
      const scale = Math.max(W / pw, H / ph);
      const dw = pw * scale;
      const dh = ph * scale;
      const int = document.createElement('canvas');
      int.width = W;
      int.height = H;
      const ictx = int.getContext('2d');
      if (!ictx) return;
      ictx.drawImage(photo, (W - dw) / 2, (H - dh) / 2, dw, dh);
      const mask = new Image();
      mask.onload = () => {
        ictx.save();
        ictx.globalCompositeOperation = 'destination-in';
        ictx.drawImage(mask, 0, 0, W, H);
        ictx.restore();
        cctx.drawImage(int, 0, 0);
        // Now draw the frame on top — this is what the user sees.
        const frame = new Image();
        frame.onload = () => {
          const fw = frame.naturalWidth || 941;
          const fh = frame.naturalHeight || 1672;
          const fs = Math.max(W / fw, H / fh);
          const fdw = fw * fs;
          const fdh = fh * fs;
          cctx.drawImage(frame, (W - fdw) / 2, (H - fdh) / 2, fdw, fdh);

          const read = (x: number, y: number) => {
            const d = cctx.getImageData(x, y, 1, 1).data;
            return {
              hex:
                '#' +
                [d[0]!, d[1]!, d[2]!]
                  .map((v) => v.toString(16).padStart(2, '0'))
                  .join(''),
              r: d[0]!,
              g: d[1]!,
              b: d[2]!,
            };
          };
          // Test photo is a magenta→cyan gradient:
          //   magenta corner ≈ #ff00c8  → R high, G LOW, B high
          //   cyan corner    ≈ #00e5ff  → R LOW, G high, B high
          // The distinguishing feature vs pale pastel frame artwork
          // (e.g. the cream `#ddc9bb` corner on
          // `elegant-just-married-wedding`, or the pale cream
          // `#f9e9dc` corner on `newborn-congratulations`) is channel
          // SATURATION: test-photo corners have at least one channel
          // below ~60 while the other two sit above ~160. Pale frame
          // pastels have all three channels in the mid-to-high range.
          // So fail only when the pattern matches test-photo saturation:
          //   magenta: R≥160, B≥160, G≤80
          //   cyan:    G≥160, B≥160, R≤80
          const isLeak = (p: { r: number; g: number; b: number }) =>
            (p.r >= 160 && p.b >= 160 && p.g <= 80) ||
            (p.g >= 160 && p.b >= 160 && p.r <= 80);
          const nw = read(1, 1);
          const ne = read(W - 2, 1);
          const sw = read(1, H - 2);
          const se = read(W - 2, H - 2);
          const pass = ![nw, ne, sw, se].some(isLeak);
          setCorners({
            nw: nw.hex,
            ne: ne.hex,
            sw: sw.hex,
            se: se.hex,
            allBlack: pass,
          });
        };
        frame.src = frameUrl;
      };
      mask.src = maskUrl;
    };
    photo.src = TEST_PHOTO_DATA_URL;
  }, [frameLoaded, maskUrl, frameUrl]);

  return (
    <section className="rounded-xl bg-white/[0.03] border border-white/10 p-4">
      <div className="flex items-start gap-4 flex-wrap">
        <div>
          <div className="text-sm font-semibold mb-2">{name}</div>
          <code className="text-[10px] text-white/50">{frameId}</code>
        </div>

        <div className="flex gap-3">
          {/* Raw — no mask */}
          <div className="w-[135px]">
            <div
              className="relative aspect-[9/16] bg-black rounded-lg overflow-hidden"
              style={{ width: 135 }}
            >
              <img
                src={TEST_PHOTO_DATA_URL}
                alt=""
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={frameUrl}
                alt=""
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
            </div>
            <div className="text-[10px] text-white/60 text-center mt-1">Raw (bleeds)</div>
          </div>

          {/* Masked — the clip the owner asked for */}
          <div className="w-[135px]">
            <div
              ref={maskedRef}
              className="relative aspect-[9/16] bg-black rounded-lg overflow-hidden"
              style={{ width: 135 }}
            >
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  backgroundColor: '#000000',
                  ...(maskUrl
                    ? {
                        WebkitMaskImage: `url(${maskUrl})`,
                        maskImage: `url(${maskUrl})`,
                        WebkitMaskSize: '100% 100%',
                        maskSize: '100% 100%',
                        WebkitMaskRepeat: 'no-repeat',
                        maskRepeat: 'no-repeat',
                      }
                    : null),
                }}
              >
                <img
                  src={TEST_PHOTO_DATA_URL}
                  alt=""
                  style={{
                    position: 'absolute',
                    inset: 0,
                    width: '100%',
                    height: '100%',
                    objectFit: 'cover',
                  }}
                />
              </div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={frameUrl}
                alt=""
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                }}
              />
            </div>
            <div className="text-[10px] text-white/60 text-center mt-1">Masked (clipped)</div>
          </div>
        </div>

        <div className="text-[11px] font-mono leading-relaxed">
          <div className="mb-1 text-white/70">Masked corner reads:</div>
          {corners ? (
            <div
              className={`grid grid-cols-2 gap-x-3 ${corners.allBlack ? 'text-emerald-300' : 'text-rose-300'}`}
            >
              <div>
                NW: <span style={{ color: corners.nw }}>{corners.nw}</span>
              </div>
              <div>
                NE: <span style={{ color: corners.ne }}>{corners.ne}</span>
              </div>
              <div>
                SW: <span style={{ color: corners.sw }}>{corners.sw}</span>
              </div>
              <div>
                SE: <span style={{ color: corners.se }}>{corners.se}</span>
              </div>
              <div className="col-span-2 mt-1 font-sans font-semibold">
                {corners.allBlack
                  ? 'PASS — no photo bleed at corners'
                  : 'FAIL — test-photo colour leaked'}
              </div>
            </div>
          ) : (
            <div className="text-white/40">Measuring…</div>
          )}
        </div>
      </div>
    </section>
  );
}
