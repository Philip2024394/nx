/**
 * /demo/chat/[conversationId] — DEMONSTRATION chat screen showing the
 * Hire Creator handoff landing.
 *
 * Shows:
 *   - Service-context header (creator, service, selected package).
 *   - The customer's opener message (fetched from sessionStorage).
 *   - A composer so the owner can see what sending another message looks
 *     like. Submissions are local-only — appended to React state.
 */
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ChatDemoClient } from './ChatDemoClient';

export const dynamic = 'force-dynamic';

export default async function ChatDemoPage({
  params,
}: {
  params: Promise<{ conversationId: string }>;
}) {
  const { conversationId } = await params;
  if (!conversationId.startsWith('demo_conv_')) notFound();

  return (
    <main className="flex min-h-screen flex-col bg-ink-50">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-white">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <Link
            href="/demo/creator-services"
            className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100"
            aria-label="Back to feed"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
              <path d="M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
            </svg>
          </Link>
          <h1 className="flex-1 text-base font-bold text-ink-900">NEX Chat</h1>
          <span className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600">
            Demo
          </span>
        </div>
      </header>

      <ChatDemoClient conversationId={conversationId} />
    </main>
  );
}
