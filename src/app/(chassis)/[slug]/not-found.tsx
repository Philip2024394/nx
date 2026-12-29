import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-screen grid place-items-center px-6 text-center">
      <div>
        <h1 className="text-2xl font-bold">This NEX destination doesn&apos;t exist</h1>
        <p className="mt-2 text-ink-400">The link may have been changed or removed.</p>
        <Link href="/" className="mt-6 inline-block rounded-xl bg-brand-500 text-white px-4 py-2 font-medium">
          Go home
        </Link>
      </div>
    </main>
  );
}
