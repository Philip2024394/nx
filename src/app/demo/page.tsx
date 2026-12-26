/**
 * /demo — Index of local NEX demonstrations.
 *
 * Entry point so the owner can reach each demonstration surface without
 * remembering URLs. All demos on this index are local-only, use mock
 * data, and never write to real NEX records.
 */
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Demo index · NEX',
};

const DEMOS = [
  {
    href: '/demo/creator-services',
    title: 'Creator Feed · Creator Services',
    body:
      'Scroll a vertical creator feed, watch a video post, see the Creator Services container directly underneath, compare three packages, select one, press Hire Creator, and land in a chat preview — the complete customer journey.',
    badge: 'Customer journey',
  },
  {
    href: '/demo/creator-editor',
    title: 'Creator Service editor',
    body:
      'Shows how a creator configures a service using the existing product editor, with the Creator Service kind toggle and three-package variant panel exposed. Publish routes to the demo feed.',
    badge: 'Creator journey',
  },
  {
    href: '/demo/chat-starter',
    title: 'Personal chat starter',
    body:
      'Entry point for an ordinary person-to-person conversation inside the shared NEX chat — no Hire brief, no payment safety notice. Proves the chat surface supports non-Hire conversation kinds.',
    badge: 'Universal chat',
  },
];

export default function DemoIndexPage() {
  return (
    <main className="min-h-screen bg-ink-50">
      <div className="mx-auto max-w-2xl px-4 py-10">
        <h1 className="text-2xl font-bold text-ink-900">NEX demonstrations</h1>
        <p className="mt-2 text-sm text-ink-600">
          Local-only mock experiences. No Supabase writes. No real customer
          records or messages.
        </p>

        <ul className="mt-6 space-y-3">
          {DEMOS.map((d) => (
            <li key={d.href}>
              <Link
                href={d.href}
                className="block rounded-2xl border border-ink-100 bg-white p-5 transition hover:border-brand-500/60 hover:shadow-[0_8px_24px_rgba(10,11,16,0.08)]"
              >
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-ink-900">
                    {d.title}
                  </h2>
                  <span className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600">
                    {d.badge}
                  </span>
                </div>
                <p className="mt-1 text-sm leading-snug text-ink-600">{d.body}</p>
                <span className="mt-2 inline-block text-xs font-semibold text-brand-600">
                  Open →
                </span>
              </Link>
            </li>
          ))}
        </ul>

        <p className="mt-8 text-center text-[11px] text-ink-400">
          Demo surfaces are isolated under <code>src/app/demo/*</code> and{' '}
          <code>src/lib/demo/*</code>.
        </p>
      </div>
    </main>
  );
}
