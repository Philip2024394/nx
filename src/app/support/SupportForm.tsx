'use client';

/**
 * SupportForm — client-side form for /support.
 *
 * Identity note: `nexId` is supplied by the server-rendered page from
 * the session cookie. The field is displayed read-only; we never
 * accept a nexId from the client because /api/support ignores a
 * body-supplied id anyway (it uses getOrCreateVisitor as the
 * authoritative source).
 *
 * Tier gating is enforced on BOTH sides: this component hides
 * paid-only categories for free accounts so the UI doesn't lie, and
 * the server double-checks with `isCategoryAllowedForTier` so a
 * malicious client can't force a submission.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  SUPPORT_CATEGORIES,
  TRANSACTION_REFERENCE_PATTERN,
  type SupportCategoryId,
  type SupportTier,
} from '@/lib/support/categories';

interface Props {
  nexId: string;
  slug: string | null;
  tier: SupportTier;
}

type SubmitState =
  | { kind: 'idle' }
  | { kind: 'submitting' }
  | { kind: 'error'; message: string }
  | { kind: 'success'; reference: string };

export default function SupportForm({ nexId, slug, tier }: Props) {
  // Categories visible to this caller.
  const visibleCategories = useMemo(
    () => SUPPORT_CATEGORIES.filter((c) => tier !== 'free' || c.freeMaySubmit),
    [tier],
  );

  // Pick the first visible category as the default so the selector is
  // always valid for the caller's tier.
  const defaultCategory: SupportCategoryId =
    visibleCategories[0]?.id ?? 'account';

  const [email, setEmail] = useState('');
  const [categoryId, setCategoryId] = useState<SupportCategoryId>(defaultCategory);
  const [txnRef, setTxnRef] = useState('');
  const [description, setDescription] = useState('');
  const [state, setState] = useState<SubmitState>({ kind: 'idle' });

  const emailValid = /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim());
  const txnValid = txnRef === '' || TRANSACTION_REFERENCE_PATTERN.test(txnRef.trim());
  const descValid = description.trim().length >= 10 && description.trim().length <= 4_000;
  const formValid = emailValid && txnValid && descValid;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (state.kind === 'submitting') return; // duplicate-submit guard
    if (!formValid) return;
    setState({ kind: 'submitting' });
    try {
      const r = await fetch('/api/support', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          email: email.trim(),
          categoryId,
          transactionReference: txnRef.trim() === '' ? null : txnRef.trim(),
          description: description.trim(),
        }),
      });
      if (!r.ok) {
        const body = await r.json().catch(() => ({})) as { error?: string };
        setState({
          kind: 'error',
          message: body.error ? `Could not send (${body.error}). Please try again.` : 'Could not send. Please try again.',
        });
        return;
      }
      const body = await r.json() as { reference: string };
      setState({ kind: 'success', reference: body.reference });
    } catch {
      setState({ kind: 'error', message: 'Network error. Please try again.' });
    }
  }

  if (state.kind === 'success') {
    return (
      <section
        data-testid="support-success"
        className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-sm text-emerald-900"
      >
        <p className="font-semibold">Thank you — your request is logged.</p>
        <p className="mt-1 text-xs">
          Reference:{' '}
          <code className="rounded bg-white/70 px-1.5 py-0.5 font-mono text-[11px]" data-testid="support-reference">
            {state.reference}
          </code>
        </p>
        <p className="mt-2 text-xs">
          Keep this reference handy. We&apos;ll reply to <strong>{email.trim()}</strong>{' '}
          — please check your spam folder if you don&apos;t see a response.
        </p>
      </section>
    );
  }

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      data-testid="support-form"
      className="rounded-xl border border-ink-200 bg-white px-4 py-4 space-y-3 text-sm"
    >
      <div>
        <h2 className="text-base font-bold text-ink-800">Contact support</h2>
        <p className="mt-0.5 text-xs text-ink-500">
          We route this request against your NEX ID. Do not share passwords,
          PIN codes or card details in the description.
        </p>
      </div>

      {/* NEX ID — read-only; filled by the server. */}
      <div>
        <label htmlFor="support-nexid" className="block text-xs font-semibold text-ink-700">
          Your NEX ID
        </label>
        <input
          id="support-nexid"
          data-testid="support-nexid"
          readOnly
          value={slug ? `${nexId} · ${slug}` : nexId}
          className="mt-1 w-full rounded-lg border border-ink-200 bg-ink-50 px-3 py-2 text-xs font-mono text-ink-700"
        />
      </div>

      {/* Contact email — required. */}
      <div>
        <label htmlFor="support-email" className="block text-xs font-semibold text-ink-700">
          Contact email
        </label>
        <input
          id="support-email"
          data-testid="support-email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
        />
        {!emailValid && email.length > 0 && (
          <p className="mt-1 text-[11px] text-rose-600">Enter a valid email address.</p>
        )}
      </div>

      {/* Category — tier-filtered. */}
      <div>
        <label htmlFor="support-category" className="block text-xs font-semibold text-ink-700">
          Category
        </label>
        <select
          id="support-category"
          data-testid="support-category"
          value={categoryId}
          onChange={(e) => setCategoryId(e.target.value as SupportCategoryId)}
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
        >
          {visibleCategories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        {tier === 'free' && (
          <p className="mt-1 text-[11px] text-ink-500">
            Free accounts can submit account access, security and privacy reports.{' '}
            <Link href="/plans" className="underline">Upgrade for the full category list.</Link>
          </p>
        )}
      </div>

      {/* Transaction reference — optional. */}
      <div>
        <label htmlFor="support-txnref" className="block text-xs font-semibold text-ink-700">
          Transaction reference <span className="font-normal text-ink-400">(optional)</span>
        </label>
        <input
          id="support-txnref"
          data-testid="support-txnref"
          type="text"
          value={txnRef}
          onChange={(e) => setTxnRef(e.target.value.toUpperCase())}
          placeholder="NX-YYYYMMDD-XXXXXX"
          maxLength={32}
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-xs font-mono"
        />
        <p className="mt-1 text-[11px] text-ink-500">
          Copy from the success screen or your Billing page. No card numbers.
        </p>
        {!txnValid && (
          <p className="mt-1 text-[11px] text-rose-600">
            Expected format: NX-YYYYMMDD-XXXXXX (letters uppercase).
          </p>
        )}
      </div>

      {/* Description — required. */}
      <div>
        <label htmlFor="support-description" className="block text-xs font-semibold text-ink-700">
          How can we help?
        </label>
        <textarea
          id="support-description"
          data-testid="support-description"
          required
          rows={5}
          minLength={10}
          maxLength={4_000}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="Tell us what happened and what you expected to happen."
          className="mt-1 w-full rounded-lg border border-ink-200 px-3 py-2 text-sm"
        />
        <p className="mt-1 text-[11px] text-ink-500">
          {description.trim().length}/4000 characters · 10 character minimum
        </p>
      </div>

      {state.kind === 'error' && (
        <p data-testid="support-error" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
          {state.message}
        </p>
      )}

      <button
        type="submit"
        disabled={!formValid || state.kind === 'submitting'}
        data-testid="support-submit"
        className="w-full rounded-lg bg-brand-500 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-brand-600 disabled:cursor-not-allowed disabled:bg-ink-300"
      >
        {state.kind === 'submitting' ? 'Sending…' : 'Send to support'}
      </button>
    </form>
  );
}
