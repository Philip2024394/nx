/**
 * /demo/hire?serviceId=…&packageId=…
 *
 * DEMONSTRATION hire-handoff screen. Step 7-8 of the customer journey:
 * the viewer sees the selected package, can edit the first message that
 * will open the chat, and presses "Send to Chat" to land in the chat
 * screen with the service context attached.
 *
 * Nothing on this page writes to the real store or Supabase. It uses a
 * query-string handoff to carry the selection to `/demo/chat`.
 */
import { notFound } from 'next/navigation';
import Link from 'next/link';
import { getDemoPackageById, formatDemoPrice } from '@/lib/demo/creator-services';
import { HireHandoffClient } from './HireHandoffClient';

export const dynamic = 'force-dynamic';

export default async function HireHandoffPage({
  searchParams,
}: {
  searchParams: Promise<{ serviceId?: string; packageId?: string }>;
}) {
  const sp = await searchParams;
  const serviceId = sp.serviceId ?? '';
  const packageId = sp.packageId ?? '';
  const match = getDemoPackageById(serviceId, packageId);
  if (!match) notFound();
  const { service, pkg } = match;

  const defaultMessage =
    `Hi ${service.creator.displayName.split(' ')[0]} — I'd like to hire you for your ` +
    `"${service.product.name}" (${pkg.label}, ${formatDemoPrice(pkg.priceMinor)}, ${pkg.turnaround}). ` +
    `Happy to share the brief in chat. Thanks!`;

  return (
    <main className="min-h-screen bg-ink-50">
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
          <div className="min-w-0 flex-1">
            <h1 className="text-base font-bold text-ink-900">Hire creator</h1>
            <p className="text-xs text-ink-500">Review and send to chat</p>
          </div>
          <span className="rounded-full border border-brand-500/50 bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600">
            Demo
          </span>
        </div>
      </header>

      <div className="mx-auto max-w-xl space-y-4 px-4 py-6">
        {/* Selected package summary */}
        <section className="overflow-hidden rounded-2xl border border-ink-100 bg-white">
          <div className="flex items-start gap-3 border-b border-ink-100 bg-ink-50/40 px-4 py-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={service.creator.profileImage}
              alt=""
              className="h-12 w-12 rounded-full border border-ink-100 object-cover"
            />
            <div className="min-w-0">
              <div className="text-sm font-semibold text-ink-900">
                You&apos;re hiring {service.creator.displayName}
              </div>
              <div className="text-xs text-ink-500">
                {service.creator.handle} · {service.creator.tagline}
              </div>
            </div>
          </div>
          <div className="px-4 py-3">
            <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
              Service
            </div>
            <div className="mt-0.5 text-sm font-semibold text-ink-900">
              {service.product.name}
            </div>

            <div className="mt-3 rounded-xl border border-brand-500/40 bg-brand-500/5 p-3">
              <div className="flex items-baseline justify-between gap-3">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-brand-600">
                    Selected package
                  </div>
                  <div className="mt-0.5 text-base font-bold text-ink-900">
                    {pkg.label}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-base font-bold text-ink-900">
                    {formatDemoPrice(pkg.priceMinor)}
                  </div>
                  <div className="text-[11px] text-ink-500">{pkg.turnaround}</div>
                </div>
              </div>
              <p className="mt-2 text-xs leading-snug text-ink-700">{pkg.description}</p>
              <ul className="mt-2 space-y-1 text-xs text-ink-700">
                {pkg.includes.map((item, i) => (
                  <li key={i} className="flex gap-2">
                    <span
                      aria-hidden
                      className="mt-[3px] block h-1 w-1 flex-none rounded-full bg-brand-500"
                    />
                    <span className="leading-snug">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <p className="mt-3 rounded-lg bg-ink-50 p-2 text-[11px] leading-snug text-ink-600">
              <strong>0% NEX commission.</strong> Payment is a direct agreement
              between you and the creator, settled outside NEX. The chat carries
              the package context so you can agree on brief, delivery and pricing.
            </p>
          </div>
        </section>

        {/* First message editor + send */}
        <HireHandoffClient
          serviceId={service.product.id}
          packageId={pkg.id}
          creatorFirstName={service.creator.displayName.split(' ')[0] ?? 'creator'}
          defaultMessage={defaultMessage}
        />
      </div>
    </main>
  );
}
