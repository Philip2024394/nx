/**
 * /claim — guest identity claim page.
 *
 * Owner directive 2027-01-02 — full redesign to match the NX app theme:
 *   • Stormy wallpaper (shared with Settings / Shop sub-pages) instead
 *     of the generic phone wallpaper painted by PageShell.
 *   • No PageShell — the earlier PageShell identity header injected an
 *     avatar on the left. Owner: "we dont need avatar on this page".
 *     The page now renders its own NX-chassis header: "N" brand tile +
 *     page title on the left, back button on the right.
 *   • The identity block (N logo square on the left, "NEX Guest" label
 *     on top, NX-ID underneath) lives as a dedicated glossy card, no
 *     avatar. Live-mirrored with the ClaimForm as the visitor types.
 *   • Dark glossy orange-ring cards throughout — same visual language
 *     as Wholesale / Source / NEX City tiles.
 *
 * Supports an optional `?return=<local-path>` parameter so a guest
 * who was redirected here from `/packages` (or any other authenticated
 * page) lands back where they started after claiming. The value is
 * validated SERVER-SIDE via `toSafeLocalPath` — absolute URLs,
 * protocol-relative URLs, backslash tricks and control characters are
 * rejected and the page falls back to its historical defaults
 * (post-claim: `/${slug}`; already-claimed: `/me`). This closes the
 * guest-journey gap flagged by the owner on 2026-12-19 without opening
 * an open-redirect vector.
 */
import Link from 'next/link';
import { getOrCreateVisitor } from '@/lib/session/session';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';
import { toSafeLocalPath } from '@/lib/safe-redirect';
import { CTAPillLink } from '@/components/ui/CTAPill';
import { ClaimDraftProvider } from '@/components/claim/ClaimDraft';
import { ClaimIdentityHero } from '@/components/claim/ClaimIdentityHero';
import { ClaimCardFlip } from '@/components/claim/ClaimCardFlip';

export const dynamic = 'force-dynamic';

export default async function ClaimPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const visitor = await getOrCreateVisitor();
  const isGuest = visitor.state === 'guest';

  const sp = await searchParams;
  const rawReturn = Array.isArray(sp.return) ? sp.return[0] : sp.return;
  const returnTo = toSafeLocalPath(rawReturn);

  // Historical NX-ID presentation — the stored id carries an `NG-`
  // prefix for guest accounts; the page has always shown it to the
  // visitor with the public `NX-` prefix instead. Preserve that.
  const publicNexId = visitor.nexId ? visitor.nexId.replace(/^NG-/, 'NX-') : '';

  return (
    <ClaimDraftProvider
      // Pre-populate with the visitor's current stored name so the
      // identity hero does not flash "NEX Guest" for someone who has
      // already set a display name. The provider owns the draft from
      // that seed forward; the ClaimForm reads/writes it as the user
      // types, and ClaimIdentityHero mirrors it.
      initialDisplayName={visitor.displayName ?? ''}
      initialCountry={visitor.country ?? ''}
    >
      <div
        // Wallpaper-to-footer-edge rule (sealed 2027-01-01): every NX
        // chassis page under a visible GlobalFooter must guarantee the
        // wallpaper paints the full app height to the footer phone
        // edge. `min-h-screen` covers mobile (natural-flow chassis,
        // fixed footer overlays viewport), `sm:min-h-full` covers
        // desktop (absolute scroll wrapper inside the PhoneFrame
        // panel).
        className="relative min-h-screen w-full text-white sm:min-h-full"
        style={{
          backgroundImage:
            "linear-gradient(to bottom, rgba(0,0,0,0.45), rgba(0,0,0,0.45) 50%, rgba(0,0,0,0.75)), url('/nex-wallpaper-stormy.png')",
          backgroundSize: 'cover, cover',
          backgroundPosition: 'center, center',
          backgroundRepeat: 'no-repeat, no-repeat',
        }}
      >
        <div className="relative mx-auto flex w-full max-w-md flex-col gap-4 px-5 pt-5 pb-28">
          {/* ─── Top header: brand N + title left, back-to-home right ── */}
          <header className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <span
                aria-hidden="true"
                className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_8px_22px_rgba(255,120,30,0.45)]"
                style={{
                  backgroundImage:
                    'linear-gradient(135deg, #ff8a2a 0%, #ff5a00 100%)',
                  fontFamily: 'serif',
                  fontStyle: 'italic',
                  fontWeight: 900,
                  fontSize: 22,
                  letterSpacing: '-0.02em',
                }}
              >
                N
              </span>
              <div className="min-w-0 leading-tight">
                <h1 className="m-0 truncate text-[18px] font-extrabold tracking-tight text-white">
                  {isGuest ? 'Guest account' : 'NEX identity'}
                </h1>
                <p className="mt-0.5 truncate text-[11px] text-white/65">
                  {isGuest
                    ? 'Personalise your profile'
                    : 'Your identity is claimed'}
                </p>
              </div>
            </div>
            <Link
              href="/me"
              aria-label="Back"
              className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-black/55 text-white/85 ring-1 ring-inset ring-orange-400/40 shadow-[0_4px_14px_rgba(255,120,30,0.25)] transition-colors hover:bg-black/75 hover:text-white"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
            </Link>
          </header>

          {/* ─── Hero intro ────────────────────────────────────────── */}
          <div>
            <h2 className="m-0 text-[22px] font-extrabold tracking-tight text-white">
              {isGuest ? 'Guest account' : 'NEX identity'}
            </h2>
            <p className="mt-1 text-[12.5px] leading-snug text-white/70">
              {isGuest
                ? 'Make your NEX identity yours. Keep your conversations and personalise your profile.'
                : 'Your NEX identity is already claimed.'}
            </p>
          </div>

          {isGuest ? (
            <>
              {/* ─── Identity hero card ───────────────────────────────
                  N logo square on the left; "NEX Guest" (live-mirrored
                  with the display-name input) on top; NX-ID underneath.
                  Replaces the previous ClaimIdentityBanner — no
                  avatar, no separate "You are currently" caption
                  card. Owner directive 2027-01-02. */}
              <ClaimIdentityHero nexId={publicNexId} />

              {/* ─── Claim container (with flip-to-celebrate) ───────
                  Owner directive 2027-01-02: on successful claim the
                  container flips in 3D to reveal a congratulations +
                  share face, with a confetti shower. The flip is
                  implemented in `ClaimCardFlip` (client component).
                  The server page passes server-controlled versions and
                  the validated return path through to the form. */}
              <ClaimCardFlip
                termsVersion={TERMS_VERSION}
                privacyVersion={PRIVACY_VERSION}
                returnTo={returnTo}
              />
            </>
          ) : (
            <section className="rounded-2xl bg-black/55 p-4 ring-1 ring-inset ring-orange-400/40 shadow-[0_8px_30px_rgba(255,120,30,0.18)] backdrop-blur-sm">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-orange-300">
                Already claimed
              </div>
              <div className="mt-1 font-mono text-lg font-bold text-white">
                {publicNexId}
              </div>
              {visitor.slug && (
                <div className="mt-1 text-xs text-white/65">
                  {visitor.slug}
                </div>
              )}
              {/* Honour a validated return path for claimed visitors too
                  — a user who followed `/claim?return=/packages` while
                  already claimed should not be stranded on this page. */}
              <CTAPillLink href={returnTo ?? '/me'} className="mt-3" compact>
                {returnTo ? 'Continue' : 'Go to Your account'}
              </CTAPillLink>
            </section>
          )}
        </div>
      </div>
    </ClaimDraftProvider>
  );
}
