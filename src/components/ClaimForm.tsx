'use client';
import { useEffect, useState, useTransition } from 'react';
import { COUNTRIES } from '@/lib/countries';
import { useClaimDraft } from './claim/ClaimDraft';

/**
 * Slug-availability status, driven by /api/claim/slug-check. `idle`
 * means the field is empty or the shape is invalid before the debounce
 * fires; `checking` is the in-flight state; `available` / `taken` /
 * `reserved` / `invalid` map to the server response.
 */
type SlugStatus =
  | { kind: 'idle' }
  | { kind: 'checking' }
  | { kind: 'available' }
  | { kind: 'taken'; suggestions: string[] }
  | { kind: 'reserved' }
  | { kind: 'invalid' };

const SLUG_SHAPE = /^[a-z0-9][a-z0-9-]{1,30}$/;
const ABOUT_MAX = 500;

/**
 * Props carry the server-controlled Terms and Privacy versions so the
 * form always submits the current revisions and cannot drift from the
 * server view. See `src/lib/legal/versions.ts`.
 *
 * `returnTo` is the post-claim destination. It MUST be pre-validated by
 * the server component (see `src/lib/safe-redirect.ts`) before being
 * passed in — this component treats the value as trusted and sends the
 * browser there verbatim on success. When null/undefined, the default
 * `/${slug}` destination is preserved so existing signup/claim
 * behaviour is unchanged when no return path is supplied.
 */
interface ClaimFormProps {
  termsVersion: string;
  privacyVersion: string;
  returnTo?: string | null;
  /**
   * In-container caller hook (owner-authorised 2026-12-19 container
   * extension). When supplied AND no `returnTo` is set, a successful
   * claim calls `onClose()` instead of the historical
   * `window.location.href = `/${slug}`` redirect — so the in-container
   * MenuPage overlay can simply close, leaving the visitor on the
   * current destination with their now-claimed identity active. When
   * absent or when `returnTo` IS set, the historical redirect
   * behaviour is preserved exactly.
   */
  onClose?: () => void;
}

