/**
 * Sample 2 — owner sign-in / create-account / password-recovery.
 *
 * Wired to real Supabase Auth through the `/api/sample-2/auth/*` proxy
 * routes (the Supabase anon key and URL are server-only env vars). On
 * success the sample-2 localStorage mock is marked signed-in so the
 * demo surfaces behave the same as before.
 */
'use client';

import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { Sample2BackgroundLayer } from '@/lib/sample-2/BackgroundLayer';
import { Sample2Icon } from '@/lib/sample-2/Icons';
import { signInOwner } from '@/lib/sample-2/ownerAuthState';

type Face = 'signin' | 'signup' | 'recover' | 'quote';
type BuyerType = 'retail' | 'wholesale' | 'reseller';

const QUOTE_STORAGE_KEY = 'nex-sample-2-quote-requests';

interface Sample2QuoteRequest {
  name: string;
  email: string;
  product: string;
  buyerType: BuyerType;
  message: string;
  submittedAt: string;
}

function appendQuoteRequest(req: Sample2QuoteRequest) {
  if (typeof window === 'undefined') return;
  try {
    const raw = window.localStorage.getItem(QUOTE_STORAGE_KEY);
    const existing: Sample2QuoteRequest[] = raw ? JSON.parse(raw) : [];
    existing.push(req);
    window.localStorage.setItem(QUOTE_STORAGE_KEY, JSON.stringify(existing));
  } catch {
    /* non-fatal — quote request is informational in the sample */
  }
}

export default function Sample2SignInPage() {
  return (
    <Suspense
      fallback={
        <Sample2BackgroundLayer>
          <div className="relative mx-auto flex min-h-[60vh] max-w-sm items-center justify-center px-5">
            <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/70 ring-1 ring-inset ring-white/10">
              Loading sign in…
            </div>
          </div>
        </Sample2BackgroundLayer>
      }
    >
      <Sample2SignInForm />
    </Suspense>
  );
}

