/**
 * useLongPress — 3-second hold detector with cancel-on-move/scroll.
 *
 * Returns pointer event handlers that can be spread onto a DOM node.
 * Fires `onLongPress` after `holdMs` of continuous contact; cancels
 * if the pointer moves more than `cancelPxThreshold`, the page
 * scrolls, or the pointer leaves the node.
 *
 * Owner-sealed constants (2026-12-21):
 *   holdMs             = 3000ms   — intentional, must be deliberate
 *   cancelPxThreshold  = 12px     — tolerates finger jitter, catches
 *                                   scroll/pan intent
 */
import { useCallback, useEffect, useRef } from 'react';

export interface UseLongPressOptions {
  onLongPress: () => void;
  holdMs?: number;
  cancelPxThreshold?: number;
}

export function useLongPress({
  onLongPress,
  holdMs = 3000,
  cancelPxThreshold = 12,
}: UseLongPressOptions) {
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const firedRef = useRef(false);

  const cancel = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    startRef.current = null;
    firedRef.current = false;
  }, []);

  // Any scroll on the page cancels an in-flight hold — treat page
  // motion as a signal the user is actually panning, not pressing.
  useEffect(() => {
    const onScroll = () => cancel();
    window.addEventListener('scroll', onScroll, { passive: true, capture: true });
    return () => window.removeEventListener('scroll', onScroll, { capture: true });
  }, [cancel]);

  const onPointerDown = useCallback((e: React.PointerEvent) => {
    firedRef.current = false;
    startRef.current = { x: e.clientX, y: e.clientY };
    if (timerRef.current) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      firedRef.current = true;
      onLongPress();
    }, holdMs);
  }, [holdMs, onLongPress]);

  const onPointerMove = useCallback((e: React.PointerEvent) => {
    const start = startRef.current;
    if (!start) return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (dx * dx + dy * dy > cancelPxThreshold * cancelPxThreshold) {
      cancel();
    }
  }, [cancelPxThreshold, cancel]);

  const onPointerUp = useCallback(() => cancel(), [cancel]);
  const onPointerCancel = useCallback(() => cancel(), [cancel]);
  const onPointerLeave = useCallback(() => cancel(), [cancel]);

  // Suppress the default context menu on long-press — some browsers
  // raise it after a long touch and would otherwise clash with the
  // save-confirm UI.
  const onContextMenu = useCallback((e: React.MouseEvent) => {
    if (firedRef.current) e.preventDefault();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onPointerLeave,
    onContextMenu,
  };
}
