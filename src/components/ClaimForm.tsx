'use client';
import { useState, useTransition } from 'react';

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
  const [displayName, setDisplayName] = useState('');
  const [slug, setSlug] = useState('');
  const [country, setCountry] = useState('');
  const [about, setAbout] = useState('');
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

  // Submit is enabled only when both the slug/display-name checks pass
  // (handled by native required/pattern) AND the checkbox is ticked.
  const canSubmit = accepted && !isPending;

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
    startTransition(async () => {
      const r = await fetch('/api/claim', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({
          displayName,
          slug,
          country: country || undefined,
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
        <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required minLength={1} maxLength={80} className="input" />
      </Field>
      <Field label="Choose your NEX URL">
        <div className="flex items-center gap-2">
          <span className="text-sm text-ink-400 font-mono">nexcorner.com/</span>
          <input value={slug} onChange={(e) => setSlug(e.target.value.toLowerCase())} pattern="[a-z0-9][a-z0-9-]{1,30}" required className="input flex-1" placeholder="your-handle" />
        </div>
      </Field>
      <Field label="Country (ISO-2, optional)">
        <input value={country} onChange={(e) => setCountry(e.target.value.toUpperCase())} maxLength={2} className="input" placeholder="GB / ID / US" />
      </Field>
      <Field label="About (optional)">
        <textarea value={about} onChange={(e) => setAbout(e.target.value)} maxLength={500} rows={3} className="input" />
      </Field>

      {/*
        Mandatory combined acceptance checkbox.
        WORDING IS FIXED by owner directive 2026-12-18 — do NOT rephrase.
        Terms of Service and Privacy Policy are separate click-through
        links; the user can review each before ticking. The checkbox sits
        immediately above the submit button, is compact, and does NOT open
        a modal.
      */}
      <label className="mt-2 flex items-start gap-2 text-sm text-ink-700">
        <input
          type="checkbox"
          checked={accepted}
          onChange={(e) => setAccepted(e.target.checked)}
          required
          aria-required="true"
          className="mt-[3px]"
        />
        <span>
          I have read and agree to the{' '}
          <a
            href="/terms"
            target="_blank"
            rel="noopener"
            className="text-brand-600 underline hover:text-brand-700"
          >
            Terms of Service
          </a>{' '}
          and acknowledge the{' '}
          <a
            href="/privacy"
            target="_blank"
            rel="noopener"
            className="text-brand-600 underline hover:text-brand-700"
          >
            Privacy Policy
          </a>
          .
        </span>
      </label>

      {error && <div className="text-sm text-off">Could not claim: {error}</div>}
      <button
        type="submit"
        disabled={!canSubmit}
        className="mt-2 rounded-xl bg-brand-500 text-white py-3 font-medium disabled:opacity-40"
      >
        {isPending ? 'Claiming…' : 'Claim my NEX ID'}
      </button>
      <p className="text-[11px] text-ink-400">
        We keep your existing NEX Guest ID as your lineage. All your conversations remain yours.
        If you clear your browser data before claiming, we may not be able to recover your identity.
      </p>
      <style>{`.input{border:1px solid #C7CAD3;border-radius:.75rem;padding:.75rem;font-size:.95rem;outline:none;background:#fff;min-height:44px}
      .input:focus{border-color:#4F46E5}`}</style>
    </form>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="text-xs text-ink-400 font-semibold uppercase tracking-wide">{label}</span>
      <div className="mt-1">{children}</div>
    </label>
  );
}
