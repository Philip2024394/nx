'use client';

/**
 * NEX Creator Services — polished container rendered beneath a creator's
 * feed video in the `/demo/creator-services` demonstration.
 *
 * Design goals (owner directive 2026-12-25):
 *   - Looks like a real NEX surface, not a wireframe or an ad card.
 *   - "CREATOR SERVICES" heading makes the relationship explicit.
 *   - Compact by default but always shows: title, from-price, Hire CTA.
 *   - Tapping a package highlights it (orange ring); the CTA then carries
 *     the selected package into the Hire → Chat handoff.
 *   - Works on desktop + mobile at the same visual weight.
 *   - NEX brand: light grey/white surface, orange accent (brand-500).
 *
 * This component is demo-only. The backing data is a hardcoded mock from
 * `@/lib/demo/creator-services`. Nothing persists; nothing hits Supabase.
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  type DemoCreatorService,
  type DemoServicePackage,
  formatDemoPrice,
  formatDemoPriceFrom,
} from '@/lib/demo/creator-services';

interface Props {
  service: DemoCreatorService;
}

export function CreatorServicesContainer({ service }: Props) {
  const router = useRouter();
  const [selectedPkgId, setSelectedPkgId] = useState<string>(service.packages[0]!.id);
  const [submitting, setSubmitting] = useState(false);

  const selectedPkg =
    service.packages.find((p) => p.id === selectedPkgId) ?? service.packages[0]!;

  const fromPrice = formatDemoPriceFrom(service.packages[0]!.priceMinor, 'GBP');

  function handleHire() {
    setSubmitting(true);
    const qs = new URLSearchParams({
      serviceId: service.product.id,
      packageId: selectedPkg.id,
    });
    router.push(`/demo/hire?${qs.toString()}`);
  }

  return (
    <section
      className="mt-3 overflow-hidden rounded-2xl border border-ink-100 bg-white shadow-[0_1px_2px_rgba(10,11,16,0.06),0_8px_24px_rgba(10,11,16,0.06)]"
      aria-label="Creator Services"
      data-demo="creator-services"
    >
      {/* Header — "CREATOR SERVICES" eyebrow + intro from the creator */}
      <header className="flex items-start gap-3 border-b border-ink-100 bg-ink-50/40 px-4 py-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-brand-600">
              Creator Services
            </span>
            <span className="rounded-full border border-ink-200 bg-white px-1.5 py-[1px] text-[9px] font-semibold uppercase tracking-wide text-ink-500">
              Demo
            </span>
          </div>
          <p className="mt-1 text-sm leading-snug text-ink-700">{service.creator.intro}</p>
        </div>
      </header>

      {/* Service title + description + hero image */}
      <div className="flex gap-3 px-4 pt-4 pb-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={service.product.images[0]}
          alt=""
          className="h-16 w-16 flex-none rounded-lg border border-ink-100 object-cover sm:h-20 sm:w-20"
        />
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-ink-900 sm:text-lg">
            {service.product.name}
          </h3>
          <p className="mt-1 text-xs leading-snug text-ink-600 sm:text-sm">
            {service.product.description}
          </p>
          <div className="mt-1 text-xs font-semibold text-brand-600">{fromPrice}</div>
        </div>
      </div>

      {/* Package picker — three cards, click to select */}
      <div className="px-4 pb-4">
        <div className="mb-2 text-[10px] font-bold uppercase tracking-[0.14em] text-ink-500">
          Choose a package
        </div>
        <div
          role="radiogroup"
          aria-label="Available packages"
          className="grid gap-2 sm:grid-cols-3"
        >
          {service.packages.map((pkg) => (
            <PackageCard
              key={pkg.id}
              pkg={pkg}
              selected={pkg.id === selectedPkgId}
              onSelect={() => setSelectedPkgId(pkg.id)}
            />
          ))}
        </div>

        {/* Selected package detail panel */}
        <SelectedPackageDetail pkg={selectedPkg} />

        {/* Hire CTA */}
        <button
          type="button"
          onClick={handleHire}
          disabled={submitting}
          data-testid="hire-creator"
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-brand-500 px-4 py-3 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] transition hover:bg-brand-600 disabled:opacity-60"
        >
          <span>Hire {service.creator.displayName.split(' ')[0]}</span>
          <span aria-hidden className="text-base leading-none">→</span>
        </button>
        <p className="mt-2 text-center text-[11px] text-ink-400">
          Opens NEX Chat with {service.creator.displayName.split(' ')[0]} and your
          selected package — <strong>{selectedPkg.label}</strong>, {formatDemoPrice(selectedPkg.priceMinor, 'GBP')}.
          Agreement happens directly in chat; NEX does not collect payment for Creator Hire.
        </p>
      </div>
    </section>
  );
}

// ─── Internals ──────────────────────────────────────────────────────────

function PackageCard({
  pkg,
  selected,
  onSelect,
}: {
  pkg: DemoServicePackage;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      data-testid={`package-${pkg.value ?? pkg.id}`}
      className={[
        'relative flex min-h-[112px] flex-col items-start rounded-xl border p-3 text-left transition',
        selected
          ? 'border-brand-500 bg-brand-500/5 ring-2 ring-brand-500/20'
          : 'border-ink-100 bg-white hover:border-ink-200 hover:bg-ink-50/50',
      ].join(' ')}
    >
      {selected && (
        <span className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full bg-brand-500 text-[10px] font-bold text-white">
          ✓
        </span>
      )}
      <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
        {pkg.label}
      </div>
      <div className="mt-1 text-base font-semibold leading-none text-ink-900">
        {formatDemoPrice(pkg.priceMinor, 'GBP')}
      </div>
      <div className="mt-1 text-[11px] leading-snug text-ink-600">{pkg.description}</div>
      <div className="mt-auto pt-2 text-[10px] font-medium text-ink-500">
        {pkg.turnaround}
      </div>
    </button>
  );
}

function SelectedPackageDetail({ pkg }: { pkg: DemoServicePackage }) {
  return (
    <div
      className="mt-3 rounded-xl border border-ink-100 bg-ink-50/40 p-3"
      data-testid="selected-package-detail"
    >
      <div className="flex items-baseline justify-between gap-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider text-ink-500">
            Included in {pkg.label}
          </div>
          <div className="mt-0.5 text-sm font-semibold text-ink-900">
            {formatDemoPrice(pkg.priceMinor, 'GBP')} · {pkg.turnaround}
          </div>
        </div>
      </div>
      <ul className="mt-2 space-y-1 text-xs text-ink-700">
        {pkg.includes.map((item, i) => (
          <li key={i} className="flex gap-2">
            <span aria-hidden className="mt-[3px] block h-1 w-1 flex-none rounded-full bg-brand-500" />
            <span className="leading-snug">{item}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
