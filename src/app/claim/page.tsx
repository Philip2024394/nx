import { getOrCreateVisitor } from '@/lib/session/session';
import ClaimForm from '@/components/ClaimForm';
import PageShell from '@/components/PageShell';
import { TERMS_VERSION, PRIVACY_VERSION } from '@/lib/legal/versions';

export const dynamic = 'force-dynamic';

export default async function ClaimPage() {
  const visitor = await getOrCreateVisitor();
  const isGuest = visitor.state === 'guest';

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
            <ClaimForm termsVersion={TERMS_VERSION} privacyVersion={PRIVACY_VERSION} />
          </section>
        </>
      ) : (
        <section className="rounded-2xl border border-ink-100 bg-ink-50 p-4 text-sm">
          <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-400">Already claimed</div>
          <div className="font-mono mt-1">{visitor.nexId}</div>
          {visitor.slug && <div className="text-xs text-ink-400 mt-1">{visitor.slug}</div>}
          <a href="/me" className="mt-3 inline-block rounded-md bg-brand-500 text-white px-3 py-1 text-sm font-semibold hover:bg-brand-600">
            Go to Your account
          </a>
        </section>
      )}
    </PageShell>
  );
}
