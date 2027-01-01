/**
 * Dev-only side-by-side comparison of two sample Link Pages.
 *
 * Dev scaffolding 2026-12-30: renders `/link-page/sample-1` and
 * `/link-page/sample-2` in two iframes next to each other so the owner
 * can iterate on two Link Page design directions in parallel on a
 * desktop viewport.
 *
 * Lives OUTSIDE the `(chassis)` route group so this page itself paints
 * full-width; each iframe internally loads a chassis-wrapped sample
 * route, so the iPhone frame still renders around each sample.
 *
 * Non-indexed, not linked from any production surface.
 */
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = {
  title: 'Dev · Link Page compare (1 vs 2)',
  description: 'Side-by-side view of /link-page/sample-1 and /link-page/sample-2.',
  robots: { index: false, follow: false },
};

const IFRAME_WIDTH = 460;
const IFRAME_HEIGHT = 940;

export default function LinkPageComparePage() {
  return (
    <main className="min-h-screen bg-neutral-950 text-neutral-100">
      <header className="sticky top-0 z-10 flex items-center justify-between gap-4 border-b border-white/10 bg-neutral-950/90 px-6 py-3 backdrop-blur">
        <div className="flex items-baseline gap-3">
          <h1 className="text-sm font-semibold uppercase tracking-wider text-neutral-200">
            Link Page · side-by-side
          </h1>
          <span className="text-xs text-neutral-500">dev-only · not indexed</span>
        </div>
        <nav className="flex items-center gap-3 text-xs text-neutral-400">
          <Link
            href="/link-page/sample-1"
            prefetch={false}
            target="_blank"
            rel="noreferrer"
            className="rounded px-2 py-1 ring-1 ring-inset ring-white/15 hover:text-white hover:ring-white/40"
          >
            Open 1
          </Link>
          <Link
            href="/link-page/sample-2"
            prefetch={false}
            target="_blank"
            rel="noreferrer"
            className="rounded px-2 py-1 ring-1 ring-inset ring-white/15 hover:text-white hover:ring-white/40"
          >
            Open 2
          </Link>
          <Link
            href="/link-page/sample"
            prefetch={false}
            target="_blank"
            rel="noreferrer"
            className="rounded px-2 py-1 ring-1 ring-inset ring-white/15 hover:text-white hover:ring-white/40"
          >
            Original
          </Link>
        </nav>
      </header>

      <div className="flex min-h-[calc(100vh-56px)] flex-row items-start justify-center gap-6 overflow-x-auto px-6 py-6">
        {[
          { label: '1', src: '/link-page/sample-1' },
          { label: '2', src: '/link-page/sample-2' },
        ].map((pane) => (
          <section
            key={pane.label}
            className="flex flex-col items-center gap-2"
            style={{ width: IFRAME_WIDTH }}
          >
            <div className="flex w-full items-center justify-between text-xs text-neutral-400">
              <span className="font-mono text-base font-semibold text-neutral-200">
                {pane.label}
              </span>
              <code className="text-[11px] text-neutral-500">{pane.src}</code>
            </div>
            <iframe
              title={`Sample ${pane.label}`}
              src={pane.src}
              width={IFRAME_WIDTH}
              height={IFRAME_HEIGHT}
              className="rounded-xl bg-black ring-1 ring-white/10 shadow-2xl"
              loading="eager"
            />
          </section>
        ))}
      </div>
    </main>
  );
}