function Sample2SignInForm() {
  const router = useRouter();
  const sp = useSearchParams();
  const next = sp.get('next') || '/link-page/sample-2/owner';
  const recovered = sp.get('recovered') === '1';

  const initialFace: Face = sp.get('face') === 'quote' ? 'quote' : 'signin';
  const [face, setFace] = useState<Face>(initialFace);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [recoverEmail, setRecoverEmail] = useState('');
  const [recoverSent, setRecoverSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Quote-face fields
  const [quoteName, setQuoteName] = useState('');
  const [quoteEmail, setQuoteEmail] = useState('');
  const [quoteProduct, setQuoteProduct] = useState('');
  const [quoteType, setQuoteType] = useState<BuyerType>('retail');
  const [quoteMessage, setQuoteMessage] = useState('');
  const [quoteSent, setQuoteSent] = useState(false);

  async function post<T>(path: string, body: unknown): Promise<T> {
    const res = await fetch(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      /* leave json null */
    }
    if (!res.ok) {
      const msg =
        (json as { message?: string } | null)?.message ??
        `Request failed (${res.status}).`;
      throw new Error(msg);
    }
    return (json ?? {}) as T;
  }

  async function onSignIn(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setBusy(true);
    try {
      const out = await post<{ ok: true; email: string }>(
        '/api/sample-2/auth/signin',
        { email: email.trim(), password },
      );
      signInOwner(out.email);
      router.push(next);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
      setBusy(false);
    }
  }

  async function onSignUp(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== passwordConfirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const out = await post<{
        ok: true;
        email: string;
        signedIn: boolean;
        needsConfirmation: boolean;
      }>('/api/sample-2/auth/signup', { email: email.trim(), password });
      if (out.needsConfirmation) {
        setInfo(
          `Account created. Check ${out.email} for a confirmation email before signing in.`,
        );
        setFace('signin');
        setPassword('');
        setPasswordConfirm('');
        setBusy(false);
      } else {
        signInOwner(out.email);
        router.push(next);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-up failed.');
      setBusy(false);
    }
  }

  async function onRecover(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recoverEmail.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    setBusy(true);
    try {
      await post<{ ok: true }>('/api/sample-2/auth/reset', {
        email: recoverEmail.trim(),
      });
      setRecoverSent(true);
      setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset request failed.');
      setBusy(false);
    }
  }

  function switchFace(nextFace: Face) {
    setError(null);
    setInfo(null);
    setRecoverSent(false);
    setQuoteSent(false);
    setFace(nextFace);
  }

  function onQuote(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (quoteName.trim().length < 2) {
      setError('Please enter your name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(quoteEmail.trim())) {
      setError('Enter a valid email address.');
      return;
    }
    appendQuoteRequest({
      name: quoteName.trim(),
      email: quoteEmail.trim(),
      product: quoteProduct.trim(),
      buyerType: quoteType,
      message: quoteMessage.trim(),
      submittedAt: new Date().toISOString(),
    });
    setQuoteSent(true);
  }

  return (
    <Sample2BackgroundLayer>
      <div className="relative mx-auto flex w-full max-w-sm flex-1 flex-col gap-4 px-4 pb-6 pt-4">
        <header className="flex items-start justify-between gap-3">
          <Link
            href="/link-page/sample-2"
            prefetch={false}
            aria-label="Back"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75"
          >
            <span className="h-4 w-4">
              <Sample2Icon k="arrowLeft" />
            </span>
          </Link>
          <div className="text-right">
            <div className="text-[9.5px] font-semibold uppercase tracking-wider text-orange-300/90">
              Owner access
            </div>
            <h1
              className="bg-gradient-to-b from-[#ff9a3c] to-[#ff6a00] bg-clip-text text-[18px] font-black italic leading-tight text-transparent"
              style={{ letterSpacing: '-0.01em' }}
            >
              Welcome Back X-Rated Boss
            </h1>
          </div>
        </header>

        {recovered && (
          <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
            Recovery link opened. Sign in below with your new password.
          </div>
        )}
        {info && (
          <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
            {info}
          </div>
        )}

        <section className="my-auto rounded-2xl bg-black/55 p-5 ring-1 ring-inset ring-orange-400/30">
          {/* ─── Face switcher (signin/signup only — recover + quote
                 have their own back links) ────────────────────── */}
          {(face === 'signin' || face === 'signup') && (
            <div className="mb-4 flex rounded-full bg-black/60 p-1 ring-1 ring-inset ring-white/10">
              <button
                type="button"
                onClick={() => switchFace('signin')}
                className={
                  'flex-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors ' +
                  (face === 'signin'
                    ? 'bg-gradient-to-r from-[#ff8a2a] to-[#ff5a00] text-white shadow-[0_4px_12px_rgba(255,120,30,0.35)]'
                    : 'text-white/60 hover:text-white/85')
                }
                aria-pressed={face === 'signin'}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => switchFace('signup')}
                className={
                  'flex-1 rounded-full px-3 py-1.5 text-[11.5px] font-semibold transition-colors ' +
                  (face === 'signup'
                    ? 'bg-gradient-to-r from-[#ff8a2a] to-[#ff5a00] text-white shadow-[0_4px_12px_rgba(255,120,30,0.35)]'
                    : 'text-white/60 hover:text-white/85')
                }
                aria-pressed={face === 'signup'}
              >
                Create account
              </button>
            </div>
          )}

          {/* ─── Sign in ───────────────────────────────────────── */}
          {face === 'signin' && (
            <form onSubmit={onSignIn} className="flex flex-col gap-3">
              <FieldLabel>Email</FieldLabel>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCss}
                placeholder="you@example.com"
              />
              <FieldLabel>Password</FieldLabel>
              <input
                type="password"
                autoComplete="current-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCss}
                placeholder="At least 6 characters"
              />
              {error && <ErrorBox>{error}</ErrorBox>}
              <button type="submit" disabled={busy} className={submitCss}>
                {busy ? 'Signing in…' : 'Sign in'}
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="arrowRight" />
                </span>
              </button>
              <button
                type="button"
                onClick={() => switchFace('recover')}
                className="self-center text-[11px] text-orange-300 underline-offset-2 hover:underline"
              >
                Forgot your password?
              </button>
            </form>
          )}

          {/* ─── Create account ────────────────────────────────── */}
          {face === 'signup' && (
            <form onSubmit={onSignUp} className="flex flex-col gap-3">
              <FieldLabel>Email</FieldLabel>
              <input
                type="email"
                autoComplete="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputCss}
                placeholder="you@example.com"
              />
              <FieldLabel>Password</FieldLabel>
              <input
                type="password"
                autoComplete="new-password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className={inputCss}
                placeholder="At least 6 characters"
              />
              <FieldLabel>Confirm password</FieldLabel>
              <input
                type="password"
                autoComplete="new-password"
                required
                value={passwordConfirm}
                onChange={(e) => setPasswordConfirm(e.target.value)}
                className={inputCss}
                placeholder="Re-type password"
              />
              {error && <ErrorBox>{error}</ErrorBox>}
              <button type="submit" disabled={busy} className={submitCss}>
                {busy ? 'Creating account…' : 'Create account'}
                <span className="h-3.5 w-3.5">
                  <Sample2Icon k="arrowRight" />
                </span>
              </button>
              <p className="text-center text-[10px] text-white/55">
                By creating an account you agree to the sample Terms of Service.
              </p>
            </form>
          )}

          {/* ─── Recover password ──────────────────────────────── */}
          {face === 'recover' && (
            <form onSubmit={onRecover} className="flex flex-col gap-3">
              <p className="text-[11.5px] leading-snug text-white/70">
                Enter the email on your account. We&apos;ll send you a reset link.
              </p>
              <FieldLabel>Email</FieldLabel>
              <input
                type="email"
                autoComplete="email"
                required
                value={recoverEmail}
                onChange={(e) => setRecoverEmail(e.target.value)}
                className={inputCss}
                placeholder="you@example.com"
                disabled={recoverSent}
              />
              {error && <ErrorBox>{error}</ErrorBox>}
              {recoverSent ? (
                <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
                  If that email is on file, a reset link is on the way.
                </div>
              ) : (
                <button type="submit" disabled={busy} className={submitCss}>
                  {busy ? 'Sending…' : 'Send reset link'}
                  <span className="h-3.5 w-3.5">
                    <Sample2Icon k="arrowRight" />
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={() => switchFace('signin')}
                className="self-center text-[11px] text-orange-300 underline-offset-2 hover:underline"
              >
                Back to sign in
              </button>
            </form>
          )}

          {/* ─── Request a quote ───────────────────────────────── */}
          {face === 'quote' && (
            <form onSubmit={onQuote} className="flex flex-col gap-3">
              <div className="-mt-1">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-orange-300/90">
                  Trade &amp; retail enquiries
                </div>
                <div className="mt-0.5 text-[13.5px] font-semibold text-white">
                  Request a quote
                </div>
                <p className="mt-1 text-[11.5px] leading-snug text-white/70">
                  Tell us who you are and what you need. The Boss gets back.
                </p>
              </div>

              {!quoteSent && (
                <>
                  <FieldLabel>Your name</FieldLabel>
                  <input
                    type="text"
                    autoComplete="name"
                    required
                    value={quoteName}
                    onChange={(e) => setQuoteName(e.target.value)}
                    className={inputCss}
                    placeholder="First and last name"
                  />
                  <FieldLabel>Email</FieldLabel>
                  <input
                    type="email"
                    autoComplete="email"
                    required
                    value={quoteEmail}
                    onChange={(e) => setQuoteEmail(e.target.value)}
                    className={inputCss}
                    placeholder="you@example.com"
                  />
                  <FieldLabel>Buyer type</FieldLabel>
                  <select
                    value={quoteType}
                    onChange={(e) => setQuoteType(e.target.value as BuyerType)}
                    className={inputCss}
                  >
                    <option value="retail">Retail</option>
                    <option value="wholesale">Wholesale</option>
                    <option value="reseller">Reseller</option>
                  </select>
                  <FieldLabel>Product &amp; quantity</FieldLabel>
                  <input
                    type="text"
                    value={quoteProduct}
                    onChange={(e) => setQuoteProduct(e.target.value)}
                    className={inputCss}
                    placeholder="e.g. Pro Scaffolder Belt × 50"
                  />
                  <FieldLabel>Message (optional)</FieldLabel>
                  <textarea
                    value={quoteMessage}
                    onChange={(e) => setQuoteMessage(e.target.value)}
                    className={inputCss + ' min-h-[70px] resize-y'}
                    placeholder="Delivery window, custom requirements…"
                  />
                  {error && <ErrorBox>{error}</ErrorBox>}
                  <button type="submit" className={submitCss}>
                    Send request
                    <span className="h-3.5 w-3.5">
                      <Sample2Icon k="arrowRight" />
                    </span>
                  </button>
                </>
              )}
              {quoteSent && (
                <div className="rounded-xl bg-emerald-500/10 px-3 py-2 text-[11.5px] text-emerald-200 ring-1 ring-inset ring-emerald-400/40">
                  Request sent. The Boss will be in touch at{' '}
                  <span className="font-semibold text-emerald-100">{quoteEmail}</span>.
                </div>
              )}
              <button
                type="button"
                onClick={() => switchFace('signin')}
                className="self-center text-[11px] text-orange-300 underline-offset-2 hover:underline"
              >
                Back to sign in
              </button>
            </form>
          )}
        </section>

        {/* ─── Dev shortcut ────────────────────────────────────────────
            Small dev-only button in the footer area. Bypasses real
            Supabase auth, writes the sample-2 owner-auth localStorage
            flag so the header flips from Sign In → Burger immediately,
            then routes to the owner surface. Visible so the owner can
            inspect signed-in-state screens without typing a password.
            ───────────────────────────────────────────────────────── */}
        <div className="mt-2 flex justify-center">
          <button
            type="button"
            onClick={() => {
              signInOwner('dev@sample-2.nex.local');
              router.push(next);
            }}
            className="rounded-full bg-black/40 px-3 py-1 text-[10px] font-medium uppercase tracking-wider text-white/55 ring-1 ring-inset ring-white/15 hover:bg-black/60 hover:text-white/80"
          >
            dev · sign in
          </button>
        </div>
      </div>
    </Sample2BackgroundLayer>
  );
}

const inputCss =
  'rounded-lg bg-black/60 px-3 py-2 text-[13px] text-white outline-none ring-1 ring-inset ring-white/15 focus:ring-orange-400/60 disabled:opacity-60';

const submitCss =
  'mt-1 inline-flex items-center justify-center gap-2 rounded-full px-4 py-2.5 text-[13px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_6px_18px_rgba(255,120,30,0.35)] disabled:opacity-60 bg-gradient-to-r from-[#ff8a2a] to-[#ff5a00]';

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <span className="text-[10.5px] font-semibold uppercase tracking-wider text-white/70">
      {children}
    </span>
  );
}

function ErrorBox({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-red-500/10 px-3 py-2 text-[11.5px] text-red-200 ring-1 ring-inset ring-red-400/40">
      {children}
    </div>
  );
}
