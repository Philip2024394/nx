/**
 * /demo/creator-editor — DEMONSTRATION of the Creator Journey.
 *
 * The owner directive 2026-12-25 says: "Reuse the existing product
 * editor and established product model. Do not invent a separate
 * service catalogue."
 *
 * This page renders the Product editor with the `kind = creator_service`
 * toggle selected and the three-package variant panel exposed. It uses
 * the same visual language as `src/components/ListingEditor.tsx` so the
 * owner can see exactly how the service-mode editor looks. Save actions
 * are local-only in the demo — they route into `/demo/creator-services`
 * to show the resulting feed presentation.
 */
import type { Metadata } from 'next';
import Link from 'next/link';
import { DemoCreatorEditor } from '@/components/demo/DemoCreatorEditor';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'Demo · Creator service editor · NEX',
};

export default function CreatorEditorDemoPage() {
  return (
    <main className="min-h-screen bg-ink-50">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-white">
        <div className="mx-auto flex max-w-2xl items-center gap-3 px-4 py-3">
          <Link
            href="/demo/creator-services"
            className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100"
            aria-label="Back to feed"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
              <path d="M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
            </svg>
          </Link>
          <div className="flex-1">
            <h1 className="text-base font-bold text-ink-900">New listing · Creator</h1>
            <p className="text-xs text-ink-500">
              Same product editor · Creator Service mode
            </p>
          </div>
          <span className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600">
            Demo
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-2xl px-4 py-6">
        <section className="mb-5 rounded-2xl border border-brand-500/30 bg-brand-500/5 p-4 text-sm leading-snug text-ink-700">
          <p className="font-semibold text-ink-900">Creator Journey demonstration</p>
          <p className="mt-1 text-xs text-ink-600">
            This mirrors the existing Shop product editor
            (<code>src/components/ListingEditor.tsx</code>) with
            <strong> Creator Service</strong> mode selected. The form reuses the
            same <code>Product</code> model — the only additions are the
            <strong> kind toggle</strong>, up to three <strong>package variants</strong>,
            and a per-variant <strong>turnaround</strong> field, matching the
            schema in migration 0014.
          </p>
          <p className="mt-2 text-xs text-ink-600">
            Pressing <strong>Publish</strong> below is a demo action — it does not
            write to the real product store. It routes to the Creator Feed so you
            can see how the service appears to customers.
          </p>
        </section>

        <div className="rounded-2xl border border-ink-100 bg-white p-5 shadow-[0_1px_2px_rgba(10,11,16,0.06),0_8px_24px_rgba(10,11,16,0.06)]">
          <DemoCreatorEditor />
        </div>
      </div>
    </main>
  );
}
