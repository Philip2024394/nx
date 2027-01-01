'use client';
/**
 * CameraCaptureClient — standalone camera capture page used by
 * /call-centre/camera. Takes a still from the rear-facing camera and
 * downloads the JPEG so the user can attach it in chat.
 *
 * Deliberately separate from the in-chat CallCentre.CameraView: that
 * one returns a dataURL via an onCapture prop (chat attachment);
 * this route-level one targets a user visiting /call-centre/camera
 * directly, so it drops the capture into the browser's download bar.
 */
import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';

type Status = 'idle' | 'requesting' | 'live' | 'denied' | 'error';

export default function CameraCaptureClient() {
  const router = useRouter();
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const [lastCapturedUrl, setLastCapturedUrl] = useState<string | null>(null);

  async function start() {
    setStatus('requesting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => undefined);
      }
      setStatus('live');
    } catch (err) {
      const name = (err as { name?: string }).name;
      setStatus(name === 'NotAllowedError' ? 'denied' : 'error');
    }
  }

  function stop() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setStatus('idle');
  }

  function capture() {
    const v = videoRef.current;
    if (!v || status !== 'live') return;
    const canvas = document.createElement('canvas');
    const maxW = 1200;
    const scale = Math.min(1, maxW / Math.max(1, v.videoWidth));
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
    setLastCapturedUrl(dataUrl);
    // Trigger a download so the user has the file in hand
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `nex-camera-${Date.now()}.jpg`;
    a.click();
  }

  useEffect(() => () => stop(), []);

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col overflow-hidden text-white"
      style={{ paddingTop: 'max(36px, env(safe-area-inset-top))' }}
    >
      {/* Same wallpaper + scrim + dark overlay as the hub + stage so the
          Camera route reads as one product with the rest of the Call
          Centre (owner directive 2026-12-31). */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage: "url('/nex-wallpaper-phone.png?v=2')",
          backgroundSize: 'cover',
          backgroundPosition: 'center',
          backgroundRepeat: 'no-repeat',
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/10 via-black/30 to-black/70"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/55 via-black/75 to-black/90 backdrop-blur-sm"
      />

      <header className="relative z-10 flex items-center justify-between px-4 py-3">
        <h1 className="text-sm font-bold">Camera</h1>
        <button
          type="button"
          onClick={() => {
            stop();
            router.push('/call-centre');
          }}
          aria-label="Close camera"
          className="grid h-8 w-8 place-items-center rounded-full bg-black/55 text-white ring-1 ring-brand-500/40 hover:bg-black/70"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
            <path d="M6 6l12 12M6 18L18 6" />
          </svg>
        </button>
      </header>

      <div className="relative z-10 mx-3 flex-1 min-h-0 overflow-hidden rounded-2xl border-2 border-brand-500/80 bg-black shadow-[0_6px_18px_rgba(255,114,0,0.25)]">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full object-cover"
        />
        {status !== 'live' && (
          <div className="absolute inset-0 grid place-items-center bg-black/80 text-center text-xs text-white/70">
            {status === 'idle' && 'Camera off — tap Start camera'}
            {status === 'requesting' && 'Requesting camera…'}
            {status === 'denied' && 'Camera permission denied'}
            {status === 'error' && 'Camera unavailable on this device'}
          </div>
        )}
        {lastCapturedUrl && status === 'live' && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={lastCapturedUrl}
            alt="Last capture"
            className="absolute bottom-3 right-3 h-16 w-16 rounded-lg object-cover ring-2 ring-brand-500/60 shadow-[0_6px_14px_rgba(0,0,0,0.6)]"
          />
        )}
      </div>

      <footer className="relative z-10 flex justify-center gap-3 px-3 py-4">
        {status !== 'live' ? (
          <button
            type="button"
            onClick={start}
            className="rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white shadow-[0_3px_10px_rgba(255,114,0,0.45)] hover:bg-brand-600"
          >
            Start camera
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={capture}
              className="rounded-full bg-brand-500 px-6 py-2.5 text-sm font-bold text-white shadow-[0_3px_10px_rgba(255,114,0,0.45)] hover:bg-brand-600"
            >
              Capture
            </button>
            <button
              type="button"
              onClick={stop}
              className="rounded-full bg-[#C0392B] px-5 py-2.5 text-sm font-bold text-white shadow-[0_3px_10px_rgba(192,57,43,0.45)] hover:brightness-110"
            >
              Stop
            </button>
          </>
        )}
      </footer>
      <p className="relative z-10 px-6 pb-4 text-center text-[10.5px] leading-snug text-white/55">
        Capture downloads a JPEG to your device. To send into a chat, use the Call Centre button inside a conversation.
      </p>
    </div>
  );
}
