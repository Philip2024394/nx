/**
 * Sample 2 — progressive-disclosure sales-modes editor.
 *
 * Owner-sealed 2027-01-01 (Master Commercial Discovery Build):
 *   "How would you like to sell this product?" — the seller enables the
 *   selling methods their business actually offers. Retail is on by
 *   default for backward compatibility; the other four modes are
 *   off-by-default and reveal a compact config panel when toggled on.
 *
 * Doctrine:
 *   • NEVER fabricates values. When a seller hasn't filled a field we
 *     keep it null so the discovery cards render "Price on request",
 *     "Contact for MOQ", etc.
 *   • Cross-mode guardrail delegated to {@link sanitiseCommercialModes}
 *     so this component only captures what the seller typed.
 *   • Lives on its own route so the sealed 3-step ProductForm doctrine
 *     (one phone screen per step) is preserved.
 */
'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  DEFAULT_COMMERCIAL_MODES,
  defaultDropshipConfig,
  defaultPrivateLabelConfig,
  defaultResellerConfig,
  defaultWholesaleConfig,
  sanitiseCommercialModes,
  type CommercialModes,
  type DropshipConfig,
  type PrivateLabelConfig,
  type ResellerConfig,
  type WholesaleConfig,
  type WholesaleTier,
} from '../commerce/commercial-modes';
import { Sample2BackgroundLayer } from './BackgroundLayer';
import { Sample2OwnerHeader } from './OwnerHeader';
import { Sample2Icon } from './Icons';
import {
  getSample2OwnerProduct,
  saveSample2OwnerProduct,
} from './productStorage';
import type { Sample2ProductInput } from './productStorage';

