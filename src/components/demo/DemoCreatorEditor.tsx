'use client';

/**
 * DemoCreatorEditor — demonstrates how a creator creates a service using
 * the existing product editor visual language, with the Creator Service
 * mode toggled on and the three-package variant panel exposed.
 *
 * Reuses:
 *   - The same `Product` + `ProductVariant` shapes (`@/lib/types`)
 *   - The same visual tokens as `src/components/ListingEditor.tsx`
 *     (ink-100 borders, brand-500 accents, same field styling)
 *
 * Demo-only behaviour:
 *   - Pre-populated with a realistic example service.
 *   - "Publish" routes to `/demo/creator-services` (it does not touch
 *     the real product API).
 */
import { useState } from 'react';
import { useRouter } from 'next/navigation';

type Kind = 'good' | 'creator_service';

interface DemoPackageDraft {
  label: string;
  description: string;
  priceGBP: string; // human-entered pounds e.g. "95.00"
  turnaround: string;
}

const INITIAL_PACKAGES: DemoPackageDraft[] = [
  {
    label: 'Starter Reel',
    description: 'Up to 60 seconds. One round of revisions.',
    priceGBP: '95.00',
    turnaround: '3 business days',
  },
  {
    label: 'Signature Reel',
    description: 'Up to 3 minutes with light motion graphics.',
    priceGBP: '195.00',
    turnaround: '5 business days',
  },
  {
    label: 'Premium Story',
    description: 'Up to 5 minutes, documentary pacing, licensed track.',
    priceGBP: '395.00',
    turnaround: '10 business days',
  },
];

