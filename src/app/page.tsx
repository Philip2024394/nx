import Link from 'next/link';
import { getOrCreateVisitor } from '@/lib/session/session';
import HomeContactsLauncher from '@/components/HomeContactsLauncher';

// Minting the guest identity here (if absent) means every NEX visitor leaves
// the landing page already holding a guest cookie — share links then "just
// work" without a second redirect.
export default async function Home() {
  const visitor = await getOrCreateVisitor();
  return (
    <main className="relative min-h-screen flex flex-col items-center justify-center px-6 py-12 text-center">
      <HomeContactsLauncher />
      <div className="max-w-md w-full">
        <div className="mx-auto w-16 h-16 rounded-2xl bg-brand-500 text-white grid place-items-center text-3xl font-black">
          N
        </div>
        <h1 className="mt-6 text-3xl font-bold tracking-tight">NEX</h1>
        <p className="mt-2 text-ink-400">
          Your personal destination for chat and shop. Share your link. People chat with you immediately.
          No registration required for visitors.
        </p>

        <div className="mt-8 grid gap-3">
          <Link
            className="rounded-xl bg-brand-500 text-white py-3 font-medium shadow-soft hover:bg-brand-600"
            href="/alex"
          >
            See a demo NEX destination → /alex
          </Link>
          <Link
            className="rounded-xl border border-ink-200 py-3 font-medium hover:bg-ink-50"
            href="/maya"
          >
            Another demo → /maya
          </Link>
          <Link
            className="rounded-xl border border-ink-200 py-3 font-medium hover:bg-ink-50"
            href="/inbox"
          >
            Your inbox
          </Link>
        </div>

        <div className="mt-8 text-xs text-ink-400 text-left rounded-xl bg-white p-4 shadow-soft">
          <div className="font-semibold text-ink-700 mb-1">You are:</div>
          <div>
            <span className="font-mono">{visitor.nexId}</span> · {visitor.state}
            {visitor.state === 'guest' ? ' (automatic — no registration)' : ''}
          </div>
        </div>
      </div>
    </main>
  );
}
