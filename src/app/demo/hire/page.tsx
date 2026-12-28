/**
 * /demo/hire — revised two-route commission intake (owner-approved
 * 2026-12-26, supersedes the fixed-package handoff).
 *
 * Routes offered by the client component:
 *   1. Hire advertised gig — pick one of the creator's advertised
 *      packages.
 *   2. Request different work — custom brief. Description is the only
 *      required field; budget defaults to "open to proposals."
 *
 * URL semantics:
 *   /demo/hire?serviceId=X&packageId=Y — pre-selects Route 1 + pkg Y
 *   /demo/hire?serviceId=X             — pre-selects Route 1 + first pkg
 *   /demo/hire                         — redirects to /creator
 *
 * Nothing on this page writes to Supabase or any real NEX record.
 * Payment is handled directly between the parties for this demo; the
 * eventual NEX commercial model is deliberately NOT encoded in any
 * type or UI promise here.
 */
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { getDemoServiceById } from '@/lib/demo/creator-services';
import { HireHandoffClient } from './HireHandoffClient';

export const dynamic = 'force-dynamic';

export default async function HireIntakePage({
  searchParams,
}: {
  searchParams: Promise<{
    serviceId?: string;
    packageId?: string;
    /**
     * Opt-in real-mode switch. When `mode=real`, the intake POSTs to
     * `/api/hire/enquiries` and surfaces the server error — never
     * falls back to sessionStorage on failure. This is the entry point
     * the Hire API Playwright specs mount; it also lets the owner
     * exercise the real pipe once the Supabase binding is in place.
     * Default stays `demo` so the demo surface is unchanged.
     */
    mode?: string;
  }>;
}) {
  const sp = await searchParams;
  const serviceId = sp.serviceId ?? '';
  const realMode = sp.mode === 'real';

  // No creator context → redirect to discovery.
  if (!serviceId) {
    redirect('/creator');
  }

  const service = getDemoServiceById(serviceId);
  if (!service) {
    // Unknown service id — treat the same as "no creator chosen yet."
    redirect('/creator');
  }

  // Optional package hint. If missing/invalid, fall back to the
  // service's first package so Route 1 always has a selection.
  const hint = sp.packageId ?? '';
  const initialPackageId =
    hint && service.packages.some((p) => p.id === hint)
      ? hint
      : service.packages[0]?.id ?? '';

  return (
    <main className="min-h-screen bg-ink-50">
      <header className="sticky top-0 z-20 border-b border-ink-100 bg-white">
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          {/* Back → NEX directory (where the Creators card lives). */}
          <Link
            href="/"
            className="rounded-full p-1.5 text-ink-500 hover:bg-ink-100"
            aria-label="Back to NEX directory"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current" aria-hidden>
              <path d="M15.4 7.4L14 6l-6 6 6 6 1.4-1.4L10.8 12z" />
            </svg>
          </Link>
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold text-ink-900">Hire creator</h1>
            <p className="text-xs text-ink-500">Hire an advertised gig or send a custom brief</p>
          </div>
          <span
            data-testid="intake-mode-badge"
            className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600"
          >
            {realMode ? 'Real' : 'Demo'}
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-xl px-4 py-6">
        <HireHandoffClient
          service={service}
          initialPackageId={initialPackageId}
          mode={realMode ? 'real' : 'demo'}
          realCreatorUserId={realMode ? service.creator.id : undefined}
          realProductId={realMode ? service.product.id : undefined}
          realVariantId={realMode ? initialPackageId || null : undefined}
        />
      </div>
    </main>
  );
}
