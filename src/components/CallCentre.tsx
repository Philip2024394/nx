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
import CallStageClient from './call-centre/CallStageClient';
import StatsPills from './call-centre/StatsPills';
import LowBatteryBanner from './call-centre/LowBatteryBanner';
import { useCallDiagnostics } from './call-centre/useBatteryEstimate';
import type { AddToCallContact } from './call-centre/AddToCallModal';

type View = 'menu' | 'voice' | 'video' | 'camera';

interface Props {
  open: boolean;
  onClose: () => void;
  /** Called when the user captures a photo in the Camera view. */
  onCapture?: (dataUrl: string) => void;
  /** Peer display name for header context. */
  peerName?: string;
  /** Self name shown on the primary tile of the call stage. */
  selfName?: string;
  /** Self profile image, if available. */
  selfImageUrl?: string | null;
  /** Contact pool for the Add-to-call modal. */
  contacts?: readonly AddToCallContact[];
}

export default function CallCentre({
  open,
  onClose,
  onCapture,
  peerName,
  selfName = 'You',
  selfImageUrl = null,
  contacts = [],
}: Props) {
  const [view, setView] = useState<View>('menu');

  // Reset to menu whenever the panel is reopened.
  useEffect(() => { if (open) setView('menu'); }, [open]);

  if (!open) return null;

  // Video uses the FULL CallStageClient (7-button control bar,
  // Add-to-call modal, Chat / Participants / More sheets, Flip camera).
  // Voice keeps the original preview — orange halo + live mic-level
  // meter — because the owner found that pass "perfect" and asked to
  // restore it after the Call Centre rework.
  if (view === 'video') {
    return (
      <CallStageClient
        mediaType="video"
        selfName={selfName}
        selfImageUrl={selfImageUrl}
        contacts={contacts}
        onExit={onClose}
        onBack={() => setView('menu')}
      />
    );
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Call Centre"
      // Owner directive 2026-12-29 — strip the top bar (arrow + X
      // removed). Dialog adopts the same tinted-black + orange ambient
      // treatment used by the Call Centre tiles and the Live sliders so
      // the whole surface reads as one theme. Each sub-view includes
      // its own themed Back / Close affordance.
      //
      // Owner directive 2026-12-31: push content below the iPhone
      // dynamic island / notch and physical safe-area inset. On
      // desktop (PhoneFrame) the island sits at `top-2 h-[22px]` on
      // z-30, so ~36px of padding clears it with a small breathing
      // gap; on a real iOS device `env(safe-area-inset-top)` kicks in
      // on top of that. Mirrors the `headerPadTop` pattern that
      // other (chassis) children use.
      //
      // Owner directive 2026-12-31 (follow-up): let the home
      // waterfront wallpaper peek through so the Call Centre feels
      // layered over the home surface, not a disconnected modal.
      // Base gradient is translucent (black/70 → black/90 → black/95)
      // — dark enough that the voice-level meter glow and the video
      // self-view still read with high contrast, light enough that
      // the skyline silhouette behind remains visible.
      className="absolute inset-0 z-30 flex flex-col bg-gradient-to-b from-black/70 via-black/90 to-black/95 text-white backdrop-blur-sm"
      style={{
        fontFamily: 'Inter, ui-sans-serif, system-ui, sans-serif',
        paddingTop: 'max(36px, env(safe-area-inset-top))',
      }}
    >
      {view === 'menu' && <MenuView onPick={setView} peerName={peerName} onClose={onClose} />}
      {view === 'voice' && <VoiceCallView onBack={() => setView('menu')} />}
      {view === 'camera' && <CameraView onBack={() => setView('menu')} onCapture={(d) => { onCapture?.(d); onClose(); }} />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Menu — the 3-tile decision page, faithful to source _client.tsx
// ---------------------------------------------------------------------------
function MenuView({ onPick, peerName, onClose }: { onPick: (v: View) => void; peerName?: string; onClose: () => void }) {
  // Owner directive 2026-12-29 — adopt the NEX Directory tile language
  // and drop the soft brand-tint container so the tiles sit directly
  // on the page background (same pass we did on Settings / Packages).
  return (
    <div className="flex-1 min-h-0 overflow-hidden px-3 py-2 flex flex-col">
      {/* Hero — unchanged scale (icon 36, h2 15) so the panel still
          fits the chat container without scrolling. Colours moved to
          white / ink-300 for the dark surface. */}
      <div style={{ textAlign: 'center', margin: '0 0 8px' }}>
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
        <h2 className="m-0 text-[15px] font-extrabold tracking-tight text-white">Call Centre</h2>
        {peerName && (
          <p className="mx-auto mt-0.5 max-w-[380px] text-[11px] leading-snug text-ink-300">
            Connect with {peerName}
          </p>
        )}
      </div>

      {/* Honest stats row — talk time (clock arithmetic, idle on menu)
          + battery (real on Chromium, literal `Unavailable` on iOS
          Safari / Firefox). Sealed under PIC Launch-2 honesty
          constraints 2026-12-31: never interpolate, never estimate. */}
      <div className="mb-2">
        <StatsPills callStartedAt={null} compact />
      </div>

      {/* Tiles stacked directly on the page — background container
          removed per owner directive 2026-12-29. */}
      <div role="list" aria-label="Call Centre choices" className="flex flex-col gap-2">
        <Tile icon={<PhoneIcon />} label="Voice call" subtitle="Preview your microphone" onClick={() => onPick('voice')} />
        <Tile icon={<VideoIcon />} label="Video call" subtitle="Preview your camera" onClick={() => onPick('video')} />
        <Tile icon={<CameraIcon />} label="Camera" subtitle="Take a photo and send it in chat" onClick={() => onPick('camera')} />
      </div>

      {/* Themed close replaces the former top-bar X */}
      <div className="mt-2 flex justify-center">
        <button
          type="button"
          onClick={onClose}
          className="rounded-full bg-black/50 ring-1 ring-brand-500/40 text-white px-5 py-1.5 text-xs font-semibold hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          Close
        </button>
      </div>

      {/* Single-line footer so the panel never needs to scroll */}
      <div className="mt-auto pt-1.5 text-center text-[9px] text-ink-400 leading-tight">
        Preview of local devices only — peer-to-peer calling is not wired in this build.
      </div>
    </div>
  );
}

function Tile({ icon, label, subtitle, onClick }: { icon: React.ReactNode; label: string; subtitle: string; onClick: () => void }) {
  // NEX Directory tile language — same chrome used on Settings HubLink
  // and the Packages tiles: tinted-black panel with an orange rim and
  // an orange ambient glow that intensifies on hover.
  return (
    <button
      type="button"
      onClick={onClick}
      role="listitem"
      aria-label={`${label} · ${subtitle}`}
      className={
        'group w-full flex items-center gap-3 rounded-2xl border-2 border-brand-500/80 ' +
        'bg-gradient-to-b from-ink-700 via-ink-800 to-black text-white ' +
        'px-3.5 py-3 text-left min-h-[56px] transition active:translate-y-px ' +
        'shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)] ' +
        'hover:border-brand-500 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.12),0_5px_14px_rgba(255,114,0,0.35)] ' +
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40'
      }
    >
      <span
        aria-hidden
        className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)] transition-transform group-hover:scale-105"
      >
        {icon}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-bold tracking-tight text-white leading-tight">{label}</span>
        <span className="text-[11px] text-ink-300 leading-snug">{subtitle}</span>
      </span>
      <svg
        aria-hidden
        viewBox="0 0 24 24"
        className="h-5 w-5 shrink-0 text-brand-400 transition-transform group-hover:translate-x-0.5"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M9 6l6 6-6 6" />
      </svg>
    </button>
  );
}

// ---------------------------------------------------------------------------
// Voice call preview — real getUserMedia(audio), live level meter.
// Honest: no remote peer in this build.
// ---------------------------------------------------------------------------
function VoiceCallView({ onBack }: { onBack: () => void }) {
  const [state, setState] = useState<'idle' | 'requesting' | 'live' | 'denied' | 'error'>('idle');
  const [level, setLevel] = useState(0);
  // `startedAt` is captured at the exact moment the mic stream is live.
  // Talk-time pill ticks from this timestamp; cleared on stop/unmount.
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const ctxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  // Passive battery-aware diagnostics, scoped to this VOICE call. The
  // hook resets its drain samples when mode / active / charging flip,
  // so voice drain history never contaminates a later video estimate.
  const diag = useCallDiagnostics({ active: state === 'live', mode: 'voice' });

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
      setStartedAt(Date.now());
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
    setStartedAt(null);
    setState('idle');
  }

  useEffect(() => () => stop(), []);

  return (
    <div className="flex-1 flex flex-col px-4 py-3 gap-4 min-h-0">
      {/* Honest stats row — ticks live from mic-go-live timestamp.
          Battery + measured call-time estimate are sourced from the
          VOICE-scoped diagnostics hook. The 3rd pill is omitted when
          no call is live (estimate.status === 'idle'). */}
      <StatsPills
        callStartedAt={startedAt}
        compact
        battery={diag.battery}
        estimate={diag.estimate}
      />

      {/* Low-battery banner — only fires at ≤20% and not charging.
          Passive: no effect on the mic stream or call lifecycle. */}
      <LowBatteryBanner battery={diag.battery} estimate={diag.estimate} callMode="voice" />

      <div className="flex-1 flex flex-col items-center justify-center gap-5 min-h-0">
        <h3 className="text-sm font-bold tracking-tight text-white">Voice call</h3>

      <div
        className="grid place-items-center rounded-full"
        style={{
          width: 110,
          height: 110,
          background: 'linear-gradient(140deg, #FF7200, #66300A)',
          boxShadow: `0 0 ${20 + level * 60}px rgba(255,114,0,${0.3 + level * 0.5})`,
        }}
      >
        <svg width="54" height="54" viewBox="0 0 24 24" fill="#FFF">
          <path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 6 6.92V21h2v-3.08A7 7 0 0 0 19 11h-2a5 5 0 0 1-10 0H5z" />
        </svg>
      </div>

      <div className="w-full max-w-[240px] h-1.5 rounded-full bg-white/10 overflow-hidden ring-1 ring-brand-500/20">
        <div className="h-full bg-brand-500" style={{ width: `${level * 100}%`, transition: 'width 60ms linear' }} />
      </div>

      <div className="min-h-[20px] text-center text-[13px] text-ink-300">
        {state === 'idle' && 'Tap Start to preview your microphone.'}
        {state === 'requesting' && 'Requesting microphone permission…'}
        {state === 'live' && 'Microphone live — this is a local preview only.'}
        {state === 'denied' && 'Microphone permission was denied.'}
        {state === 'error' && 'Could not open microphone.'}
      </div>

      <div className="flex gap-3">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2 rounded-full text-sm font-semibold bg-black/50 ring-1 ring-brand-500/40 text-white hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          Back
        </button>
        {state !== 'live' ? (
          <button
            type="button"
            onClick={start}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          >
            Start
          </button>
        ) : (
          <button
            type="button"
            onClick={stop}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-red-600 hover:bg-red-500 text-white shadow-[0_2px_8px_rgba(192,57,43,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
          >
            End preview
          </button>
        )}
      </div>

      <div className="max-w-[280px] text-center text-[10px] text-ink-400">
        Outbound calling needs signalling (not wired in this build).
      </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Video call preview — real getUserMedia(video+audio), local self-view.
// Honest: no remote peer in this build.
// ---------------------------------------------------------------------------
function VideoCallView({ onBack }: { onBack: () => void }) {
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
      <h3 className="text-center text-sm font-bold tracking-tight text-white shrink-0">Video call</h3>

      <div className="relative flex-1 min-h-0 w-full rounded-2xl overflow-hidden bg-black border-2 border-brand-500/80 shadow-[0_3px_10px_rgba(255,114,0,0.25)]">
        <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
        {state !== 'live' && (
          <div className="absolute inset-0 grid place-items-center text-xs text-white/65">
            {state === 'requesting' && 'Requesting camera…'}
            {state === 'idle' && 'Camera off'}
            {state === 'denied' && 'Camera permission denied'}
            {state === 'error' && 'Camera unavailable'}
          </div>
        )}
      </div>

      <div className="flex justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2 rounded-full text-sm font-semibold bg-black/50 ring-1 ring-brand-500/40 text-white hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          Back
        </button>
        {state !== 'live' ? (
          <button
            type="button"
            onClick={start}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          >
            Start camera
          </button>
        ) : (
          <button
            type="button"
            onClick={stop}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-red-600 hover:bg-red-500 text-white shadow-[0_2px_8px_rgba(192,57,43,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
          >
            End preview
          </button>
        )}
      </div>

      <div className="shrink-0 mx-auto max-w-[320px] text-center text-[10px] text-ink-400">
        Local preview only — outbound video needs signalling (not wired).
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Camera — getUserMedia + still capture to data URL
// ---------------------------------------------------------------------------
function CameraView({ onBack, onCapture }: { onBack: () => void; onCapture: (dataUrl: string) => void }) {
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
      <h3 className="text-center text-sm font-bold tracking-tight text-white shrink-0">Camera</h3>

      <div className="relative flex-1 min-h-0 w-full rounded-2xl overflow-hidden bg-black border-2 border-brand-500/80 shadow-[0_3px_10px_rgba(255,114,0,0.25)]">
        <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
        {state !== 'live' && (
          <div className="absolute inset-0 grid place-items-center text-xs text-white/65">
            {state === 'requesting' && 'Requesting camera…'}
            {state === 'idle' && 'Camera off'}
            {state === 'denied' && 'Camera permission denied'}
            {state === 'error' && 'Camera unavailable'}
          </div>
        )}
      </div>

      <div className="flex flex-wrap justify-center gap-3 shrink-0">
        <button
          type="button"
          onClick={onBack}
          className="px-5 py-2 rounded-full text-sm font-semibold bg-black/50 ring-1 ring-brand-500/40 text-white hover:bg-black/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
        >
          Back
        </button>
        {state !== 'live' ? (
          <button
            type="button"
            onClick={start}
            className="px-5 py-2 rounded-full text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
          >
            Start camera
          </button>
        ) : (
          <>
            <button
              type="button"
              onClick={capture}
              className="px-5 py-2 rounded-full text-sm font-semibold bg-brand-500 hover:bg-brand-600 text-white shadow-[0_2px_8px_rgba(255,114,0,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
            >
              Capture &amp; send
            </button>
            <button
              type="button"
              onClick={stop}
              className="px-5 py-2 rounded-full text-sm font-semibold bg-red-600 hover:bg-red-500 text-white shadow-[0_2px_8px_rgba(192,57,43,0.45)] focus:outline-none focus-visible:ring-2 focus-visible:ring-red-500/60"
            >
              Stop
            </button>
          </>
        )}
      </div>

      <div className="shrink-0 text-center text-[10px] text-ink-400">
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
      className="shrink-0 w-11 h-11 grid place-items-center rounded-full bg-ink-900 hover:bg-ink-800 text-white shadow-[0_4px_12px_rgba(10,11,16,0.25)] transition"
      title="Call Centre"
    >
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <line x1="12" y1="5" x2="12" y2="19" />
        <line x1="5" y1="12" x2="19" y2="12" />
      </svg>
    </button>
  );
}
