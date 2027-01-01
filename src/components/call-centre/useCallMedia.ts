'use client';
/**
 * useCallMedia — owner of the local MediaStream for a call stage.
 *
 * Why this exists:
 *   The NX Call Centre page needs real getUserMedia (mic + optional
 *   camera) with front/back flip, mute, camera-off, and clean teardown
 *   on route change. Centralising it here keeps the page components
 *   declarative and prevents stream leaks on fast navigation.
 *
 * Honest scope (NX has no Supabase signalling yet):
 *   This hook owns LOCAL media only. It does not open any RTCPeerConnection,
 *   does not touch Supabase Realtime, and does not send anything over the
 *   network. The stage UI that consumes this hook labels the "remote" tiles
 *   with a honest "waiting for peer — signalling not wired" state until a
 *   real signalling layer lands.
 */
import { useCallback, useEffect, useRef, useState } from 'react';

export type CallMediaKind = 'audio' | 'video';
export type CallFacingMode = 'user' | 'environment';
export type CallMediaStatus =
  | 'idle'
  | 'requesting'
  | 'live'
  | 'denied'
  | 'error';

export interface UseCallMediaOptions {
  kind: CallMediaKind;
  /** When true (default), opens the stream on mount. */
  autoStart?: boolean;
  /** Initial camera facing (video calls only). */
  initialFacing?: CallFacingMode;
}

export interface UseCallMediaReturn {
  stream: MediaStream | null;
  status: CallMediaStatus;
  muted: boolean;
  cameraOff: boolean;
  facing: CallFacingMode;
  /** Audio level 0..1 — updated via requestAnimationFrame while live. */
  level: number;
  /** Error message from the last failed start, if any. */
  errorMessage: string | null;
  start: () => Promise<void>;
  stop: () => void;
  toggleMute: () => void;
  toggleCameraOff: () => void;
  /** Flip front/back camera. Only meaningful when kind === 'video'. */
  flipCamera: () => Promise<void>;
}

export function useCallMedia(opts: UseCallMediaOptions): UseCallMediaReturn {
  const { kind, autoStart = true, initialFacing = 'user' } = opts;

  const [stream, setStream] = useState<MediaStream | null>(null);
  const [status, setStatus] = useState<CallMediaStatus>('idle');
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facing, setFacing] = useState<CallFacingMode>(initialFacing);
  const [level, setLevel] = useState(0);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);

  const stopLevelLoop = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => undefined);
      audioCtxRef.current = null;
    }
    setLevel(0);
  }, []);

  const attachLevelLoop = useCallback((s: MediaStream) => {
    try {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AC) return;
      const ctx = new AC();
      audioCtxRef.current = ctx;
      const src = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);
      const tick = () => {
        analyser.getByteFrequencyData(data);
        let sum = 0;
        for (let i = 0; i < data.length; i++) sum += data[i] ?? 0;
        setLevel(Math.min(1, sum / data.length / 128));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      /* non-fatal — level meter is cosmetic */
    }
  }, []);

  const stop = useCallback(() => {
    stopLevelLoop();
    const s = streamRef.current;
    if (s) {
      for (const t of s.getTracks()) t.stop();
    }
    streamRef.current = null;
    setStream(null);
    setStatus('idle');
    setMuted(false);
    setCameraOff(false);
  }, [stopLevelLoop]);

  const start = useCallback(async () => {
    if (streamRef.current) return;
    setStatus('requesting');
    setErrorMessage(null);
    try {
      const constraints: MediaStreamConstraints =
        kind === 'video'
          ? { audio: true, video: { facingMode: facing } }
          : { audio: true, video: false };
      const s = await navigator.mediaDevices.getUserMedia(constraints);
      streamRef.current = s;
      setStream(s);
      attachLevelLoop(s);
      setStatus('live');
    } catch (err) {
      const name = (err as { name?: string }).name;
      setStatus(name === 'NotAllowedError' ? 'denied' : 'error');
      setErrorMessage(
        err instanceof Error ? err.message : 'media capture failed',
      );
    }
  }, [kind, facing, attachLevelLoop]);

  const toggleMute = useCallback(() => {
    const s = streamRef.current;
    if (!s) return;
    setMuted((prev) => {
      const next = !prev;
      for (const t of s.getAudioTracks()) t.enabled = !next;
      return next;
    });
  }, []);

  const toggleCameraOff = useCallback(() => {
    const s = streamRef.current;
    if (!s) return;
    setCameraOff((prev) => {
      const next = !prev;
      for (const t of s.getVideoTracks()) t.enabled = !next;
      return next;
    });
  }, []);

  const flipCamera = useCallback(async () => {
    if (kind !== 'video') return;
    const s = streamRef.current;
    if (!s) return;
    const nextFacing: CallFacingMode = facing === 'user' ? 'environment' : 'user';
    try {
      const fresh = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: nextFacing },
      });
      const newTrack = fresh.getVideoTracks()[0];
      if (!newTrack) {
        for (const t of fresh.getTracks()) t.stop();
        return;
      }
      // Stop + remove old video tracks
      for (const t of s.getVideoTracks()) {
        t.stop();
        s.removeTrack(t);
      }
      s.addTrack(newTrack);
      // Respect current cameraOff state
      newTrack.enabled = !cameraOff;
      setFacing(nextFacing);
      // Fresh stream only carried the video track — drop its stream shell
    } catch {
      /* flip unavailable on this device — leave facing unchanged */
    }
  }, [kind, facing, cameraOff]);

  useEffect(() => {
    if (autoStart) {
      void start();
    }
    return () => {
      stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return {
    stream,
    status,
    muted,
    cameraOff,
    facing,
    level,
    errorMessage,
    start,
    stop,
    toggleMute,
    toggleCameraOff,
    flipCamera,
  };
}
