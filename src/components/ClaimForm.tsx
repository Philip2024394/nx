'use client';
import { useState, useTransition } from 'react';

export default function ClaimForm() {
  const [displayName, setDisplayName] = useState('');
  const [slug, setSlug] = useState('');
  const [country, setCountry] = useState('');
  const [about, setAbout] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [ok, setOk] = useState(false);
  const [isPending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startTransition(async () => {
      const r = await fetch('/api/claim', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ displayName, slug, country: country || undefined, about: about || undefined }),
      });
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'claim_failed');
        return;
      }
      setOk(true);
      setTimeout(() => { window.location.href = `/${slug}`; }, 800);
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
      {error && <div className="text-sm text-off">Could not claim: {error}</div>}
      <button type="submit" disabled={isPending} className="mt-2 rounded-xl bg-brand-500 text-white py-3 font-medium disabled:opacity-40">
        {isPending ? 'Claiming…' : 'Claim my NEX ID'}
      </button>
      <p className="text-[11px] text-ink-400">
        We keep your existing NEX Guest ID as your lineage. All your conversations remain yours.
        If you clear your browser data before claiming, we may not be able to recover your identity.
      </p>
      <style>{`.input{border:1px solid #C7CAD3;border-radius:.75rem;padding:.5rem .75rem;font-size:.95rem;outline:none;background:#fff}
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
