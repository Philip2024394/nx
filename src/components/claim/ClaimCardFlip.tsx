'use client';

/**
 * ClaimCardFlip — the /claim page's claim container with a 3D flip
 * celebration on success. Owner directive 2027-01-02:
 *
 *   "we dont require the about section remove - just details to
 *    acivate their account with container flip with confety animation
 *    when they successfuly created account nex id . text will apear -
 *    Congrulations with your new nexapp.id account . now lets share
 *    your nex id to connect with friends"
 *
 * Front face  = the shield-glyph "Claim your NEX ID" header + ClaimForm.
 * Back face   = congratulations + the claimed nexapp.id/<slug> + a
 *               simple share flow (Web Share API when available, copy
 *               link fallback, WhatsApp shortcut, Continue CTA).
 *
 * The flip uses a classic `preserve-3d` + `backface-hidden` pair on two
 * faces of the same card wrapper. The confetti is CSS-only — ~36
 * particles absolutely positioned across the card with randomised
 * per-particle delays, left positions, and fall/rotation durations.
 *
 * `prefers-reduced-motion` is honoured: no flip rotation (we swap
 * opacity instead), no confetti, no bounce. The functional outcome is
 * identical.
 */
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import ClaimForm from '@/components/ClaimForm';

interface ClaimCardFlipProps {
  termsVersion: string;
  privacyVersion: string;
  returnTo: string | null;
}

export function ClaimCardFlip({
  termsVersion,
  privacyVersion,
  returnTo,
}: ClaimCardFlipProps) {
  const [claimedSlug, setClaimedSlug] = useState<string | null>(null);
  const flipped = claimedSlug !== null;

  // Detect reduced-motion preference once at mount — any change during
  // the lifetime of this page is unusual enough that we do not bother
  // subscribing, and a cheap match is enough.
  const [reducedMotion, setReducedMotion] = useState(false);
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    setReducedMotion(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }, []);

  // Pre-compute the confetti particles ONCE (stable across re-renders)
  // so their randomised starting positions do not jump if React
  // re-renders the parent. `useMemo` with an empty dep list suffices
  // because the particles are purely visual and do not need to react
  // to any state.
  const confetti = useMemo(() => buildConfetti(36), []);

  return (
    <div
      className="relative"
      style={{ perspective: '1600px' }}
      data-testid="claim-card-flip"
      data-flipped={flipped ? 'true' : 'false'}
    >
      <div
        className="relative transition-transform duration-[900ms] ease-[cubic-bezier(.22,1,.36,1)]"
        style={{
          transformStyle: 'preserve-3d',
          transform: reducedMotion
            ? 'none'
            : flipped
              ? 'rotateY(180deg)'
              : 'rotateY(0deg)',
          // Let the back face contribute its own height when flipped —
          // otherwise a short front face would clip the taller back.
          // min-h lets both faces share a natural floor.
          minHeight: 420,
        }}
      >
        {/* ─── Front face: claim form ─────────────────────────────── */}
        <section
          aria-hidden={flipped}
          className="rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/40 shadow-[0_8px_30px_rgba(255,120,30,0.18)] backdrop-blur-sm"
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            // When reduced motion is on we fade instead of rotating.
            opacity: reducedMotion && flipped ? 0 : 1,
            pointerEvents: flipped ? 'none' : 'auto',
            transition: reducedMotion ? 'opacity 300ms ease' : undefined,
          }}
        >
          <div className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-black/50 text-orange-300 ring-1 ring-inset ring-orange-400/40"
            >
              <svg
                width="22"
                height="22"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M12 3 4 6v6c0 4.5 3.2 8.5 8 10 4.8-1.5 8-5.5 8-10V6l-8-3z" />
                <path d="M8.5 12.2 11 14.7l4.5-5" />
              </svg>
            </span>
            <div className="min-w-0 flex-1 leading-tight">
              <h3 className="text-[15px] font-bold text-white">
                Claim your NEX ID
              </h3>
              <p className="mt-0.5 text-[11.5px] text-white/65">
                Secure your identity, keep your conversations, and
                access them from any device.
              </p>
            </div>
          </div>
          <ClaimForm
            termsVersion={termsVersion}
            privacyVersion={privacyVersion}
            returnTo={returnTo}
            onClaimed={(slug) => setClaimedSlug(slug)}
          />
        </section>

        {/* ─── Back face: success + share ─────────────────────────── */}
        <div
          aria-hidden={!flipped}
          className="absolute inset-0"
          style={{
            backfaceVisibility: 'hidden',
            WebkitBackfaceVisibility: 'hidden',
            transform: reducedMotion ? 'none' : 'rotateY(180deg)',
            // With reduced motion the face is stacked on top; fade in.
            opacity: reducedMotion ? (flipped ? 1 : 0) : 1,
            pointerEvents: flipped ? 'auto' : 'none',
            transition: reducedMotion ? 'opacity 300ms ease' : undefined,
          }}
        >
          <ClaimSuccessFace
            slug={claimedSlug ?? ''}
            returnTo={returnTo}
            confetti={!reducedMotion && flipped ? confetti : []}
          />
        </div>
      </div>
      {/* Keyframes & confetti animation. Scoped by unique class prefix
          `nx-ccf-` to avoid collisions with other confetti installs. */}
      <style>{CONFETTI_CSS}</style>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Success face — congratulations + share flow.
