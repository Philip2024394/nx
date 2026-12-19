import { getOrCreateVisitor } from '@/lib/session/session';
import ClaimForm from '@/components/ClaimForm';
import PageShell from '@/components/PageShell';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';
import { toSafeLocalPath } from '@/lib/safe-redirect';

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

  return (
    <PageShell
      title={isGuest ? 'Guest account' : 'NEX identity'}
      subtitle={isGuest
        ? 'Make your NEX identity yours. Keep your conversations and personalise your profile.'
        : 'Your NEX identity is already claimed.'}
    >
      {isGuest ? (
        <>
          <section className="rounded-2xl border border-ink-100 bg-ink-50 p-4">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">You are currently</div>
            <div className="font-mono mt-1">{visitor.nexId}</div>
            <div className="text-xs text-ink-400 mt-1">NEX Guest — automatic, no registration</div>
          </section>

          <section className="mt-5">
            <h2 className="text-lg font-bold text-ink-700">Claim your NEX ID</h2>
            <p className="text-sm text-ink-400 mt-1">
              Secure your identity, keep your conversations, and access them from any device.
            </p>
            <ClaimForm termsVersion={TERMS_VERSION} privacyVersion={PRIVACY_VERSION} returnTo={returnTo} />
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-ink-100 bg-ink-50 p-4 text-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Already claimed</div>
          <div className="font-mono mt-1">{visitor.nexId}</div>
          {visitor.slug && <div className="text-xs text-ink-400 mt-1">{visitor.slug}</div>}
          {/* Honour a validated return path for claimed visitors too — a
              user who followed `/claim?return=/packages` while already
              claimed should not be stranded on this page. */}
          <a
            href={returnTo ?? '/me'}
            className="mt-3 inline-block rounded-md bg-brand-500 text-white px-3 py-1 text-sm font-semibold hover:bg-brand-600"
          >
            {returnTo ? 'Continue' : 'Go to Your account'}
          </a>
        </section>
      )}
    </PageShell>
  );
}
