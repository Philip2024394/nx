'use client';
/**
 * CallCentre — in-container panel reproducing the nexapp Call Centre
 * decision UI (voice / video / camera) inside the existing nx chat
 * container. Opens from a button to the LEFT of the chat text input.
 *
 * HONEST SCOPE (nx has no Supabase, no signalling, no STUN/TURN):
 *  - Camera tile + Video-call preview: real getUserMedia (local)
 *  - Voice-call preview: real microphone, live level meter (local)
 *  - Camera capture: snaps local frame and returns a data URL to caller
 *  - Remote peer, group call, incoming ring, encrypted attachments,
 *    push notifications: NOT functional — flagged in the UI itself.
 *
 * Source UI port of:
 *   nexapp/src/app/nex-native/call-centre/_client.tsx
 *   nexapp/src/app/nex-native/call-centre/page.tsx
 * Palette, icons, tile layout, hover transitions preserved.
 */
import { useEffect, useRef, useState } from 'react';

type View = 'menu' | 'voice' | 'video' | 'camera';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called when the user captures a photo in the Camera view. */
  onCapture?: (dataUrl: string) => void;
  /** Peer display name for header context. */
  peerName?: string;
}

export default function CallCentre({ open, onClose, onCapture, peerName }: Props) {
  const [view, setView] = useState<View>('menu');

  // Reset to menu whenever the panel is reopened.
  useEffect(() => { if (open) setView('menu'); }, [open]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Call Centre"
      className="absolute inset-0 z-30 flex flex-col bg-white text-ink-700"
      style={{ fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif' }}
    >
      {/* Top bar — Back + title (white with soft ink border, matching app) */}
      <div className="flex items-center gap-2 px-3 py-2 border-b border-ink-100">
        <button
          onClick={view === 'menu' ? onClose : () => setView('menu')}
          aria-label={view === 'menu' ? 'Close Call Centre' : 'Back'}
          className="p-2 rounded-md text-ink-700 hover:bg-ink-50"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M19 12H5M12 19l-7-7 7-7" />
          </svg>
        </button>
        <div className="flex-1 text-center text-sm font-semibold text-ink-700">
          {view === 'menu' && 'Call Centre'}
          {view === 'voice' && 'Voice call'}
          {view === 'video' && 'Video call'}
          {view === 'camera' && 'Camera'}
        </div>
        <button onClick={onClose} aria-label="Close" className="p-2 rounded-md text-ink-700 hover:bg-ink-50">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
      </div>

      {view === 'menu' && <MenuView onPick={setView} peerName={peerName} />}
      {view === 'voice' && <VoiceCallView />}
      {view === 'video' && <VideoCallView />}
      {view === 'camera' && <CameraView onCapture={(d) => { onCapture?.(d); onClose(); }} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Menu — the 3-tile decision page, faithful to source _client.tsx
// ---------------------------------------------------------------------------
function MenuView({ onPick, peerName }: { onPick: (v: View) => void; peerName?: string }) {
  return (
    <div className="flex-1 min-h-0 overflow-hidden px-3 py-2 flex flex-col">
      <style>{`
        [data-cc-tile] { transition: transform 180ms ease, box-shadow 180ms ease, border-color 180ms ease, background 180ms ease; }
        [data-cc-tile]:hover { transform: translateY(-2px); border-color: rgba(255,114,0,0.6); background: #FFF5EC; box-shadow: 0 10px 28px rgba(255,114,0,0.18), 0 2px 6px rgba(0,0,0,0.06); }
        [data-cc-tile]:active { transform: translateY(0); box-shadow: 0 4px 14px rgba(255,114,0,0.22), 0 1px 3px rgba(0,0,0,0.08); }
        [data-cc-tile]:focus-visible { outline: 2px solid #FF7200; outline-offset: 3px; }
        [data-cc-tile-icon] { transition: transform 180ms ease; }
        [data-cc-tile]:hover [data-cc-tile-icon] { transform: scale(1.08); }
        @media (prefers-reduced-motion: reduce) {
          [data-cc-tile], [data-cc-tile-icon] { transition: none !important; }
          [data-cc-tile]:hover { transform: none; }
        }
      `}</style>

      {/* Hero — compacted to fit the chat container without scrolling.
          Icon 46→36, margins tightened, h2 17→15. Original sizing lived
          on full-viewport call-centre page where height wasn't a
          constraint; inside the chat container we have ~440 px to work
          with, so every row has to earn its space. */}
      <div style={{ textAlign: 'center', margin: '0 0 6px' }}>
        <div
          aria-hidden
          style={{
            display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
            width: 36, height: 36, marginBottom: 2, borderRadius: '50%',
            background: '#FF7200', color: '#FFF',
            boxShadow: '0 4px 12px rgba(255,114,0,0.35)',
          }}
        >
          <PhoneIcon />
        </div>
        <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, letterSpacing: '-0.01em', color: '#1F2430' }}>Call Centre</h2>
        {peerName && (
          <p style={{ margin: '1px auto 0', maxWidth: 380, fontSize: 11, color: '#6B7280', lineHeight: 1.3 }}>
            Connect with {peerName}
          </p>
        )}
      </div>

      {/* Tiles sit on the same soft brand tint used by the Auto-translate
          "Benefits" panel, giving the Call Centre the same visual frame. */}
      <div
        role="list"
        aria-label="Call Centre choices"
        className="rounded-xl bg-brand-500/5 border border-brand-500/20 p-1.5"
        style={{ display: 'flex', flexDirection: 'column', gap: 6 }}
      >
        <Tile icon={<PhoneIcon />} label="Voice call" subtitle="Preview your microphone" onClick={() => onPick('voice')} />
        <Tile icon={<VideoIcon />} label="Video call" subtitle="Preview your camera" onClick={() => onPick('video')} />
        <Tile icon={<CameraIcon />} label="Camera" subtitle="Take a photo and send it in chat" onClick={() => onPick('camera')} />
      </div>

      {/* Single-line footer so the panel never needs to scroll */}
      <div className="mt-auto pt-1.5 text-center text-[9px] text-ink-400 leading-tight">
        Preview of local devices only — peer-to-peer calling is not wired in this build.
      </div>
    </div>
  );
}

function Tile({ icon, label, subtitle, onClick }: { icon: React.ReactNode; label: string; subtitle: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-cc-tile
      role="listitem"
      aria-label={`${label} · ${subtitle}`}
      style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px',
        borderRadius: 14, background: '#FFFFFF', border: '1.5px solid #E5E7EB',
        color: '#1F2430', textAlign: 'left', minHeight: 48, boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
      }}
    >
      <span
        data-cc-tile-icon
        aria-hidden
        style={{
          display: 'grid', placeItems: 'center', width: 34, height: 34,
          borderRadius: '50%', flexShrink: 0,
          background: '#FF7200', color: '#FFF',
          boxShadow: '0 4px 12px rgba(255,114,0,0.35)',
        }}
      >
        {icon}
      </span>
      <span style={{ display: 'flex', flexDirection: 'column', gap: 1, flex: 1, minWidth: 0 }}>
        <span style={{ fontSize: 13, fontWeight: 800, letterSpacing: '-0.01em', color: '#1F2430', lineHeight: 1.15 }}>{label}</span>
        <span style={{ fontSize: 11, color: '#6B7280', lineHeight: 1.3 }}>{subtitle}</span>
      </span>
      <span aria-hidden style={{ color: '#FF7200', fontSize: 18, fontWeight: 700, flexShrink: 0 }}>→</span>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Voice call preview — real getUserMedia(audio), live level meter.
// Honest: no remote peer in this build.
// ---------------------------------------------------------------------------
function VoiceCallView() {
  const [state, setState] = useState<'idle' | 'requesting' | 'live' | 'denied' | 'error'>('idle');
  const [level, setLevel] = useState(0);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  async function start() {
    setState('requesting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      streamRef.current = s;
      const ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)();
      ctxRef.current = ctx;
      const src = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0; for (let i = 0; i < data.length; i++) sum += data[i] ?? 0;
        setLevel(Math.min(1, sum / data.length / 128));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setState('live');
    } catch (err) {
      const name = (err as { name?: string }).name;
      setState(name === 'NotAllowedError' ? 'denied' : 'error');
    }
  }

  function stop() {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    ctxRef.current?.close().catch(() => {});
    ctxRef.current = null;
    setLevel(0);
    setState('idle');
  }

  useEffect(() => () => stop(), []);

  return (
    <div className="flex-1 flex flex-col items-center justify-center px-6 gap-5">
      <div style={{ width: 110, height: 110, borderRadius: '50%', background: 'linear-gradient(140deg, #FF7200, #66300A)', display: 'grid', placeItems: 'center', boxShadow: `0 0 ${20 + level * 60}px rgba(255,114,0,${0.3 + level * 0.5})` }}>
        <svg width="54" height="54" viewBox="0 0 24 24" fill="#FFF">
          <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2a5 5 0 0 1-10 0H5z" />
        </svg>
      </div>

      <div style={{ width: '100%', maxWidth: 240, height: 6, borderRadius: 3, background: 'rgba(255,255,255,0.1)', overflow: 'hidden' }}>
        <div style={{ width: `${level * 100}%`, height: '100%', background: '#FF7200', transition: 'width 60ms linear' }} />
      </div>

      <div style={{ fontSize: 13, color: '#6B7280', textAlign: 'center', minHeight: 20 }}>
        {state === 'idle' && 'Tap Start to preview your microphone.'}
        {state === 'requesting' && 'Requesting microphone permission…'}
        {state === 'live' && 'Microphone live — this is a local preview only.'}
        {state === 'denied' && 'Microphone permission was denied.'}
        {state === 'error' && 'Could not open microphone.'}
      </div>

      <div className="flex gap-3">
        {state !== 'live' ? (
          <button onClick={start} className="px-5 py-2 rounded-full font-semibold" style={{ background: '#FF7200', color: '#FFF' }}>Start</button>
        ) : (
          <button onClick={stop} className="px-5 py-2 rounded-full font-semibold" style={{ background: '#C0392B', color: '#FFF' }}>End preview</button>
        )}
      </div>

      <div style={{ fontSize: 10, color: '#9AA0AE', textAlign: 'center', maxWidth: 280 }}>
        Outbound calling needs signalling (not wired in this build).
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Video call preview — real getUserMedia(video+audio), local self-view.
// Honest: no remote peer in this build.
// ---------------------------------------------------------------------------
function VideoCallView() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<'idle' | 'requesting' | 'live' | 'denied' | 'error'>('idle');
  const streamRef = useRef<MediaStream | null>(null);

  async function start() {
    setState('requesting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: true });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => {});
      }
      setState('live');
    } catch (err) {
      const name = (err as { name?: string }).name;
      setState(name === 'NotAllowedError' ? 'denied' : 'error');
    }
  }

  function stop() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState('idle');
  }

  useEffect(() => () => stop(), []);

  return (
    <div className="flex-1 flex flex-col px-4 py-3 gap-3 min-h-0">
      <div style={{ position: 'relative', flex: 1, minHeight: 0, width: '100%', borderRadius: 16, overflow: 'hidden', background: '#000', border: '2px solid #FF7200' }}>
        <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        {state !== 'live' && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.65)', fontSize: 12 }}>
            {state === 'requesting' && 'Requesting camera…'}
            {state === 'idle' && 'Camera off'}
            {state === 'denied' && 'Camera permission denied'}
            {state === 'error' && 'Camera unavailable'}
          </div>
        )}
      </div>

      <div className="flex justify-center gap-3 shrink-0">
        {state !== 'live' ? (
          <button onClick={start} className="px-5 py-2 rounded-full font-semibold" style={{ background: '#FF7200', color: '#FFF' }}>Start camera</button>
        ) : (
          <button onClick={stop} className="px-5 py-2 rounded-full font-semibold" style={{ background: '#C0392B', color: '#FFF' }}>End preview</button>
        )}
      </div>

      <div className="shrink-0" style={{ fontSize: 10, color: '#9AA0AE', textAlign: 'center', maxWidth: 320, margin: '0 auto' }}>
        Local preview only — outbound video needs signalling (not wired).
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Camera — getUserMedia + still capture to data URL
// ---------------------------------------------------------------------------
function CameraView({ onCapture }: { onCapture: (dataUrl: string) => void }) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<'idle' | 'requesting' | 'live' | 'denied' | 'error'>('idle');
  const streamRef = useRef<MediaStream | null>(null);

  async function start() {
    setState('requesting');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
      streamRef.current = s;
      if (videoRef.current) {
        videoRef.current.srcObject = s;
        await videoRef.current.play().catch(() => {});
      }
      setState('live');
    } catch (err) {
      const name = (err as { name?: string }).name;
      setState(name === 'NotAllowedError' ? 'denied' : 'error');
    }
  }

  function stop() {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState('idle');
  }

  function capture() {
    const v = videoRef.current;
    if (!v || state !== 'live') return;
    const canvas = document.createElement('canvas');
    // Downscale for sane JSON-store size.
    const maxW = 800;
    const scale = Math.min(1, maxW / v.videoWidth);
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
    stop();
    onCapture(dataUrl);
  }

  useEffect(() => () => stop(), []);

  return (
    <div className="flex-1 flex flex-col px-4 py-3 gap-3 min-h-0">
      <div style={{ position: 'relative', flex: 1, minHeight: 0, width: '100%', borderRadius: 16, overflow: 'hidden', background: '#000', border: '2px solid #FF7200' }}>
        <video ref={videoRef} playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        {state !== 'live' && (
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', color: 'rgba(255,255,255,0.65)', fontSize: 12 }}>
            {state === 'requesting' && 'Requesting camera…'}
            {state === 'idle' && 'Camera off'}
            {state === 'denied' && 'Camera permission denied'}
            {state === 'error' && 'Camera unavailable'}
          </div>
        )}
      </div>

      <div className="flex justify-center gap-3 shrink-0">
        {state !== 'live' ? (
          <button onClick={start} className="px-5 py-2 rounded-full font-semibold" style={{ background: '#FF7200', color: '#FFF' }}>Start camera</button>
        ) : (
          <>
            <button onClick={capture} className="px-5 py-2 rounded-full font-semibold border border-ink-200" style={{ background: '#FFF', color: '#1F2430' }}>Capture &amp; send</button>
            <button onClick={stop} className="px-5 py-2 rounded-full font-semibold" style={{ background: '#C0392B', color: '#FFF' }}>Stop</button>
          </>
        )}
      </div>

      <div className="shrink-0" style={{ fontSize: 10, color: '#9AA0AE', textAlign: 'center' }}>
        Captured photo is sent into the chat as a message attachment.
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Icons — mirror source nexapp/_client.tsx exactly
// ---------------------------------------------------------------------------
function PhoneIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M4.5 3.5a2 2 0 0 1 2-2h2.4a1 1 0 0 1 .97.76l1.18 4.72a1 1 0 0 1-.5 1.13l-1.9 1.03a13 13 0 0 0 5.72 5.72l1.03-1.9a1 1 0 0 1 1.13-.5l4.72 1.18a1 1 0 0 1 .76.97V18a2 2 0 0 1-2 2A17.5 17.5 0 0 1 4.5 3.5z" fill="currentColor" />
    </svg>
  );
}
function VideoIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <rect x="2" y="6" width="14" height="12" rx="2.5" fill="currentColor" />
      <path d="M16 10.5v3l4.3 2.4a1 1 0 0 0 1.5-.87V9a1 1 0 0 0-1.5-.87L16 10.5z" fill="currentColor" />
    </svg>
  );
}
function CameraIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M9 3.5 7.7 5.5H4.5A2.5 2.5 0 0 0 2 8v10a2.5 2.5 0 0 0 2.5 2.5h15A2.5 2.5 0 0 0 22 18V8a2.5 2.5 0 0 0-2.5-2.5h-3.2L15 3.5H9z" fill="currentColor" />
      <circle cx="12" cy="13" r="4" fill="#EAE6DD" />
    </svg>
  );
}

// ---------------------------------------------------------------------------
// CallCentreTriggerButton — the phone-handset button that sits LEFT of
// the chat text input in every compose row. Exported so both
// PersonalDestination.ChatView and InboxClient.Thread can reuse it.
// ---------------------------------------------------------------------------
export function CallCentreTriggerButton({ onClick, ariaLabel = 'Open Call Centre' }: { onClick: () => void; ariaLabel?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="shrink-0 w-10 h-10 grid place-items-center rounded-full bg-ink-900 hover:bg-ink-800 text-white shadow-[0_4px_12px_rgba(10,11,16,0.25)] transition"
      title="Call Centre"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    </button>
  );
}