// ──────────────────────────────────────────────────────────────────────

interface SuccessFaceProps {
  slug: string;
  returnTo: string | null;
  confetti: ReadonlyArray<ConfettiParticle>;
}

function ClaimSuccessFace({ slug, returnTo, confetti }: SuccessFaceProps) {
  const publicUrl = `https://nexapp.id/${slug}`;
  const [copied, setCopied] = useState(false);
  const [canWebShare, setCanWebShare] = useState(false);

  useEffect(() => {
    setCanWebShare(typeof navigator !== 'undefined' && 'share' in navigator);
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(publicUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // clipboard denied — surface nothing; the link text stays visible.
    }
  }

  async function webShare() {
    try {
      await navigator.share({
        title: 'My NEX ID',
        text: `I'm on NEX — connect with me at ${publicUrl}`,
        url: publicUrl,
      });
    } catch {
      // User cancelled or share denied; ignore.
    }
  }

  const whatsappHref =
    'https://wa.me/?text=' +
    encodeURIComponent(`I'm on NEX — connect with me at ${publicUrl}`);

  const continueHref = returnTo ?? `/${slug}`;

  return (
    <section
      className="relative overflow-hidden rounded-2xl bg-black/60 p-4 ring-1 ring-inset ring-orange-400/50 shadow-[0_10px_40px_rgba(255,120,30,0.28)] backdrop-blur-sm"
      data-testid="claim-success-face"
    >
      {/* Confetti layer sits behind the content but inside the card. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {confetti.map((p) => (
          <span
            key={p.id}
            className="nx-ccf-piece"
            style={{
              left: `${p.leftPct}%`,
              backgroundColor: p.color,
              animationDelay: `${p.delay}ms`,
              animationDuration: `${p.duration}ms`,
              // Use CSS custom properties so the keyframes can read
              // per-particle rotation/drift without generating one
              // keyframe rule per particle.
              ['--nx-ccf-drift' as string]: `${p.driftPx}px`,
              ['--nx-ccf-spin' as string]: `${p.spinDeg}deg`,
            }}
          />
        ))}
      </div>

      <div className="relative flex flex-col items-center text-center">
        {/* Check-in-halo glyph */}
        <span
          aria-hidden="true"
          className="grid h-14 w-14 place-items-center rounded-full bg-gradient-to-br from-emerald-400 to-emerald-600 text-white ring-2 ring-emerald-300/40 shadow-[0_8px_30px_rgba(16,185,129,0.45)]"
        >
          <svg
            width="30"
            height="30"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M5 12l5 5L20 7" />
          </svg>
        </span>

        <h3
          className="mt-3 text-[17px] font-extrabold tracking-tight text-white"
          data-testid="claim-success-title"
        >
          Congratulations with your new nexapp.id account.
        </h3>
        <p className="mt-1.5 text-[12.5px] leading-snug text-white/75">
          Now let&apos;s share your NEX ID to connect with friends.
        </p>

        {/* URL pill — tap to copy. */}
        <button
          type="button"
          onClick={copy}
          className="mt-4 inline-flex w-full items-center justify-between gap-2 rounded-full bg-black/60 px-3.5 py-2.5 text-left ring-1 ring-inset ring-orange-400/40 transition-colors hover:ring-orange-300/70"
          data-testid="claim-success-url-copy"
          aria-label={copied ? 'Link copied' : `Copy ${publicUrl}`}
        >
          <span className="min-w-0 flex-1 truncate font-mono text-[12.5px] font-semibold text-orange-200">
            nexapp.id/{slug}
          </span>
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-white/85">
            {copied ? (
              <>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <path d="M5 12l5 5L20 7" />
                </svg>
                Copied
              </>
            ) : (
              <>
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect x="9" y="9" width="12" height="12" rx="2" />
                  <path d="M5 15V5a2 2 0 0 1 2-2h10" />
                </svg>
                Copy
              </>
            )}
          </span>
        </button>

        {/* Share row */}
        <div className="mt-3 grid w-full grid-cols-2 gap-2">
          {canWebShare && (
            <button
              type="button"
              onClick={webShare}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#ff8a2a] to-[#ff5a00] px-3 py-2.5 text-[12px] font-semibold text-white ring-1 ring-inset ring-orange-300/50 shadow-[0_6px_18px_rgba(255,120,30,0.4)] transition-transform active:scale-[0.98]"
              data-testid="claim-success-share"
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7" />
                <polyline points="16 6 12 2 8 6" />
                <line x1="12" y1="2" x2="12" y2="15" />
              </svg>
              Share
            </button>
          )}
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className={
              'inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#25D366] px-3 py-2.5 text-[12px] font-semibold text-white ring-1 ring-inset ring-emerald-300/40 shadow-[0_6px_18px_rgba(37,211,102,0.4)] transition-transform active:scale-[0.98] ' +
              (canWebShare ? '' : 'col-span-2')
            }
            data-testid="claim-success-whatsapp"
          >
            <svg
              width="14"
              height="14"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M17.5 14.4c-.3-.2-1.7-.8-2-.9-.3-.1-.5-.2-.7.2-.2.3-.8.9-.9 1.1-.2.2-.3.2-.6.1-.3-.2-1.2-.4-2.3-1.4-.9-.8-1.4-1.7-1.6-2-.2-.3 0-.5.1-.7.1-.1.3-.3.4-.5.1-.2.2-.3.3-.5.1-.2 0-.4 0-.5 0-.2-.7-1.7-.9-2.3-.3-.6-.5-.5-.7-.5H7.8c-.2 0-.5.1-.8.4-.3.3-1 1-1 2.4 0 1.4 1 2.8 1.2 3 .2.2 2 3 4.8 4.2.7.3 1.2.5 1.6.6.7.2 1.3.2 1.8.1.6-.1 1.7-.7 1.9-1.4.2-.7.2-1.2.2-1.4-.1-.1-.3-.2-.6-.4zM12 2C6.5 2 2 6.5 2 12c0 1.8.5 3.5 1.3 5L2 22l5.2-1.3c1.4.8 3 1.2 4.8 1.2 5.5 0 10-4.5 10-10S17.5 2 12 2zm0 18c-1.7 0-3.2-.5-4.5-1.3l-.3-.2-3.1.8.8-3-.2-.3C3.8 15 3.3 13.5 3.3 12c0-4.8 3.9-8.7 8.7-8.7s8.7 3.9 8.7 8.7-3.9 8.7-8.7 8.7z" />
            </svg>
            WhatsApp
          </a>
        </div>

        {/* Continue CTA */}
        <Link
          href={continueHref}
          className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-black/60 px-4 py-2.5 text-[12.5px] font-semibold text-white/90 ring-1 ring-inset ring-white/15 transition-colors hover:bg-black/80 hover:text-white"
          data-testid="claim-success-continue"
        >
          {returnTo ? 'Continue' : 'Go to my page'}
          <svg
            width="12"
            height="12"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <polyline points="9 6 15 12 9 18" />
          </svg>
        </Link>
      </div>
    </section>
  );
}

// ──────────────────────────────────────────────────────────────────────
// Confetti data + CSS
// ──────────────────────────────────────────────────────────────────────

interface ConfettiParticle {
  id: number;
  leftPct: number;
  color: string;
  delay: number;
  duration: number;
  driftPx: number;
  spinDeg: number;
}

const CONFETTI_COLORS = [
  '#ff8a2a',
  '#ff5a00',
  '#ffb45a',
  '#10b981',
  '#fde047',
  '#ffffff',
];

function buildConfetti(n: number): ConfettiParticle[] {
  const out: ConfettiParticle[] = [];
  for (let i = 0; i < n; i++) {
    out.push({
      id: i,
      leftPct: Math.random() * 100,
      color:
        CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]!,
      delay: Math.floor(Math.random() * 600),
      duration: 1600 + Math.floor(Math.random() * 1400),
      driftPx: Math.floor((Math.random() - 0.5) * 140),
      spinDeg: Math.floor((Math.random() - 0.5) * 900),
    });
  }
  return out;
}

const CONFETTI_CSS = `
.nx-ccf-piece {
  position: absolute;
  top: -12px;
  width: 7px;
  height: 11px;
  border-radius: 1.5px;
  opacity: 0;
  transform: translate3d(0, -20px, 0) rotate(0);
  animation-name: nx-ccf-fall;
  animation-timing-function: cubic-bezier(.22,1,.36,1);
  animation-iteration-count: 1;
  animation-fill-mode: forwards;
  will-change: transform, opacity;
}
@keyframes nx-ccf-fall {
  0%   { opacity: 0; transform: translate3d(0, -20px, 0) rotate(0); }
  10%  { opacity: 1; }
  100% {
    opacity: 0;
    transform: translate3d(var(--nx-ccf-drift, 0), 520px, 0) rotate(var(--nx-ccf-spin, 0deg));
  }
}
@media (prefers-reduced-motion: reduce) {
  .nx-ccf-piece { animation: none; opacity: 0; }
}
`;