export function Sample2SalesModesForm({ slug }: { slug: string }) {
  const router = useRouter();
  const [hydrated, setHydrated] = useState(false);
  const [notFound, setNotFound] = useState(false);
  const [productName, setProductName] = useState('');
  const [baseInput, setBaseInput] = useState<Sample2ProductInput | null>(null);
  const [modes, setModes] = useState<CommercialModes>(DEFAULT_COMMERCIAL_MODES);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => {
    const stored = getSample2OwnerProduct(slug);
    if (!stored) {
      setNotFound(true);
      setHydrated(true);
      return;
    }
    setProductName(stored.name);
    setBaseInput({
      slug: stored.slug,
      name: stored.name,
      tagline: stored.tagline,
      priceMinor: stored.priceMinor,
      category: stored.category,
      department: stored.department ?? '',
      categoryId: stored.categoryId ?? '',
      features: stored.features,
      description: stored.description,
      stock: stored.stock,
      commercialModes: stored.commercialModes,
    });
    setModes(
      stored.commercialModes
        ? sanitiseCommercialModes(stored.commercialModes)
        : DEFAULT_COMMERCIAL_MODES,
    );
    setHydrated(true);
  }, [slug]);

  const canSave = useMemo(
    () => hydrated && !notFound && baseInput !== null,
    [hydrated, notFound, baseInput],
  );

  function toggleWholesale(on: boolean) {
    setModes((m) => ({
      ...m,
      wholesale: on
        ? { ...(m.wholesale ?? defaultWholesaleConfig()), enabled: true }
        : m.wholesale
          ? { ...m.wholesale, enabled: false }
          : undefined,
    }));
  }
  function toggleDropship(on: boolean) {
    setModes((m) => ({
      ...m,
      dropship: on
        ? { ...(m.dropship ?? defaultDropshipConfig()), enabled: true }
        : m.dropship
          ? { ...m.dropship, enabled: false }
          : undefined,
    }));
  }
  function toggleReseller(on: boolean) {
    setModes((m) => ({
      ...m,
      reseller: on
        ? { ...(m.reseller ?? defaultResellerConfig()), enabled: true }
        : m.reseller
          ? { ...m.reseller, enabled: false }
          : undefined,
    }));
  }
  function togglePrivateLabel(on: boolean) {
    setModes((m) => ({
      ...m,
      privateLabel: on
        ? {
            ...(m.privateLabel ?? defaultPrivateLabelConfig()),
            enabled: true,
          }
        : m.privateLabel
          ? { ...m.privateLabel, enabled: false }
          : undefined,
    }));
  }

  function patchWholesale(patch: Partial<WholesaleConfig>) {
    setModes((m) => ({
      ...m,
      wholesale: {
        ...(m.wholesale ?? defaultWholesaleConfig()),
        ...patch,
      },
    }));
  }
  function patchDropship(patch: Partial<DropshipConfig>) {
    setModes((m) => ({
      ...m,
      dropship: {
        ...(m.dropship ?? defaultDropshipConfig()),
        ...patch,
      },
    }));
  }
  function patchReseller(patch: Partial<ResellerConfig>) {
    setModes((m) => ({
      ...m,
      reseller: {
        ...(m.reseller ?? defaultResellerConfig()),
        ...patch,
      },
    }));
  }
  function patchPrivateLabel(patch: Partial<PrivateLabelConfig>) {
    setModes((m) => ({
      ...m,
      privateLabel: {
        ...(m.privateLabel ?? defaultPrivateLabelConfig()),
        ...patch,
      },
    }));
  }

  function handleSave() {
    if (!canSave || !baseInput) return;
    setSaveState('saving');
    try {
      saveSample2OwnerProduct(
        { ...baseInput, commercialModes: modes },
        { originalSlug: slug },
      );
      setSaveState('saved');
      router.push('/link-page/sample-2/owner/products');
    } catch {
      setSaveState('error');
    }
  }

  return (
    <Sample2BackgroundLayer scrim="strong">
      <div className="relative mx-auto flex min-h-screen max-w-sm flex-col gap-3 px-5 pb-5 pt-5">
        <Sample2OwnerHeader
          eyebrow="Owner demo"
          title="Sales modes"
          backHref="/link-page/sample-2/owner/products"
        />

        {!hydrated ? (
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/60 ring-1 ring-inset ring-white/10">
            Loading…
          </div>
        ) : notFound ? (
          <div className="rounded-2xl bg-black/55 p-5 text-center text-[12px] text-white/70 ring-1 ring-inset ring-white/10">
            That product no longer exists.
            <div className="mt-3">
              <Link
                href="/link-page/sample-2/owner/products"
                prefetch={false}
                className="inline-flex items-center gap-1 rounded-full bg-black/55 px-3 py-1.5 text-[11px] font-semibold text-white ring-1 ring-inset ring-orange-300/40"
              >
                Back to products
              </Link>
            </div>
          </div>
        ) : (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              handleSave();
            }}
          >
            <section className="rounded-2xl bg-black/55 p-3 ring-1 ring-inset ring-white/10">
              <p className="text-[11px] leading-snug text-white/65">
                <span className="font-semibold text-orange-200">
                  How would you like to sell {productName || 'this product'}?
                </span>{' '}
                Pick every way that honestly applies. NEX will only show
                your product in destinations you actually support.
              </p>
            </section>

            <Toggle
              title="Retail"
              subtitle="Sell to individual customers at the retail price."
              checked={modes.retail.enabled}
              onChange={(on) =>
                setModes((m) => ({ ...m, retail: { enabled: on } }))
              }
            />

            <Toggle
              title="Wholesale / bulk"
              subtitle="Sell in bulk to retailers, trade buyers, commercial buyers."
              checked={!!modes.wholesale?.enabled}
              onChange={toggleWholesale}
            >
              {modes.wholesale?.enabled && (
                <WholesalePanel
                  cfg={modes.wholesale}
                  patch={patchWholesale}
                />
              )}
            </Toggle>

            <Toggle
              title="Dropshipping"
              subtitle="We dispatch directly to your reseller's customer."
              checked={!!modes.dropship?.enabled}
              onChange={toggleDropship}
            >
              {modes.dropship?.enabled && (
                <DropshipPanel
                  cfg={modes.dropship}
                  patch={patchDropship}
                />
              )}
            </Toggle>

            <Toggle
              title="Reseller / distributor"
              subtitle="Accept resellers or distributors on agreed terms."
              checked={!!modes.reseller?.enabled}
              onChange={toggleReseller}
            >
              {modes.reseller?.enabled && (
                <ResellerPanel
                  cfg={modes.reseller}
                  patch={patchReseller}
                />
              )}
            </Toggle>

            <Toggle
              title="Private label / custom branding"
              subtitle="Manufacture this for another brand's packaging."
              checked={!!modes.privateLabel?.enabled}
              onChange={togglePrivateLabel}
            >
              {modes.privateLabel?.enabled && (
                <PrivateLabelPanel
                  cfg={modes.privateLabel}
                  patch={patchPrivateLabel}
                />
              )}
            </Toggle>

            {saveState === 'error' && (
              <div className="rounded-xl bg-rose-500/15 px-3 py-2 text-[11px] font-semibold text-rose-200 ring-1 ring-inset ring-rose-400/40">
                Could not save sales modes. Try again.
              </div>
            )}

            <button
              type="submit"
              disabled={saveState === 'saving' || !canSave}
              className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-2 text-[12px] font-semibold text-white shadow-[0_8px_22px_rgba(255,120,30,0.45)] ring-1 ring-inset ring-orange-300/40 disabled:opacity-60"
              style={{
                backgroundImage:
                  'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
              }}
            >
              {saveState === 'saving' ? 'Saving…' : 'Save sales modes'}
              <span className="h-3.5 w-3.5">
                <Sample2Icon k="check" />
              </span>
            </button>

            <Link
              href={`/link-page/sample-2/owner/products/${slug}/edit`}
              prefetch={false}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/55 px-4 py-1.5 text-[11px] font-semibold text-white/85 ring-1 ring-inset ring-white/15 hover:bg-black/75 hover:text-white"
            >
              Back to product details
            </Link>
          </form>
        )}
      </div>
    </Sample2BackgroundLayer>
  );
}

