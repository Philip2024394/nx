import { getOrCreateVisitor } from '@/lib/session/session';
import ClaimForm from '@/components/ClaimForm';

export const dynamic = 'force-dynamic';

export default async function ClaimPage() {
  const visitor = await getOrCreateVisitor();
  return (
    <main className="min-h-screen max-w-md mx-auto bg-white px-5 py-8">
      <h1 className="text-2xl font-bold">Claim your NEX ID</h1>
      <p className="mt-2 text-sm text-ink-400">
        Secure your NEX identity, keep your conversations, and access them from any device.
      </p>
      <div className="mt-6 rounded-xl bg-ink-50 p-3 text-sm">
        <div className="text-xs text-ink-400">You are currently:</div>
        <div className="font-mono mt-1">{visitor.nexId}</div>
        <div className="text-xs text-ink-400 mt-1">{visitor.state === 'guest' ? 'NEX Guest — automatic, no registration' : 'Already claimed'}</div>
      </div>
      {visitor.state === 'guest' && <ClaimForm />}
    </main>
  );
}
