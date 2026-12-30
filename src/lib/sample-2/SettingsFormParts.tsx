/**
 * Sample 2 — shared form primitives for the owner settings area.
 *
 * Owner directive 2026-12-30: the single big settings form was split
 * into a hub + sub-pages (shop setup / app URL / contact). The hub and
 * each sub-page reuse the exact same Section / TextField / TextArea
 * styling, so the primitives moved here to avoid duplication.
 *
 * No state, no storage — pure presentational components.
 */
'use client';

import type { ReactNode } from 'react';

export function SettingsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
      <div className="text-[10.5px] font-semibold uppercase tracking-wider text-orange-300/90">
        {title}
      </div>
      {children}
    </section>
  );
}

export function SettingsTextField({
  label,
  value,
  setValue,
  placeholder,
  type = 'text',
  max,
  error,
  hint,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  type?: string;
  max: number;
  error?: string;
  hint?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
      <input
        type={type}
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={max}
        className={
          'rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset transition-shadow focus:outline-none ' +
          (error
            ? 'ring-rose-400/60 focus:ring-rose-400/80'
            : 'ring-white/15 focus:ring-orange-400/60')
        }
      />
      {error ? (
        <span className="text-[10.5px] text-rose-300">{error}</span>
      ) : hint ? (
        <span className="text-[10px] text-white/45">{hint}</span>
      ) : null}
    </label>
  );
}

export function SettingsTextArea({
  label,
  value,
  setValue,
  placeholder,
  max,
  rows = 3,
  error,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  max: number;
  rows?: number;
  error?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="flex items-center justify-between text-[10px] font-semibold uppercase tracking-wider text-white/55">
        <span>{label}</span>
        <span className="text-white/35">
          {value.length}/{max}
        </span>
      </span>
      <textarea
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={max}
        rows={rows}
        className={
          'resize-none rounded-xl bg-black/50 px-3 py-2 text-[12.5px] leading-snug text-white placeholder:text-white/30 ring-1 ring-inset transition-shadow focus:outline-none ' +
          (error
            ? 'ring-rose-400/60 focus:ring-rose-400/80'
            : 'ring-white/15 focus:ring-orange-400/60')
        }
      />
      {error && <span className="text-[10.5px] text-rose-300">{error}</span>}
    </label>
  );
}