/* ─── Toggle shell ─────────────────────────────────────────────── */

function Toggle({
  title,
  subtitle,
  checked,
  onChange,
  children,
}: {
  title: string;
  subtitle: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <section
      className={
        'rounded-2xl p-3 ring-1 ring-inset ' +
        (checked
          ? 'bg-orange-500/10 ring-orange-300/40'
          : 'bg-black/55 ring-white/10')
      }
    >
      <label className="flex items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 accent-orange-500"
        />
        <div className="min-w-0 flex-1">
          <div className="text-[12.5px] font-semibold text-white">
            {title}
          </div>
          <div className="mt-0.5 text-[10.5px] leading-snug text-white/60">
            {subtitle}
          </div>
        </div>
      </label>
      {children && <div className="mt-3 space-y-2">{children}</div>}
    </section>
  );
}

/* ─── Wholesale panel ──────────────────────────────────────────── */

function WholesalePanel({
  cfg,
  patch,
}: {
  cfg: WholesaleConfig;
  patch: (p: Partial<WholesaleConfig>) => void;
}) {
  const firstTier: WholesaleTier | null = cfg.tiers[0] ?? null;

  function setTier1(next: Partial<WholesaleTier>) {
    const base: WholesaleTier = firstTier ?? {
      minQty: cfg.moq ?? 1,
      maxQty: null,
      unitPriceMinor: 0,
    };
    const merged: WholesaleTier = { ...base, ...next };
    // Drop invalid tier quietly — sanitiser will strip on save.
    patch({ tiers: merged.unitPriceMinor > 0 ? [merged] : [] });
  }

  return (
    <div className="space-y-2">
      <NumberField
        label="MOQ (minimum order qty)"
        value={cfg.moq}
        setValue={(v) => patch({ moq: v })}
        placeholder="e.g. 12"
      />
      <MoneyField
        label="Tier 1 unit price"
        value={firstTier?.unitPriceMinor ?? null}
        setValue={(v) =>
          setTier1({ unitPriceMinor: v ?? 0, minQty: cfg.moq ?? 1 })
        }
      />
      <TextField
        label="Pack note"
        value={cfg.packNote ?? ''}
        setValue={(v) => patch({ packNote: v || null })}
        placeholder="Packs of 12 · Cartons of 144"
        max={60}
      />
      <TextField
        label="Lead time"
        value={cfg.leadTime ?? ''}
        setValue={(v) => patch({ leadTime: v || null })}
        placeholder="2–3 weeks"
        max={80}
      />
      <CheckboxField
        label="Accept RFQs / trade enquiries"
        checked={cfg.acceptsRfq}
        onChange={(v) => patch({ acceptsRfq: v })}
      />
    </div>
  );
}

/* ─── Dropship panel ───────────────────────────────────────────── */

function DropshipPanel({
  cfg,
  patch,
}: {
  cfg: DropshipConfig;
  patch: (p: Partial<DropshipConfig>) => void;
}) {
  const destinationsText = cfg.destinations.join(', ');
  return (
    <div className="space-y-2">
      <CheckboxField
        label="We dispatch directly to end customer"
        checked={cfg.dispatchesDirect}
        onChange={(v) => patch({ dispatchesDirect: v })}
      />
      <TextField
        label="Destinations (ISO country codes)"
        value={destinationsText}
        setValue={(v) =>
          patch({
            destinations: v
              .split(/[,\s]+/)
              .map((s) => s.trim())
              .filter(Boolean),
          })
        }
        placeholder="GB, IE, FR, DE"
        max={200}
      />
      <TextField
        label="Dispatch time"
        value={cfg.dispatchTime ?? ''}
        setValue={(v) => patch({ dispatchTime: v || null })}
        placeholder="Next business day"
        max={80}
      />
      <MoneyField
        label="Reseller price (optional)"
        value={cfg.resellerPriceMinor}
        setValue={(v) => patch({ resellerPriceMinor: v })}
      />
      <CheckboxField
        label="Neutral / unbranded packaging available"
        checked={cfg.neutralPackaging}
        onChange={(v) => patch({ neutralPackaging: v })}
      />
      <CheckboxField
        label="Reseller may use our product imagery"
        checked={cfg.imageryLicensed}
        onChange={(v) => patch({ imageryLicensed: v })}
      />
    </div>
  );
}

