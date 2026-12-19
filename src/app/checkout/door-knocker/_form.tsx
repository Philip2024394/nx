/**
 * Door Knocker configuration form — client-only.
 *
 * State lives entirely in React. Nothing is persisted to the server
 * from this component. The Submit CTA is a disabled `<button>` — the
 * form never POSTs anywhere while purchase is disabled.
 *
 * Owner invariant: this form MUST NOT look like it submitted an
 * order. On click of the disabled CTA, we show a small inline notice
 * (one render-cycle only — no toast, no page redirect, no API call)
 * saying purchase is not available yet. That mirrors the 503 the
 * backing API returns for direct calls.
 */
'use client';

import { useMemo, useState } from 'react';
import {
  DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE,
  formatDoorKnockerPrice,
  type DoorKnockerPackage,
  type DoorKnockerPackageId,
} from '@/lib/door-knocker/pricing';

interface CountryOption {
  code: string;
  name: string;
  flag: string;
  enabled: boolean;
}

export default function DoorKnockerConfigureForm({
  packages,
  countries,
  preselectedId,
}: {
  packages: readonly DoorKnockerPackage[];
  countries: readonly CountryOption[];
  preselectedId: string | null;
}) {
  const defaultId: DoorKnockerPackageId =
    preselectedId === 'starter' || preselectedId === 'professional' || preselectedId === 'elite'
      ? preselectedId
      : 'professional';

  const [selectedId, setSelectedId] = useState<DoorKnockerPackageId>(defaultId);

  // Indonesia is the one enabled option in V1; pre-select it.
  const defaultCountry =
    countries.find((c) => c.enabled)?.code ?? countries[0]?.code ?? 'ID';
  const [country, setCountry] = useState<string>(defaultCountry);

  const [notes, setNotes] = useState<string>('');
  const [showDisabledNotice, setShowDisabledNotice] = useState(false);

  const selected = useMemo(
    () => packages.find((p) => p.id === selectedId) ?? packages[0] ?? null,
    [packages, selectedId],
  );

  const countryEnabled = useMemo(
    () => countries.find((c) => c.code === country)?.enabled === true,
    [country, countries],
  );

  if (!selected) {
    // Catalogue is empty — should never happen in V1 (three tiers are
    // compile-time constants), but keeps the type-system honest.
    return (
      <p className="mt-4 text-sm text-ink-400">
        No Door Knocker packages are available right now.
      </p>
    );
  }

  const canAttemptPurchase = DOOR_KNOCKER_IS_AVAILABLE_FOR_PURCHASE && countryEnabled;
  const notesOver = notes.length > 4000;
  const notesLimitReached = notes.length === 4000;

  return (
    <div className="mt-4 grid lg:grid-cols-[1.1fr_1fr] gap-6">
      {/* ── Package selector ─────────────────────────────────── */}
      <div className="flex flex-col gap-3">
        <fieldset className="contents">
          <legend className="sr-only">Package</legend>
          {packages.map((pkg) => {
            const checked = pkg.id === selectedId;
            return (
              <label
                key={pkg.id}
                className={
                  'relative flex gap-4 cursor-pointer rounded-xl border p-4 transition ' +
                  (checked
                    ? 'border-brand-500 bg-brand-500/5 shadow-[0_12px_30px_-15px_rgba(255,114,0,0.5)]'
                    : 'border-ink-100 bg-white hover:border-ink-200')
                }
              >
                <input
                  type="radio"
                  name="door-knocker-package"
                  value={pkg.id}
                  checked={checked}
                  onChange={() => setSelectedId(pkg.id)}
                  className="sr-only"
                />
                <img
                  src={pkg.imageSrc}
                  alt=""
                  aria-hidden="true"
                  className="w-20 h-20 rounded-lg object-cover shrink-0 border border-ink-100"
                  loading="lazy"
                  decoding="async"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="font-bold text-ink-900">{pkg.name}</div>
                    <div className="text-sm font-black text-ink-900">
                      {formatDoorKnockerPrice(pkg)}
                      <span className="ml-1 text-[9px] uppercase tracking-wider text-ink-400 font-semibold">
                        indicative
                      </span>
                    </div>
                  </div>
                  <p className="mt-1 text-[12px] text-ink-700 leading-relaxed">
                    {pkg.tagline}
                  </p>
                  <p className="mt-1 text-[11px] text-ink-400 italic leading-relaxed">
                    {pkg.envelope}
                  </p>
                </div>
                <span
                  aria-hidden="true"
                  className={
                    'absolute top-3 right-3 w-4 h-4 rounded-full border-2 ' +
                    (checked ? 'border-brand-500 bg-brand-500' : 'border-ink-200')
                  }
                />
              </label>
            );
          })}
        </fieldset>
      </div>

      {/* ── Country + notes + CTA ────────────────────────────── */}
      <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-soft">
        <h3 className="font-bold text-ink-900">Target market</h3>
        <p className="mt-1 text-[12px] text-ink-400 leading-relaxed">
          Door Knocker runs introductions in the country you pick.
          Operational coverage varies by market — the campaign brief
          step lets the NEX team calibrate.
        </p>
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="mt-3 block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          {countries.map((c) => (
            <option key={c.code} value={c.code} disabled={!c.enabled}>
              {c.flag} {c.name}
              {c.enabled ? '' : ' · coming soon'}
            </option>
          ))}
        </select>
        {!countryEnabled && (
          <p className="mt-2 text-[11px] text-ink-400 leading-relaxed">
            This country is temporarily unavailable. Pick another
            market and the NEX team will confirm coverage on the
            campaign brief call.
          </p>
        )}

        <h3 className="mt-6 font-bold text-ink-900">Campaign notes</h3>
        <p className="mt-1 text-[12px] text-ink-400 leading-relaxed">
          Optional. What does success look like for this campaign?
          These notes stay on your device until purchase is live.
        </p>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value.slice(0, 4000))}
          rows={5}
          maxLength={4000}
          placeholder="Example: Introduce my new ceramics collection to design-focused buyers in Jakarta, with a focus on tableware."
          className="mt-3 block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400"
        />
        <div className="mt-1 text-[11px] text-ink-400 text-right">
          {notes.length} / 4000
          {notesLimitReached && !notesOver ? ' · limit reached' : ''}
        </div>

        <div className="mt-6 rounded-xl border border-ink-100 bg-ink-50 p-4 text-[12px] text-ink-700 leading-relaxed">
          <div className="flex items-baseline justify-between">
            <strong className="text-ink-900">{selected.name}</strong>
            <span className="font-black text-ink-900">
              {formatDoorKnockerPrice(selected)}
              <span className="ml-1 text-[9px] uppercase tracking-wider text-ink-400 font-semibold">
                indicative · non-binding
              </span>
            </span>
          </div>
          <p className="mt-1 text-ink-700">{selected.tagline}</p>
          <p className="mt-2 text-[11px] text-ink-400">
            Payment and acceptance together start a 72-hour completion
            window. Nothing starts from this screen.
          </p>
        </div>

        <button
          type="button"
          disabled
          aria-disabled="true"
          onClick={() => {
            // No network call. No state write. No activation.
            // Show the same disabled notice the API would return.
            setShowDisabledNotice(true);
          }}
          className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-md bg-brand-500/90 text-white py-2.5 text-sm font-bold cursor-not-allowed opacity-70"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="2" y="5" width="20" height="14" rx="2"/>
            <path d="M2 10h20"/>
          </svg>
          {canAttemptPurchase ? 'Pay with Stripe' : 'Pay with Stripe — integration pending'}
        </button>

        {showDisabledNotice && (
          <p
            role="status"
            aria-live="polite"
            className="mt-2 text-[11px] text-ink-400 leading-relaxed"
          >
            Stripe integration is not yet wired in this build.
            No charge is taken here and no campaign is created.
            A direct API call returns <code className="font-mono text-ink-700">503 payment_lane_not_live</code> until Stripe keys are authorised.
          </p>
        )}
      </div>
    </div>
  );
}
