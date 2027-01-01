/**
 * NEX Find It — product request form.
 *
 * Sealed 2027-01-01. Submits a FindItRequestInput with kind='product'
 * via the sealed store. Pre-flight validation mirrors the rules in
 * `store.validateRequestInput` (title/country/currency/item/quantity)
 * so customers see errors inline instead of only as a post-submit
 * SubmitProblem.
 *
 * Doctrine:
 *   • The customerRef is a browser-scoped opaque tag, created once in
 *     localStorage. Not a real identity — matches Sample 2 demo-layer
 *     doctrine until migration 0057 lands.
 *   • On 'invalid'/'throttled'/'duplicate' the store returns a
 *     SubmitProblem — we surface the message verbatim.
 *   • On success we navigate to the request detail page.
 */
'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  type FormEvent,
  useMemo,
  useState,
} from 'react';
import {
  submitFindItRequest,
  type SubmitProblem,
} from '@/lib/find-it/store';
import type {
  FindItProductDetail,
  FindItRequestInput,
} from '@/lib/find-it/types';
import { DEPARTMENTS } from '@/lib/products/catalogue/departments';

const CUSTOMER_REF_KEY = 'nex-find-it-customer-ref';

function readOrCreateCustomerRef(): string {
  if (typeof localStorage === 'undefined') return 'anon';
  const existing = localStorage.getItem(CUSTOMER_REF_KEY);
  if (existing) return existing;
  const fresh = `cust_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
  localStorage.setItem(CUSTOMER_REF_KEY, fresh);
  return fresh;
}

function preflightFields(
  values: {
    title: string;
    item: string;
    quantity: number;
    country: string;
    currency: string;
  },
): string[] {
  const fields: string[] = [];
  if (!values.title.trim()) fields.push('title');
  if (!values.country.trim()) fields.push('country');
  if (!values.currency.trim()) fields.push('currency');
  if (!values.item.trim()) fields.push('detail.item');
  if (!Number.isFinite(values.quantity) || values.quantity < 1) {
    fields.push('detail.quantity');
  }
  return fields;
}

export default function FindItNewProductPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [item, setItem] = useState('');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [colour, setColour] = useState('');
  const [model, setModel] = useState('');
  const [material, setMaterial] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [budget, setBudget] = useState('');
  const [deliveryLocation, setDeliveryLocation] = useState('');
  const [country, setCountry] = useState('GB');
  const [currency, setCurrency] = useState('GBP');
  const [acceptBroader, setAcceptBroader] = useState(true);
  const [sameCountryOnly, setSameCountryOnly] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<SubmitProblem | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Set<string>>(new Set());

  const categories = useMemo(() => {
    if (!departmentId) return [] as { id: string; label: string }[];
    const dept = DEPARTMENTS.find((d) => d.id === departmentId);
    return dept ? [...dept.categories] : [];
  }, [departmentId]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (submitting) return;
    setError(null);
    const pre = preflightFields({ title, item, quantity, country, currency });
    if (pre.length > 0) {
      setFieldErrors(new Set(pre));
      setError({ kind: 'invalid', message: 'Please fill the required fields.' });
      return;
    }
    setFieldErrors(new Set());
    const ref = readOrCreateCustomerRef();
    const detail: FindItProductDetail = {
      kind: 'product',
      item: item.trim(),
      ...(brand.trim() ? { brand: brand.trim() } : {}),
      ...(size.trim() ? { size: size.trim() } : {}),
      ...(colour.trim() ? { colour: colour.trim() } : {}),
      ...(model.trim() ? { model: model.trim() } : {}),
      ...(material.trim() ? { material: material.trim() } : {}),
      ...(departmentId ? { departmentId } : {}),
      ...(categoryId ? { categoryId } : {}),
      quantity,
      ...(budget.trim()
        ? { budgetMinor: Math.max(0, Math.round(Number(budget) * 100)) }
        : {}),
      ...(deliveryLocation.trim() ? { deliveryLocation: deliveryLocation.trim() } : {}),
    };
    const input: FindItRequestInput = {
      title: title.trim(),
      description: description.trim(),
      detail,
      attachments: [],
      currency,
      country,
      visibility: {
        acceptBroaderMatches: acceptBroader,
        sameCountryOnly,
      },
    };
    setSubmitting(true);
    const result = submitFindItRequest(input, ref);
    setSubmitting(false);
    if ('kind' in result) {
      setError(result);
      if (result.kind === 'invalid') {
        const maybeFields = (result as { fields?: unknown }).fields;
        if (Array.isArray(maybeFields)) {
          setFieldErrors(new Set(maybeFields.filter((f): f is string => typeof f === 'string')));
        }
      }
      return;
    }
    router.push(`/find-it/${result.request.id}`);
  }

  const invalid = (name: string) => fieldErrors.has(name);

  return (
    <div className="flex min-h-full w-full flex-col bg-neutral-950 text-white">
      <header className="px-5 pb-2 pt-[max(1rem,env(safe-area-inset-top))]">
        <Link
          href="/find-it/new"
          className="inline-flex items-center gap-1 text-[11px] text-white/60 hover:text-white"
        >
          <span aria-hidden="true">←</span> Categories
        </Link>
        <h1 className="mt-2 text-[20px] font-black leading-tight">
          Find a product
        </h1>
        <p className="mt-1 text-[11px] leading-snug text-white/65">
          Tell us what you&apos;re after. Required fields marked with *.
        </p>
      </header>

      <form onSubmit={handleSubmit} className="flex-1 space-y-4 px-4 pb-10">
        <Section title="What you want">
          <Field
            label="Headline *"
            hint="Short summary sellers see first."
            error={invalid('title')}
          >
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={100}
              className={inputClass(invalid('title'))}
              placeholder="e.g. Steel-toe walking boots, size UK 10"
            />
          </Field>
          <Field
            label="Product *"
            hint="Noun only — e.g. 'walking shoes', 'laptop stand'."
            error={invalid('detail.item')}
          >
            <input
              value={item}
              onChange={(e) => setItem(e.target.value)}
              maxLength={80}
              className={inputClass(invalid('detail.item'))}
              placeholder="walking boots"
            />
          </Field>
          <Field label="More detail" hint="Longer prose — optional.">
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={3}
              maxLength={800}
              className={inputClass(false)}
              placeholder="Anything specific about the use, brand preferences, deadlines…"
            />
          </Field>
        </Section>

        <Section title="Attributes (optional)">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Brand">
              <input value={brand} onChange={(e) => setBrand(e.target.value)} maxLength={60} className={inputClass(false)} />
            </Field>
            <Field label="Model">
              <input value={model} onChange={(e) => setModel(e.target.value)} maxLength={60} className={inputClass(false)} />
            </Field>
            <Field label="Size">
              <input value={size} onChange={(e) => setSize(e.target.value)} maxLength={40} className={inputClass(false)} />
            </Field>
            <Field label="Colour">
              <input value={colour} onChange={(e) => setColour(e.target.value)} maxLength={40} className={inputClass(false)} />
            </Field>
            <Field label="Material">
              <input value={material} onChange={(e) => setMaterial(e.target.value)} maxLength={60} className={inputClass(false)} />
            </Field>
            <Field label="Quantity *" error={invalid('detail.quantity')}>
              <input
                type="number"
                min={1}
                step={1}
                value={quantity}
                onChange={(e) => setQuantity(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className={inputClass(invalid('detail.quantity'))}
              />
            </Field>
          </div>
        </Section>

        <Section title="Where it fits (optional)">
          <Field
            label="Department"
            hint="Narrows which sellers see your request."
          >
            <select
              value={departmentId}
              onChange={(e) => {
                setDepartmentId(e.target.value);
                setCategoryId('');
              }}
              className={inputClass(false)}
            >
              <option value="">— any department —</option>
              {DEPARTMENTS.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label}
                </option>
              ))}
            </select>
          </Field>
          {categories.length > 0 && (
            <Field label="Sub-category">
              <select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
                className={inputClass(false)}
              >
                <option value="">— any —</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </Section>

        <Section title="Budget & delivery">
          <div className="grid grid-cols-2 gap-2">
            <Field label="Budget" hint="Major units (e.g. 49.99).">
              <input
                type="number"
                min={0}
                step="0.01"
                value={budget}
                onChange={(e) => setBudget(e.target.value)}
                className={inputClass(false)}
                placeholder="49.99"
              />
            </Field>
            <Field label="Currency *" error={invalid('currency')}>
              <input
                value={currency}
                onChange={(e) => setCurrency(e.target.value.toUpperCase().slice(0, 4))}
                maxLength={4}
                className={inputClass(invalid('currency'))}
              />
            </Field>
          </div>
          <Field label="Delivery location">
            <input
              value={deliveryLocation}
              onChange={(e) => setDeliveryLocation(e.target.value)}
              maxLength={120}
              className={inputClass(false)}
              placeholder="City or postcode (optional)"
            />
          </Field>
          <Field label="Country *" hint="ISO2. Drives eligibility filters." error={invalid('country')}>
            <input
              value={country}
              onChange={(e) => setCountry(e.target.value.toUpperCase().slice(0, 2))}
              maxLength={2}
              className={inputClass(invalid('country'))}
            />
          </Field>
        </Section>

        <Section title="Matching preferences">
          <label className="flex items-start gap-2 text-[12px] text-white/80">
            <input
              type="checkbox"
              checked={acceptBroader}
              onChange={(e) => setAcceptBroader(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-orange-500"
            />
            <span>
              Accept broader / alternative matches — sellers scored just
              below the exact threshold can still respond.
            </span>
          </label>
          <label className="mt-2 flex items-start gap-2 text-[12px] text-white/80">
            <input
              type="checkbox"
              checked={sameCountryOnly}
              onChange={(e) => setSameCountryOnly(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-orange-500"
            />
            <span>
              Same country only — drop sellers outside {country || '—'}.
            </span>
          </label>
        </Section>

        {error && (
          <div className="rounded-xl bg-rose-500/15 p-3 text-[12px] text-rose-200 ring-1 ring-inset ring-rose-400/40">
            {error.message}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400 px-5 py-3 text-[13px] font-semibold text-white shadow-lg ring-1 ring-orange-300/40 transition hover:brightness-110 disabled:opacity-60"
        >
          {submitting ? 'Submitting…' : 'Submit Find It request'}
        </button>
      </form>
    </div>
  );
}

function inputClass(invalid: boolean): string {
  return `w-full rounded-xl bg-neutral-900/80 px-3 py-2 text-[13px] text-white placeholder:text-white/30 ring-1 ring-inset focus:outline-none focus:ring-orange-400/60 ${
    invalid ? 'ring-rose-400/60' : 'ring-white/10'
  }`;
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-neutral-900/40 p-4 ring-1 ring-inset ring-white/5">
      <h2 className="mb-3 text-[11px] font-bold uppercase tracking-wider text-white/60">
        {title}
      </h2>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label className="block">
      <div className="mb-1 text-[11px] font-semibold text-white/80">{label}</div>
      {children}
      {hint && (
        <div className={`mt-1 text-[10px] ${error ? 'text-rose-300' : 'text-white/45'}`}>
          {hint}
        </div>
      )}
    </label>
  );
}
