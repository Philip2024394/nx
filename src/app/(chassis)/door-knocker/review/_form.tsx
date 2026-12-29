/**
 * Review submission form — client only.
 *
 * Posts to /api/door-knocker/reviews/submit. The API currently always
 * returns 503 `review_submission_not_live` because the order-ref store
 * and HQ moderation queue require separate authorisation. We render
 * the server response verbatim so the user sees the real refusal —
 * never a fake success.
 */
'use client';

import { useState } from 'react';
import { isPlausibleOrderRef } from '@/lib/door-knocker/reviews';

type PackageId = 'starter' | 'professional' | 'elite';
const PACKAGES: ReadonlyArray<{ id: PackageId; label: string }> = [
  { id: 'starter', label: 'Starter · 100 doors' },
  { id: 'professional', label: 'Professional · 200 doors' },
  { id: 'elite', label: 'Elite · 300 doors' },
];

type Status =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'rejected'; code: string; message: string }
  | { kind: 'queued' };

export default function ReviewSubmitForm({
  defaultPackageId,
}: {
  defaultPackageId: PackageId | null;
}) {
  const [pkgId, setPkgId] = useState<PackageId>(defaultPackageId ?? 'professional');
  const [orderRef, setOrderRef] = useState('');
  const [rating, setRating] = useState<1 | 2 | 3 | 4 | 5>(5);
  const [text, setText] = useState('');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });

  const orderRefOk = isPlausibleOrderRef(orderRef.trim());
  const textOver = text.length > 1000;
  const canSubmit =
    orderRefOk && text.trim().length >= 20 && !textOver && status.kind !== 'submitting';

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!canSubmit) return;
    setStatus({ kind: 'submitting' });
    try {
      const res = await fetch('/api/door-knocker/reviews/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          packageId: pkgId,
          orderRef: orderRef.trim(),
          rating,
          text: text.trim(),
        }),
      });
      if (res.ok) {
        setStatus({ kind: 'queued' });
        return;
      }
      let code = 'submission_failed';
      let message = `HTTP ${res.status}`;
      try {
        const payload = (await res.json()) as { code?: string; message?: string };
        if (payload && typeof payload.code === 'string') code = payload.code;
        if (payload && typeof payload.message === 'string') message = payload.message;
      } catch {
        // response wasn't JSON — leave defaults
      }
      setStatus({ kind: 'rejected', code, message });
    } catch (err) {
      setStatus({
        kind: 'rejected',
        code: 'network_error',
        message: err instanceof Error ? err.message : 'Network error',
      });
    }
  }

  return (
    <form
      onSubmit={onSubmit}
      className="rounded-2xl border border-ink-100 bg-white p-5 sm:p-6 shadow-soft"
    >
      {/* Package */}
      <label className="block">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-700">
          Which package did you buy?
        </span>
        <select
          value={pkgId}
          onChange={(e) => setPkgId(e.target.value as PackageId)}
          className="mt-2 block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900"
        >
          {PACKAGES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
      </label>

      {/* Order ref */}
      <label className="block mt-5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-700">
          Order reference
        </span>
        <input
          type="text"
          value={orderRef}
          onChange={(e) => setOrderRef(e.target.value.toUpperCase().slice(0, 32))}
          placeholder="DK-YYYYMMDD-XXXXXX"
          className="mt-2 block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm font-mono text-ink-900 placeholder:text-ink-400"
        />
        <p
          className={
            'mt-1 text-[11px] leading-relaxed ' +
            (orderRef && !orderRefOk ? 'text-red-600' : 'text-ink-400')
          }
        >
          {orderRef && !orderRefOk
            ? 'That doesn’t match the DK-YYYYMMDD-XXXXXX format.'
            : 'Printed on your Door Knocker receipt.'}
        </p>
      </label>

      {/* Rating */}
      <div className="mt-5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-700">
          Your rating
        </span>
        <div className="mt-2 flex items-center gap-1" role="radiogroup" aria-label="Rating">
          {([1, 2, 3, 4, 5] as const).map((n) => {
            const active = n <= rating;
            return (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                onClick={() => setRating(n)}
                className="p-1"
                aria-label={`${n} star${n === 1 ? '' : 's'}`}
              >
                <svg
                  width="24"
                  height="24"
                  viewBox="0 0 24 24"
                  fill={active ? '#F5B301' : 'transparent'}
                  stroke={active ? '#F5B301' : '#CBD5E1'}
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                >
                  <path d="M12 3l2.78 5.63 6.22.9-4.5 4.39 1.06 6.18L12 17.77 6.44 20.1 7.5 13.92 3 9.53l6.22-.9L12 3z" />
                </svg>
              </button>
            );
          })}
        </div>
      </div>

      {/* Text */}
      <label className="block mt-5">
        <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-ink-700">
          Your review
        </span>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value.slice(0, 1000))}
          rows={5}
          maxLength={1000}
          placeholder="What stood out about running a Door Knocker campaign for your shop?"
          className="mt-2 block w-full rounded-md border border-ink-200 bg-white px-3 py-2 text-sm text-ink-900 placeholder:text-ink-400"
        />
        <div className="mt-1 text-[11px] text-ink-400 text-right">
          {text.length} / 1000 · min 20 characters
        </div>
      </label>

      {/* Submit */}
      <button
        type="submit"
        disabled={!canSubmit}
        aria-disabled={!canSubmit}
        className={
          'mt-6 inline-flex w-full items-center justify-center rounded-md py-2.5 text-sm font-bold transition ' +
          (canSubmit
            ? 'bg-brand-500 text-white hover:bg-brand-600'
            : 'bg-ink-100 text-ink-400 cursor-not-allowed')
        }
      >
        {status.kind === 'submitting' ? 'Submitting…' : 'Submit review for moderation'}
      </button>

      {status.kind === 'rejected' && (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-[12px] leading-relaxed text-amber-900 bg-amber-50 border border-amber-200 rounded-md p-3"
        >
          <strong className="block">Submission rejected.</strong>
          Code: <code className="font-mono">{status.code}</code>
          <br />
          {status.message}
        </p>
      )}

      {status.kind === 'queued' && (
        <p
          role="status"
          aria-live="polite"
          className="mt-3 text-[12px] leading-relaxed text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-md p-3"
        >
          Thanks — your review is in the HQ moderation queue. We&apos;ll
          publish it once reviewed.
        </p>
      )}
    </form>
  );
}
