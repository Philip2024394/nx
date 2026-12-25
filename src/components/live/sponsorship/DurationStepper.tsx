'use client';

/**
 * NEX Live — day-based duration stepper (owner-sealed 2026-12-24).
 *
 * Replaces the retired 1/2/3-month package cards. A [−] N [+] stepper
 * bounded by `SPONSOR_DURATION_MIN_DAYS..SPONSOR_DURATION_MAX_DAYS` with
 * direct numeric entry. Press-and-hold auto-increments after a short
 * delay. Out-of-range values clamp silently; non-numeric entries are
 * rejected without overwriting the last valid value.
 *
 * This is a controlled component — the parent owns `value` and reacts
 * to `onChange`. The stepper does not read or write any global state.
 *
 * Accessibility: exposed as an `input[type=number]` with a label so it
 * is keyboard-navigable; the +/- buttons are labelled and reachable by
 * `Tab`. ARIA live region reports the current days count to screen
 * readers when it changes via the buttons.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SPONSOR_DURATION_MAX_DAYS,
  SPONSOR_DURATION_MIN_DAYS,
} from '@/lib/live/sponsorship/config';

export interface DurationStepperProps {
  readonly value: number;
  readonly onChange: (next: number) => void;
  readonly min?: number;
  readonly max?: number;
  readonly disabled?: boolean;
}

/** Auto-repeat tuning for press-and-hold. */
const HOLD_INITIAL_DELAY_MS = 350;
const HOLD_REPEAT_MS = 65;

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  const i = Math.floor(n);
  if (i < min) return min;
  if (i > max) return max;
  return i;
}

export function DurationStepper({
  value,
  onChange,
  min = SPONSOR_DURATION_MIN_DAYS,
  max = SPONSOR_DURATION_MAX_DAYS,
  disabled,
}: DurationStepperProps) {
  const [text, setText] = useState<string>(String(value));
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;

  // Keep the text input in sync when the parent changes `value`
  // externally (e.g. via deep link).
  useEffect(() => {
    setText(String(value));
  }, [value]);

  const bump = useCallback(
    (delta: number) => {
      const next = clamp(valueRef.current + delta, min, max);
      if (next !== valueRef.current) onChange(next);
    },
    [max, min, onChange],
  );

  const stopHold = useCallback(() => {
    if (holdTimerRef.current !== null) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (holdIntervalRef.current !== null) {
      clearInterval(holdIntervalRef.current);
      holdIntervalRef.current = null;
    }
  }, []);

  const startHold = useCallback(
    (delta: number) => {
      stopHold();
      bump(delta);
      holdTimerRef.current = setTimeout(() => {
        holdIntervalRef.current = setInterval(() => bump(delta), HOLD_REPEAT_MS);
      }, HOLD_INITIAL_DELAY_MS);
    },
    [bump, stopHold],
  );

  // Clean up timers on unmount.
  useEffect(() => stopHold, [stopHold]);

  const handleTextCommit = useCallback(() => {
    const parsed = Number.parseInt(text, 10);
    if (!Number.isFinite(parsed)) {
      // Reject: snap back to the current value.
      setText(String(value));
      return;
    }
    const next = clamp(parsed, min, max);
    if (next !== value) onChange(next);
    setText(String(next));
  }, [max, min, onChange, text, value]);

  const atMin = value <= min;
  const atMax = value >= max;

  return (
    <div
      className="flex flex-col gap-1"
      data-testid="duration-stepper"
    >
      <label
        htmlFor="duration-stepper-input"
        className="text-[11px] font-semibold uppercase tracking-wide text-gray-500"
      >
        Campaign duration
      </label>
      <div className="flex items-center gap-2">
        <button
          type="button"
          aria-label="Decrease days"
          data-testid="duration-stepper-dec"
          disabled={disabled || atMin}
          onPointerDown={(e) => {
            if (disabled || atMin) return;
            e.preventDefault();
            (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
            startHold(-1);
          }}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black text-xl font-bold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          −
        </button>
        <input
          id="duration-stepper-input"
          type="number"
          inputMode="numeric"
          min={min}
          max={max}
          step={1}
          disabled={disabled}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onBlur={handleTextCommit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') handleTextCommit();
          }}
          aria-live="polite"
          data-testid="duration-stepper-input"
          className="h-10 w-20 rounded-lg border border-gray-300 bg-white px-2 text-center text-base font-bold tabular-nums text-gray-900 focus:border-gray-900 focus:outline-none"
        />
        <button
          type="button"
          aria-label="Increase days"
          data-testid="duration-stepper-inc"
          disabled={disabled || atMax}
          onPointerDown={(e) => {
            if (disabled || atMax) return;
            e.preventDefault();
            (e.currentTarget as HTMLButtonElement).setPointerCapture(e.pointerId);
            startHold(1);
          }}
          onPointerUp={stopHold}
          onPointerCancel={stopHold}
          onPointerLeave={stopHold}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-black text-xl font-bold text-white shadow-sm disabled:cursor-not-allowed disabled:opacity-40"
        >
          +
        </button>
        <span className="text-sm text-gray-600">days</span>
      </div>
      <p className="text-[10px] text-gray-500">
        Range: {min}–{max} days. Price locks on the day you confirm.
      </p>
    </div>
  );
}