export default function ClaimForm({ termsVersion, privacyVersion, returnTo, onClose }: ClaimFormProps) {
  // --------------------------------------------------------------------
  // Hooks — ALL declared at the top in a fixed order. The /claim page
  // mounts a `ClaimDraftProvider` above us so the sticky header can
  // mirror the typed name + selected country in real time. When the
  // provider is absent (MenuPage overlay path), we fall back to local
  // state so the form still works standalone. The ternary picks which
  // value/setter to use — it reads state, it does NOT call hooks
  // conditionally.
  // --------------------------------------------------------------------
  const draft = useClaimDraft();
  const [localName, setLocalName] = useState('');
  const [localCountry, setLocalCountry] = useState('');
  const [slug, setSlug] = useState('');
  const [about, setAbout] = useState('');
  const [slugStatus, setSlugStatus] = useState<SlugStatus>({ kind: 'idle' });
  /**
   * Single combined mandatory checkbox covering BOTH Terms of Service
   * and Privacy Policy acceptance. Per owner directive 2026-12-18, the
   * wording is fixed verbatim — do not rephrase without explicit
   * instruction. The server treats this as acceptance of both documents
   * and persists `acceptedTerms` AND `acceptedPrivacy` together.
   */
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [isPending, startTransition] = useTransition();

  /**
   * Debounced slug availability check. Fires 350ms after the user
   * stops typing — short enough to feel live, long enough to avoid a
   * per-keystroke server hit. The server-side rate limit (30/10s) is a
   * backstop against pathological inputs; this debounce is the primary
   * throttle. We also skip the fetch entirely when the shape is bad so
   * the user gets instant "fix the shape" feedback without a round
   * trip. Aborting on state change is handled via an `ignore` flag.
   */
  useEffect(() => {
    if (slug === '') {
      setSlugStatus({ kind: 'idle' });
      return;
    }
    if (!SLUG_SHAPE.test(slug)) {
      setSlugStatus({ kind: 'invalid' });
      return;
    }
    setSlugStatus({ kind: 'checking' });
    let ignore = false;
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/claim/slug-check?s=${encodeURIComponent(slug)}`, {
          credentials: 'include',
        });
        if (ignore) return;
        if (!r.ok) {
          setSlugStatus({ kind: 'idle' });
          return;
        }
        const d = (await r.json()) as
          | { status: 'available' }
          | { status: 'taken'; suggestions: string[] }
          | { status: 'reserved' }
          | { status: 'invalid' }
          | { status: 'rate_limited' };
        if (ignore) return;
        if (d.status === 'available') setSlugStatus({ kind: 'available' });
        else if (d.status === 'taken') setSlugStatus({ kind: 'taken', suggestions: d.suggestions ?? [] });
        else if (d.status === 'reserved') setSlugStatus({ kind: 'reserved' });
        else if (d.status === 'invalid') setSlugStatus({ kind: 'invalid' });
        else setSlugStatus({ kind: 'idle' });
      } catch {
        if (!ignore) setSlugStatus({ kind: 'idle' });
      }
    }, 350);
    return () => {
      ignore = true;
      clearTimeout(t);
    };
  }, [slug]);

  // --------------------------------------------------------------------
  // Derived values (not hooks). Pick draft context values when a
  // provider is mounted; otherwise use the local state created above.
  // --------------------------------------------------------------------
  const displayName = draft ? draft.displayName : localName;
  const setDisplayName = draft ? draft.setDisplayName : setLocalName;
  const country = draft ? draft.country : localCountry;
  const setCountry = draft ? draft.setCountry : setLocalCountry;

  // Submit is enabled only when both the slug/display-name checks pass
  // (handled by native required/pattern) AND the checkbox is ticked
  // AND the live slug-availability check has returned `available`
  // AND a country has been chosen (owner directive 2026-12-30 — we
  // need the country so the shop can display the correct currency
  // and so the identity header can show the home-country line). The
  // server still re-validates on POST — this is a usability gate,
  // not a security gate.
  const canSubmit = accepted && !isPending && slugStatus.kind === 'available' && country.length === 2;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    // Defensive: even though the button is disabled, a keyboard submit
    // could race. Server-side validation rejects a missing acceptance
    // too, so this is belt-and-braces not primary enforcement.
    if (!accepted) {
      setError('terms_not_accepted');
      return;
    }
    if (country.length !== 2) {
      setError('country_required');
      return;
    }
    startTransition(async () => {
      const r = await fetch('/api/claim', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({
          displayName,
          slug,
          country,
          about: about || undefined,
          // Both flags are sent as literal `true` — the single checkbox
          // covers acceptance of both documents, so we send both booleans
          // together. The server uses `z.literal(true)` on each.
          acceptedTerms: true,
          acceptedPrivacy: true,
          // Version strings come from props (server-controlled). The
          // server re-checks them against its constants and rejects a
          // mismatch — we never invent a version string here.
          acceptedTermsVersion: termsVersion,
          acceptedPrivacyVersion: privacyVersion,
        }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'claim_failed');
        return;
      }
      setOk(true);
      // Honour a server-validated return path when supplied; otherwise
      // defer to the in-container `onClose` callback when the caller is
      // the MenuPage overlay (no redirect needed — the visitor stays
      // put with their claimed identity now active); otherwise fall
      // back to the historical destination (the new NEX slug page).
      if (!returnTo && onClose) {
        setTimeout(() => onClose(), 800);
        return;
      }
      const destination = returnTo ?? `/${slug}`;
      setTimeout(() => { window.location.href = destination; }, 800);
    });
  }

  if (ok) return <div className="mt-6 text-sm text-ok">Identity claimed. Redirecting…</div>;

  return (
    <form onSubmit={submit} className="mt-6 flex flex-col gap-3">
      <Field label="Display name">
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required minLength={1} maxLength={80} className="nex-input" />
      </Field>
      <Field label="Choose your NEX URL">
        <div className="flex items-center gap-2">
          <span className="text-sm text-white/60 font-mono">nexapp.id/</span>
          <input
            value={slug}
            onChange={(e) => setSlug(e.target.value.toLowerCase())}
            pattern="[a-z0-9][a-z0-9-]{1,30}"
            required
            className="nex-input flex-1"
            placeholder="your-handle"
            aria-describedby="slug-status"
            data-testid="claim-slug-input"
          />
        </div>
        {/* Live availability indicator.
            • Green check + "available" when the slug can be claimed.
            • Red X + reason + three suggestion chips when it can't.
            • Grey "checking…" while the debounce resolves.
            The suggestion chips reuse the same input state so tapping
            one swaps the field value and the useEffect re-checks. */}
        <SlugStatusLine
          status={slugStatus}
          onPick={(s) => setSlug(s)}
        />
      </Field>
      <Field label="Country">
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          required
          aria-required="true"
          className="nex-input appearance-none pr-8"
          data-testid="claim-country-select"
        >
          <option value="">Select your country…</option>
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {c.name} ({c.code})
            </option>
          ))}
        </select>
        <div className="mt-1 text-[11px] text-ink-300">
          Required — sets your shop currency and the home-country line under your name.
        </div>
      </Field>
      <Field label="About (optional)">
        <textarea
          value={about}
          onChange={(e) => setAbout(e.target.value.slice(0, ABOUT_MAX))}
          maxLength={ABOUT_MAX}
          rows={3}
          className="nex-input"
          data-testid="claim-about-textarea"
        />
        {/* Character counter — counts DOWN from the cap so it reads as
            "remaining letters/digits", not "used". Turns amber when
            fewer than 10% remain so the user notices before the hard
            stop. */}
        <div
          className={
            'mt-1 text-right text-[11px] font-mono tabular-nums ' +
            (about.length >= ABOUT_MAX
              ? 'text-red-400'
              : about.length >= ABOUT_MAX * 0.9
                ? 'text-amber-400'
                : 'text-ink-300')
          }
          aria-live="polite"
          data-testid="claim-about-counter"
        >
          {ABOUT_MAX - about.length} characters left
        </div>
      </Field>

      {/*
        Mandatory combined acceptance checkbox.
        WORDING IS FIXED by owner directive 2026-12-18 — do NOT rephrase.
        Terms of Service and Privacy Policy are separate click-through
        links; the user can review each before ticking. The checkbox sits
        immediately above the submit button, is compact, and does NOT open
        a modal.
      */}
      <label className="mt-2 flex items-start gap-2 text-sm text-ink-200">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          required
          aria-required="true"
          className="mt-[3px] accent-brand-500"
        />
        <span>
          I have read and agree to the{' '}
          <a
            href="/terms"
            target="_blank"
            rel="noopener"
            className="text-brand-400 underline hover:text-brand-300"
          >
            Terms of Service
          </a>{' '}
          and acknowledge the{' '}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener"
            className="text-brand-400 underline hover:text-brand-300"
          >
            Privacy Policy
          </a>
          .
        </span>
      </label>

      {error && <div className="text-sm text-red-400">Could not claim: {error}</div>}
      <button
        type="submit"
        disabled={!canSubmit}
        className="mt-2 rounded-xl bg-brand-500 hover:bg-brand-600 text-white py-3 font-semibold shadow-[0_2px_10px_rgba(255,114,0,0.45),inset_0_1px_0_rgba(255,255,255,0.15)] transition disabled:opacity-40 disabled:shadow-none focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/60"
      >
        {isPending ? 'Claiming…' : 'Claim my NEX ID'}
      </button>
      <p className="text-[11px] text-ink-300">
        We keep your existing NEX Guest ID as your lineage. All your conversations remain yours.
        If you clear your browser data before claiming, we may not be able to recover your identity.
      </p>
      <style>{`.nex-input{border:1px solid rgba(255,255,255,0.15);border-radius:.75rem;padding:.75rem;font-size:.95rem;outline:none;background:rgba(0,0,0,0.4);color:#fff;min-height:44px;width:100%;transition:border-color 150ms,box-shadow 150ms}
      .nex-input::placeholder{color:rgba(255,255,255,0.4)}
      .nex-input:focus{border-color:#FF7200;box-shadow:0 0 0 2px rgba(255,114,0,0.25)}`}</style>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-[11px] text-brand-400 font-semibold uppercase tracking-wide">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}

/**
 * Live slug-availability line shown under the "Choose your NEX URL"
 * field. Green tick for `available`, red cross for `taken` / `reserved`
 * / `invalid`, muted "checking…" during the in-flight debounce. When
 * the slug is `taken`, up to three alternative chips are rendered;
 * clicking one swaps the field value via the parent's `onPick`.
 */
function SlugStatusLine({
  status,
  onPick,
}: {
  status: SlugStatus;
  onPick: (slug: string) => void;
}) {
  if (status.kind === 'idle') return null;
  if (status.kind === 'checking') {
    return (
      <div
        id="slug-status"
        className="mt-1 flex items-center gap-1.5 text-[12px] text-ink-300"
        aria-live="polite"
        data-testid="claim-slug-status"
        data-state="checking"
      >
        <span
          aria-hidden
          className="inline-block h-3 w-3 rounded-full border-2 border-ink-300 border-t-transparent animate-spin"
        />
        <span>Checking availability…</span>
      </div>
    );
  }
  if (status.kind === 'available') {
    return (
      <div
        id="slug-status"
        className="mt-1 flex items-center gap-1.5 text-[12px] text-emerald-400"
        aria-live="polite"
        data-testid="claim-slug-status"
        data-state="available"
      >
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M5 12l5 5L20 7" />
        </svg>
        <span>Available — this URL is yours to claim.</span>
      </div>
    );
  }
  // Red cross branches: taken / reserved / invalid.
  const message =
    status.kind === 'taken'
      ? 'Already taken.'
      : status.kind === 'reserved'
        ? 'Reserved — please try another.'
        : 'Use lowercase letters, numbers and dashes (2–31 chars).';
  return (
    <div
      id="slug-status"
      className="mt-1"
      aria-live="polite"
      data-testid="claim-slug-status"
      data-state={status.kind}
    >
      <div className="flex items-center gap-1.5 text-[12px] text-red-400">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M6 6l12 12" />
          <path d="M18 6L6 18" />
        </svg>
        <span>{message}</span>
      </div>
      {status.kind === 'taken' && status.suggestions.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="claim-slug-suggestions">
          <span className="text-[11px] uppercase tracking-wide text-ink-300">Try:</span>
          {status.suggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => onPick(s)}
              className="px-2 py-1 rounded-full text-[11px] font-mono bg-brand-500/15 text-brand-300 ring-1 ring-brand-500/40 hover:bg-brand-500/25 hover:text-brand-200 transition"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