export function DemoCreatorEditor() {
  const router = useRouter();
  const [kind, setKind] = useState<Kind>('creator_service');
  const [title, setTitle] = useState('Short-form video editing');
  const [description, setDescription] = useState(
    'Send me your raw workshop footage and I will deliver a finished vertical reel ready for Live, Instagram or TikTok. Colour-corrected, captioned, music-licensed.',
  );
  const [image, setImage] = useState<string>('/landing-shop/jean-patches.webp');
  const [packages, setPackages] = useState<DemoPackageDraft[]>(INITIAL_PACKAGES);
  const [notice, setNotice] = useState<string | null>(null);

  function updatePackage(idx: number, patch: Partial<DemoPackageDraft>) {
    setPackages((prev) =>
      prev.map((p, i) => (i === idx ? { ...p, ...patch } : p)),
    );
  }

  function handlePublish() {
    if (kind !== 'creator_service') {
      setNotice('Switch to Creator Service mode to publish as a service.');
      return;
    }
    if (!title.trim()) {
      setNotice('Give your service a title before publishing.');
      return;
    }
    if (packages.every((p) => !p.priceGBP.trim())) {
      setNotice('Enter a price for at least one package.');
      return;
    }
    setNotice('Published (demo) — redirecting to Creator Feed.');
    setTimeout(() => router.push('/demo/creator-services'), 400);
  }

  return (
    <div className="flex flex-col gap-5">
      {/* Kind toggle — Good vs Creator Service */}
      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
          Listing type
        </label>
        <div className="mt-1 grid grid-cols-2 gap-2" role="radiogroup" aria-label="Listing type">
          <button
            type="button"
            role="radio"
            aria-checked={kind === 'good'}
            onClick={() => setKind('good')}
            className={[
              'rounded-xl border px-3 py-3 text-left transition',
              kind === 'good'
                ? 'border-brand-500 bg-brand-500/5 ring-2 ring-brand-500/20'
                : 'border-ink-100 bg-white hover:border-ink-200',
            ].join(' ')}
          >
            <div className="text-sm font-semibold text-ink-900">Good</div>
            <div className="text-[11px] text-ink-500">A physical item or digital product</div>
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={kind === 'creator_service'}
            onClick={() => setKind('creator_service')}
            data-testid="kind-service"
            className={[
              'rounded-xl border px-3 py-3 text-left transition',
              kind === 'creator_service'
                ? 'border-brand-500 bg-brand-500/5 ring-2 ring-brand-500/20'
                : 'border-ink-100 bg-white hover:border-ink-200',
            ].join(' ')}
          >
            <div className="text-sm font-semibold text-ink-900">Creator Service</div>
            <div className="text-[11px] text-ink-500">A service you deliver to a customer</div>
          </button>
        </div>
      </section>

      {/* Title */}
      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
          {kind === 'creator_service' ? 'Service title' : 'Name'}
        </label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={200}
          placeholder={
            kind === 'creator_service'
              ? 'E.g. Short-form video editing'
              : 'What are you selling?'
          }
          className="mt-1 w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
      </section>

      {/* Description */}
      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
          Description
        </label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={4000}
          rows={4}
          className="mt-1 w-full resize-y rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
      </section>

      {/* Image */}
      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
          Service image
        </label>
        <div className="mt-1 flex items-start gap-3">
          <div className="h-24 w-24 overflow-hidden rounded-xl border border-ink-100">
            {image ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={image} alt="" className="h-full w-full object-cover" />
            ) : (
              <div className="grid h-full place-items-center text-[11px] text-ink-400">
                No image
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1 text-xs text-ink-600">
            <p>
              Use a thumbnail that represents the service (e.g. a sample of your
              work). In the live editor this uses the same WebP resize pipeline
              as goods.
            </p>
            <div className="mt-2 flex flex-wrap gap-1">
              {['/landing-shop/jean-patches.webp', '/landing-shop/gap-trainers.webp', '/nex-wallpaper.webp'].map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setImage(src)}
                  className={[
                    'h-10 w-10 overflow-hidden rounded-md border',
                    image === src ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-ink-100',
                  ].join(' ')}
                  aria-label="Select image"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Packages — only shown in Creator Service mode */}
      {kind === 'creator_service' ? (
        <section>
          <div className="flex items-center justify-between">
            <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
              Packages ({packages.length} of 3)
            </label>
          </div>
          <div className="mt-2 space-y-3">
            {packages.map((pkg, i) => (
              <div
                key={i}
                className="rounded-xl border border-ink-100 bg-ink-50/30 p-3"
                data-testid={`pkg-draft-${i}`}
              >
                <div className="flex items-center gap-2">
                  <span className="rounded-full bg-brand-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-brand-600">
                    Package {i + 1}
                  </span>
                </div>
                <div className="mt-2 grid gap-2 sm:grid-cols-[2fr,1fr,1fr]">
                  <input
                    value={pkg.label}
                    onChange={(e) => updatePackage(i, { label: e.target.value })}
                    placeholder="Package name"
                    className="rounded-lg border border-ink-100 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                    aria-label={`Package ${i + 1} name`}
                  />
                  <div className="flex items-center gap-1 rounded-lg border border-ink-100 bg-white px-2 py-2 text-sm">
                    <span className="text-xs text-ink-500">GBP</span>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      value={pkg.priceGBP}
                      onChange={(e) => updatePackage(i, { priceGBP: e.target.value })}
                      placeholder="0.00"
                      className="w-full bg-transparent text-right outline-none"
                      aria-label={`Package ${i + 1} price`}
                    />
                  </div>
                  <input
                    value={pkg.turnaround}
                    onChange={(e) => updatePackage(i, { turnaround: e.target.value })}
                    placeholder="Turnaround"
                    className="rounded-lg border border-ink-100 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                    aria-label={`Package ${i + 1} turnaround`}
                  />
                </div>
                <textarea
                  value={pkg.description}
                  onChange={(e) => updatePackage(i, { description: e.target.value })}
                  rows={2}
                  placeholder="What's included…"
                  className="mt-2 w-full resize-none rounded-lg border border-ink-100 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                  aria-label={`Package ${i + 1} description`}
                />
              </div>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-ink-400">
            Packages map to <code>ProductVariant</code> rows. The{' '}
            <code>description</code> and <code>turnaround</code> columns were
            added for services in migration 0014.
          </p>
        </section>
      ) : (
        <section>
          <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
            Price
          </label>
          <div className="mt-1 flex gap-2">
            <input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              className="flex-1 rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
            />
            <select className="rounded-xl border border-ink-100 bg-white px-3 py-2 text-sm">
              <option>GBP</option>
              <option>USD</option>
              <option>EUR</option>
            </select>
          </div>
          <p className="mt-2 text-[11px] text-ink-400">
            Goods mode is shown here for completeness. Switch back to{' '}
            <strong>Creator Service</strong> to configure packages.
          </p>
        </section>
      )}

      {notice && (
        <div className="rounded-lg border border-brand-500/30 bg-brand-500/5 px-3 py-2 text-xs text-ink-700">
          {notice}
        </div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50"
        >
          Save draft
        </button>
        <button
          type="button"
          onClick={handlePublish}
          data-testid="publish-service"
          className="flex-1 rounded-xl bg-brand-500 py-2.5 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(255,114,0,0.35)] hover:bg-brand-600"
        >
          Publish
        </button>
      </div>
    </div>
  );
}
