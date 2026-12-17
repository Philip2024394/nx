'use client';
/**
 * ListingEditor — shared form used for both new and existing listings.
 *
 * Fields stay minimal: name, description, price + currency, up to 6
 * images. The image row uses the same client-side WebP resize pipeline
 * as avatars so the data goes straight into store.json without needing
 * a blob store.
 *
 * Drafts: unsaved edits are mirrored to localStorage under a key tied
 * to the product id (or 'new' for a brand new listing). Save or Publish
 * both clear the local draft. The real draft lifecycle on the server
 * is status='draft' — pressing "Save draft" saves to the server with
 * status='draft'; publishing moves it to status='published' and goes
 * through the 5-free cap.
 *
 * Live preview: the same ListingCard the public shop and workspace
 * render, driven by the current form state, so the seller sees exactly
 * what buyers will see.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import type { Currency, Product } from '@/lib/types';
import { prepareProductImage } from '@/lib/image-prep';
import ListingCard from './ListingCard';

interface Props {
  initial?: Product;
  allowance: number;
  publishedCount: number;
}

const MAX_IMAGES = 6;

export default function ListingEditor({ initial, allowance, publishedCount }: Props) {
  const router = useRouter();
  const draftKey = `nex:listing-draft:${initial?.id ?? 'new'}`;

  const [name, setName] = useState(initial?.name ?? '');
  const [description, setDescription] = useState(initial?.description ?? '');
  const [priceText, setPriceText] = useState(initial ? (initial.priceMinor / 100).toFixed(2) : '');
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? 'GBP');
  const [images, setImages] = useState<string[]>(initial?.images ?? []);
  const [busy, setBusy] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const hydrated = useRef(false);

  const currentStatus: 'draft' | 'published' | 'paused' =
    initial?.status ?? (initial?.published ? 'published' : 'draft');

  // On mount, pull any local draft that hasn't been flushed to the server.
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const d = JSON.parse(raw) as Partial<{
          name: string; description: string; priceText: string; currency: Currency; images: string[];
        }>;
        if (d.name !== undefined) setName(d.name);
        if (d.description !== undefined) setDescription(d.description);
        if (d.priceText !== undefined) setPriceText(d.priceText);
        if (d.currency !== undefined) setCurrency(d.currency);
        if (d.images !== undefined) setImages(d.images);
      }
    } catch { /* local-storage disabled → OK, just skip */ }
    hydrated.current = true;
  }, [draftKey]);

  // Debounced autosave to localStorage on any change.
  useEffect(() => {
    if (!hydrated.current) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(draftKey, JSON.stringify({ name, description, priceText, currency, images }));
      } catch { /* quota or disabled; ignore */ }
    }, 400);
    return () => clearTimeout(t);
  }, [draftKey, name, description, priceText, currency, images]);

  const priceMinor = useMemo(() => {
    const n = parseFloat(priceText || '0');
    if (!Number.isFinite(n) || n < 0) return 0;
    return Math.round(n * 100);
  }, [priceText]);

  const previewProduct: Product = useMemo(() => ({
    id: initial?.id ?? 'preview',
    shopUserId: initial?.shopUserId ?? '',
    name,
    description,
    priceMinor,
    currency,
    images,
    published: currentStatus === 'published',
    status: currentStatus,
    createdAt: initial?.createdAt ?? new Date().toISOString(),
    updatedAt: initial?.updatedAt ?? new Date().toISOString(),
  }), [initial, name, description, priceMinor, currency, images, currentStatus]);

  async function onImageChange(files: FileList | null) {
    if (!files || files.length === 0) return;
    setError(null);
    setImgBusy(true);
    try {
      const prepared: string[] = [];
      for (const f of Array.from(files)) {
        if (images.length + prepared.length >= MAX_IMAGES) break;
        const r = await prepareProductImage(f);
        prepared.push(r.dataUrl);
      }
      setImages((prev) => [...prev, ...prepared].slice(0, MAX_IMAGES));
    } catch {
      setError('Could not prepare one of the images. Try a different file.');
    } finally {
      setImgBusy(false);
    }
  }

  function removeImage(idx: number) {
    setImages((prev) => prev.filter((_, i) => i !== idx));
  }

  async function save(nextStatus: 'draft' | 'published') {
    if (!name.trim()) { setError('Give your listing a name before saving.'); return; }
    if (priceMinor === 0) { setError('Add a price (can be updated later).'); return; }
    setBusy(true);
    setError(null);
    setNotice(null);

    const body = {
      name: name.trim(),
      description: description.trim(),
      priceMinor,
      currency,
      images,
      status: nextStatus,
    };

    const url = initial ? `/api/products/${initial.id}` : '/api/products';
    const method = initial ? 'PATCH' : 'POST';

    const r = await fetch(url, {
      method,
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify(body),
    });

    if (r.status === 402) {
      setBusy(false);
      setError('Your free shop includes 5 published products. Save as draft, or see Shop Plan.');
      return;
    }
    if (!r.ok) {
      setBusy(false);
      const d = await r.json().catch(() => ({})) as { error?: string };
      setError(d.error ?? 'Could not save');
      return;
    }

    try { localStorage.removeItem(draftKey); } catch { /* noop */ }
    setBusy(false);
    setNotice(nextStatus === 'published' ? 'Listing published.' : 'Draft saved.');
    // Hop back to the workspace so the seller sees the new row in context.
    router.push('/me/shop');
    router.refresh();
  }

  const canPublishMore = publishedCount < allowance || currentStatus === 'published';

  return (
    <div className="flex flex-col gap-5">
      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">Name</label>
        <input
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          placeholder="What are you selling?"
          className="mt-1 w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
        />
      </section>

      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">Description</label>
        <textarea
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={4000}
          rows={4}
          placeholder="A short, honest description."
          className="mt-1 w-full rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500 resize-y"
        />
      </section>

      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">Price</label>
        <div className="mt-1 flex gap-2">
          <input
            type="number"
            min="0"
            step="0.01"
            value={priceText}
            onChange={(e) => setPriceText(e.target.value)}
            placeholder="0.00"
            className="flex-1 rounded-xl border border-ink-100 px-3 py-2 text-sm outline-none focus:border-brand-500"
          />
          <select
            value={currency}
            onChange={(e) => setCurrency(e.target.value as Currency)}
            className="rounded-xl border border-ink-100 px-3 py-2 text-sm bg-white"
          >
            <option value="GBP">GBP</option>
            <option value="USD">USD</option>
            <option value="EUR">EUR</option>
            <option value="IDR">IDR</option>
          </select>
        </div>
      </section>

      <section>
        <div className="flex items-center justify-between">
          <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">
            Photos ({images.length}/{MAX_IMAGES})
          </label>
          <label className="text-xs font-semibold text-brand-500 cursor-pointer hover:text-brand-600">
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => onImageChange(e.target.files)}
              disabled={imgBusy || images.length >= MAX_IMAGES}
            />
            {imgBusy ? 'Processing…' : '+ Add photo'}
          </label>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {images.map((src, i) => (
            <div key={i} className="relative aspect-square rounded-lg overflow-hidden border border-ink-100">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                aria-label="Remove photo"
                onClick={() => removeImage(i)}
                className="absolute top-1 right-1 w-6 h-6 rounded-full bg-white/95 border border-ink-100 shadow-sm text-ink-700 grid place-items-center text-xs"
              >
                ×
              </button>
              {i === 0 && (
                <span className="absolute bottom-1 left-1 text-[10px] font-semibold uppercase bg-white/95 border border-ink-100 rounded-full px-1.5 py-0.5 text-ink-700">
                  Main
                </span>
              )}
            </div>
          ))}
          {images.length === 0 && (
            <div className="col-span-3 aspect-[3/1] rounded-lg border border-dashed border-ink-200 grid place-items-center text-xs text-ink-400">
              At least one photo helps buyers.
            </div>
          )}
        </div>
      </section>

      <section>
        <label className="block text-xs font-semibold uppercase tracking-wide text-ink-400">Preview</label>
        <div className="mt-1 max-w-[180px]">
          <ListingCard product={previewProduct} />
        </div>
      </section>

      {error && (
        <div className="rounded-lg bg-warn/10 border border-warn/30 px-3 py-2 text-xs text-ink-700">{error}</div>
      )}
      {notice && (
        <div className="rounded-lg bg-ok/10 border border-ok/30 px-3 py-2 text-xs text-ink-700">{notice}</div>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => save('draft')}
          className="flex-1 rounded-xl border border-ink-200 py-2.5 text-sm font-semibold text-ink-700 hover:bg-ink-50 disabled:opacity-60"
        >
          Save draft
        </button>
        <button
          type="button"
          disabled={busy || !canPublishMore}
          onClick={() => save('published')}
          className="flex-1 rounded-xl bg-brand-500 text-white py-2.5 text-sm font-semibold hover:bg-brand-600 disabled:opacity-60 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
        >
          {currentStatus === 'published' ? 'Save' : 'Publish'}
        </button>
      </div>
      {!canPublishMore && (
        <p className="text-[11px] text-ink-400 text-center -mt-2">
          You&apos;ve filled your 5 free published slots. Save as draft or see Shop Plan.
        </p>
      )}
    </div>
  );
}
