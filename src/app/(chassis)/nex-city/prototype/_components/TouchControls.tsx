'use client';

import { useEffect, useRef } from 'react';

type PlayerInput = { forward: number; strafe: number };

type LookCallback = (deltaYaw: number, deltaPitch: number) => void;

/**
 * Mobile / touch controls:
 *  - Bottom-left virtual joystick drives forward + strafe (8-way).
 *  - Right-hand touch-drag drives camera yaw/pitch via LookCallback.
 *  - Single-tap on the scene (not on joystick) is consumed by 3D onClick picking.
 */
export function TouchControls({
  inputRef,
  onLookDelta,
  enabled,
}: {
  inputRef: React.MutableRefObject<PlayerInput>;
  onLookDelta: LookCallback;
  enabled: boolean;
}) {
  const stickRef = useRef<HTMLDivElement>(null);
  const knobRef = useRef<HTMLDivElement>(null);
  const activeStickTouchId = useRef<number | null>(null);
  const stickCentre = useRef<{ x: number; y: number } | null>(null);
  const lookTouchId = useRef<number | null>(null);
  const lookLast = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!enabled) return;
    const onTouchStart = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        const el = document.elementFromPoint(t.clientX, t.clientY);
        if (stickRef.current && stickRef.current.contains(el)) {
          activeStickTouchId.current = t.identifier;
          const rect = stickRef.current.getBoundingClientRect();
          stickCentre.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
          updateStick(t.clientX, t.clientY);
          e.preventDefault();
        } else if (lookTouchId.current === null) {
          // treat as look drag, but give the tap a chance to register a click on a shop
          lookTouchId.current = t.identifier;
          lookLast.current = { x: t.clientX, y: t.clientY };
        }
      }
    };
    const onTouchMove = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === activeStickTouchId.current) {
          updateStick(t.clientX, t.clientY);
          e.preventDefault();
        } else if (t.identifier === lookTouchId.current && lookLast.current) {
          const dx = t.clientX - lookLast.current.x;
          const dy = t.clientY - lookLast.current.y;
          lookLast.current = { x: t.clientX, y: t.clientY };
          // yaw rotates around Y: positive dx → look right → decrease yaw
          onLookDelta(-dx * 0.003, -dy * 0.003);
        }
      }
    };
    const onTouchEnd = (e: TouchEvent) => {
      for (const t of Array.from(e.changedTouches)) {
        if (t.identifier === activeStickTouchId.current) {
          activeStickTouchId.current = null;
          stickCentre.current = null;
          inputRef.current.forward = 0;
          inputRef.current.strafe = 0;
          resetKnob();
        } else if (t.identifier === lookTouchId.current) {
          lookTouchId.current = null;
          lookLast.current = null;
        }
      }
    };
    const updateStick = (cx: number, cy: number) => {
      const c = stickCentre.current;
      if (!c) return;
      const maxR = 56;
      let dx = cx - c.x;
      let dy = cy - c.y;
      const r = Math.sqrt(dx * dx + dy * dy);
      if (r > maxR) {
        dx = (dx / r) * maxR;
        dy = (dy / r) * maxR;
      }
      if (knobRef.current) {
        knobRef.current.style.transform = `translate(${dx}px, ${dy}px)`;
      }
      // forward = -dy (up on screen → forward), strafe = dx
      inputRef.current.forward = Math.max(-1, Math.min(1, -dy / maxR));
      inputRef.current.strafe = Math.max(-1, Math.min(1, dx / maxR));
    };
    const resetKnob = () => {
      if (knobRef.current) {
        knobRef.current.style.transform = 'translate(0px, 0px)';
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: false });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [enabled, inputRef, onLookDelta]);

  if (!enabled) return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-[200] select-none">
      {/* Virtual joystick */}
      <div
        ref={stickRef}
        className="pointer-events-auto absolute bottom-7 left-7 h-32 w-32 rounded-full border border-white/40 bg-white/10 backdrop-blur-sm"
        style={{ touchAction: 'none' }}
      >
        <div
          ref={knobRef}
          className="absolute left-1/2 top-1/2 h-14 w-14 -translate-x-1/2 -translate-y-1/2 rounded-full border border-white/60 bg-white/70 shadow-lg"
        />
        <div className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 text-[10px] font-bold uppercase tracking-widest text-white/80">
          Move
        </div>
      </div>
      {/* Forward + back quick buttons (alternative to joystick) */}
      <div className="pointer-events-auto absolute bottom-7 right-7 flex flex-col gap-2">
        <button
          type="button"
          className="h-14 w-14 rounded-full border border-white/40 bg-black/40 text-2xl text-white shadow-lg active:bg-black/60"
          onTouchStart={(e) => {
            e.preventDefault();
            inputRef.current.forward = 1;
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            inputRef.current.forward = 0;
          }}
        >
          ↑
        </button>
        <button
          type="button"
          className="h-14 w-14 rounded-full border border-white/40 bg-black/40 text-2xl text-white shadow-lg active:bg-black/60"
          onTouchStart={(e) => {
            e.preventDefault();
            inputRef.current.forward = -1;
          }}
          onTouchEnd={(e) => {
            e.preventDefault();
            inputRef.current.forward = 0;
          }}
        >
          ↓
        </button>
      </div>
      <div className="pointer-events-none absolute right-28 top-1/2 -translate-y-1/2 text-[10px] font-bold uppercase tracking-widest text-white/60">
        Drag to look
      </div>
    </div>
  );
}
