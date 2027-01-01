import { getOrCreateVisitor } from '@/lib/session/session';
import ClaimForm from '@/components/ClaimForm';
import PageShell from '@/components/PageShell';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';
import { toSafeLocalPath } from '@/lib/safe-redirect';
import { CTAPillLink } from '@/components/ui/CTAPill';
import { ClaimDraftProvider } from '@/components/claim/ClaimDraft';
import { ClaimLiveIdentity } from '@/components/claim/ClaimLiveIdentity';
import { ClaimIdentityBanner } from '@/components/claim/ClaimIdentityBanner';

export const dynamic = 'force-dynamic';

/**
 * /claim — guest identity claim page.
 *
 * Supports an optional `?return=<local-path>` parameter so a guest who
 * was redirected here from `/packages` (or any other authenticated page)
 * lands back where they started after claiming. The value is validated
 * SERVER-SIDE via `toSafeLocalPath` — absolute URLs, protocol-relative
 * URLs, backslash tricks and control characters are rejected and the
 * page falls back to its historical defaults (post-claim: `/${slug}`;
 * already-claimed: `/me`). This closes the guest-journey gap flagged by
 * the owner on 2026-12-19 without opening an open-redirect vector.
 */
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

  // Identity header props (owner directive 2026-12-29 — PageShell now
  // supports a richer avatar + state + location + hamburger header; the
  // claim surface is the first opt-in). stateLabel follows the same
  // pill vocabulary AccountClient uses so the two surfaces agree.
  const stateLabel = visitor.state === 'claimed'
    ? 'Claimed'
    : visitor.state === 'guest'
      ? 'NEX Guest'
      : 'Deleted';

  // Location is shown only if the user has opted in and populated city
  // / region — never automatic. Formatted as "City, Region" and trimmed
  // so missing pieces don't leave stray commas.
  const location = visitor.location && visitor.location.enabled
    ? [visitor.location.city, visitor.location.region].filter(Boolean).join(', ') || null
    : null;

  return (
    <ClaimDraftProvider
      // Pre-populate with the visitor's current stored name so the
      // header does not flash "NEX Guest" for someone who has already
      // set a display name. The provider owns the draft from that
      // seed forward; the ClaimForm reads/writes it as the user
      // types, and ClaimLiveIdentity mirrors it into the header.
      initialDisplayName={visitor.displayName ?? ''}
      initialCountry={visitor.country ?? ''}
    >
    <PageShell
      title={isGuest ? 'Guest account' : 'NEX identity'}
      subtitle={isGuest
        ? 'Make your NEX identity yours. Keep your conversations and personalise your profile.'
        : 'Your NEX identity is already claimed.'}
      identity={{
        profileImage: visitor.profileImage,
        displayName: visitor.displayName,
        stateLabel,
        location,
      }}
      wallpaperSrc="/nex-wallpaper-phone.png?v=2"
      identityLiveSlot={<ClaimLiveIdentity fallbackName={visitor.displayName ?? ''} />}
    >
      {isGuest ? (
        <>
          {/*
            Identity banner — mirrors the IdentityHero treatment in
            AccountClient so the claim entry point shares the NEX
            Directory glossy-black + orange rim language. Owner
            directive 2026-12-30: the caption is now a live mirror of
            the ClaimDraft context — as the visitor types their name
            and picks their country the "NEX Guest — automatic, no
            registration" tail is replaced with their own values.
          */}
          <ClaimIdentityBanner nexId={visitor.nexId} />

          {/*
            Claim card — tinted-black panel + orange rim + orange glow
            (same chrome as HubLink / Call Centre tiles). The shield
            glyph sits in a black icon tile to match the Settings hub
            icon vocabulary.
          */}
          <section className="mt-5 rounded-2xl border-2 border-brand-500/80 bg-gradient-to-b from-ink-700 via-ink-800 to-black p-4 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_3px_10px_rgba(255,114,0,0.2)]">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="w-10 h-10 shrink-0 grid place-items-center rounded-xl bg-black/50 ring-1 ring-brand-500/40 text-brand-500 drop-shadow-[0_1px_2px_rgba(255,114,0,0.4)]"
              >
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3 4 6v6c0 4.5 3.2 8.5 8 10 4.8-1.5 8-5.5 8-10V6l-8-3z" />
                  <path d="M8.5 12.2 11 14.7l4.5-5" />
                </svg>
              </span>
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-extrabold tracking-tight text-white leading-tight">Claim your NEX ID</h2>
                <p className="mt-0.5 text-[12px] leading-snug text-ink-300">
                  Secure your identity, keep your conversations, and access them from any device.
                </p>
              </div>
            </div>
            <ClaimForm termsVersion={TERMS_VERSION} privacyVersion={PRIVACY_VERSION} returnTo={returnTo} />
          </section>
        </>
      ) : (
        <section className="relative overflow-hidden rounded-2xl border-2 border-brand-500 p-4 bg-gradient-to-br from-black via-ink-900 to-black shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_6px_18px_rgba(0,0,0,0.25)] text-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-brand-400">Already claimed</div>
          <div className="mt-1 font-mono text-lg font-bold text-white">{visitor.nexId}</div>
          {visitor.slug && <div className="mt-1 text-xs text-ink-300">{visitor.slug}</div>}
          {/* Honour a validated return path for claimed visitors too — a
              user who followed `/claim?return=/packages` while already
              claimed should not be stranded on this page. */}
          <CTAPillLink href={returnTo ?? '/me'} className="mt-3" compact>
            {returnTo ? 'Continue' : 'Go to Your account'}
          </CTAPillLink>
        </section>
      )}
    </PageShell>
    </ClaimDraftProvider>
  );
}
