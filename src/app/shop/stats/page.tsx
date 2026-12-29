/**
 * /shop/stats — honest placeholder for Shop Insights.
 *
 * Scope boundary (owner-sealed 2026-12-19): this page MUST NOT
 * implement any part of the Shop Insights instrumentation proposal.
 * Specifically it must not:
 *   - add tracking, cookies, visitor fingerprints or event collection
 *   - create database tables or depend on analytics backends
 *   - fabricate sample numbers or placeholder metrics that could read
 *     as real data
 *   - set up consent UI (the real feature will carry its own consent
 *     and instrumentation design, separately approved)
 *
 * It exists only so the burger-menu "Shop stats" link lands somewhere
 * honest while the full feature is being prepared.
 *
 * Layout policy (owner directive, sealed): on desktop this page
 * renders inside the iPhone chassis via <PhoneFrame/>; on mobile the
 * chassis is dropped.
 */
import PhoneFrame from '@/components/PhoneFrame';

export const dynamic = 'force-dynamic';

export default function ShopStatsPage() {
  return (
    <main className="min-h-screen bg-ink-50/50 sm:bg-ink-100/40">
      <PhoneFrame ariaLabel="Shop stats — mobile preview">
        <div className="px-5 py-8">
          <h1 className="text-2xl font-bold">Shop stats</h1>

      <section className="mt-6 rounded-2xl border border-ink-100 bg-white p-5">
        <div className="text-[11px] uppercase tracking-[0.18em] font-bold text-brand-600">
          Coming soon
        </div>
        <h2 className="mt-2 text-lg font-semibold text-ink-900">
          Shop Insights is being prepared
        </h2>
        <p className="mt-2 text-sm text-ink-400 leading-relaxed">
          Traffic statistics for your shop are <strong>not available yet</strong>.
          No measurement is currently active on this page, and no
          numbers will be shown until the feature is fully designed
          and the owner has approved what should be measured and how.
        </p>
        <ul className="mt-4 space-y-2 text-sm text-ink-700">
          <li className="flex items-start gap-2">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
            <span>No tracking, cookies or visitor fingerprints on this page.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
            <span>No sample metrics or example figures — the screen stays empty until real data is collected with consent.</span>
          </li>
          <li className="flex items-start gap-2">
            <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-brand-500 shrink-0" aria-hidden="true" />
            <span>When the feature arrives, it will include its own consent flow and a clear description of what is counted.</span>
          </li>
        </ul>
      </section>

          <p className="mt-6 text-[11px] text-ink-400 leading-relaxed">
            This is a placeholder page. It does not represent a committed
            delivery date for the full Shop Insights feature.
          </p>
        </div>
      </PhoneFrame>
    </main>
  );
}