/* ─── Reseller panel ───────────────────────────────────────────── */

function ResellerPanel({
  cfg,
  patch,
}: {
  cfg: ResellerConfig;
  patch: (p: Partial<ResellerConfig>) => void;
}) {
  return (
    <div className="space-y-2">
      <CheckboxField
        label="Accept resellers"
        checked={cfg.acceptsResellers}
        onChange={(v) => patch({ acceptsResellers: v })}
      />
      <CheckboxField
        label="Accept distributors"
        checked={cfg.acceptsDistributors}
        onChange={(v) => patch({ acceptsDistributors: v })}
      />
      <TextField
        label="Minimum annual purchase (optional)"
        value={cfg.minimumPurchase ?? ''}
        setValue={(v) => patch({ minimumPurchase: v || null })}
        placeholder="£10k / year"
        max={80}
      />
      <TextField
        label="Territory restriction (optional)"
        value={cfg.territory ?? ''}
        setValue={(v) => patch({ territory: v || null })}
        placeholder="UK and Ireland only"
        max={120}
      />
      <CheckboxField
        label="Application required"
        checked={cfg.applicationRequired}
        onChange={(v) => patch({ applicationRequired: v })}
      />
    </div>
  );
}

/* ─── Private label panel ──────────────────────────────────────── */

function PrivateLabelPanel({
  cfg,
  patch,
}: {
  cfg: PrivateLabelConfig;
  patch: (p: Partial<PrivateLabelConfig>) => void;
}) {
  return (
    <div className="space-y-2">
      <CheckboxField
        label="Custom branding available"
        checked={cfg.customBrandingAvailable}
        onChange={(v) => patch({ customBrandingAvailable: v })}
      />
      <NumberField
        label="Minimum run quantity"
        value={cfg.minRun}
        setValue={(v) => patch({ minRun: v })}
        placeholder="e.g. 500"
      />
      <TextField
        label="Production lead time"
        value={cfg.productionLead ?? ''}
        setValue={(v) => patch({ productionLead: v || null })}
        placeholder="4–6 weeks"
        max={80}
      />
      <CheckboxField
        label="Quotation required per order"
        checked={cfg.quotationRequired}
        onChange={(v) => patch({ quotationRequired: v })}
      />
    </div>
  );
}

/* ─── Shared fields ────────────────────────────────────────────── */

function TextField({
  label,
  value,
  setValue,
  placeholder,
  max,
}: {
  label: string;
  value: string;
  setValue: (v: string) => void;
  placeholder?: string;
  max: number;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
      <input
        type="text"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        placeholder={placeholder}
        maxLength={max}
        className="rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset ring-white/15 transition-shadow focus:outline-none focus:ring-orange-400/60"
      />
    </label>
  );
}

function NumberField({
  label,
  value,
  setValue,
  placeholder,
}: {
  label: string;
  value: number | null;
  setValue: (v: number | null) => void;
  placeholder?: string;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label}
      </span>
      <input
        type="number"
        min={1}
        step={1}
        value={value ?? ''}
        onChange={(e) => {
          const raw = e.target.value;
          if (!raw) {
            setValue(null);
            return;
          }
          const n = Number(raw);
          if (Number.isFinite(n) && n > 0) setValue(Math.floor(n));
        }}
        placeholder={placeholder}
        className="rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset ring-white/15 transition-shadow focus:outline-none focus:ring-orange-400/60"
      />
    </label>
  );
}

function MoneyField({
  label,
  value,
  setValue,
}: {
  label: string;
  value: number | null;
  setValue: (v: number | null) => void;
}) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-white/55">
        {label} (£)
      </span>
      <input
        type="number"
        min={0.01}
        step={0.01}
        value={value == null ? '' : (value / 100).toFixed(2)}
        onChange={(e) => {
          const raw = e.target.value;
          if (!raw) {
            setValue(null);
            return;
          }
          const n = Number(raw);
          if (Number.isFinite(n) && n > 0) setValue(Math.round(n * 100));
        }}
        placeholder="0.00"
        className="rounded-xl bg-black/50 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset ring-white/15 transition-shadow focus:outline-none focus:ring-orange-400/60"
      />
    </label>
  );
}

function CheckboxField({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="h-4 w-4 shrink-0 accent-orange-500"
      />
      <span className="text-[12px] text-white/85">{label}</span>
    </label>
  );
}
