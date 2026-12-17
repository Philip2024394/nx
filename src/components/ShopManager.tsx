'use client';
import { useMemo, useState, useTransition } from 'react';
import type { Product } from '@/lib/types';

export default function ShopManager({ initialProducts, allowance }: { initialProducts: Product[]; allowance: number }) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [price, setPrice] = useState('');
  const [currency, setCurrency] = useState<'GBP' | 'USD' | 'IDR' | 'EUR'>('GBP');
  const [published, setPublished] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [upgrade, setUpgrade] = useState<null | { message: string }>(null);
  const [isPending, startTransition] = useTransition();

  const publishedCount = useMemo(() => products.filter((p) => p.published).length, [products]);
  const atLimit = publishedCount >= allowance;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null); setUpgrade(null);
    const priceMinor = Math.round(parseFloat(price || '0') * 100);
    startTransition(async () => {
      const r = await fetch('/api/products', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ name, description: desc, priceMinor, currency, published }),
      });
      if (r.status === 402) {
        const d = await r.json() as { upgrade?: { message?: string } };
        setUpgrade({ message: d.upgrade?.message ?? 'Upgrade required to publish more products.' });
        return;
      }
      if (!r.ok) {
        const d = await r.json().catch(() => ({})) as { error?: string };
        setError(d.error ?? 'failed');
        return;
      }
      const d = await r.json() as { product: Product };
      setProducts((prev) => [d.product, ...prev]);
      setName(''); setDesc(''); setPrice(''); setOpen(false);
    });
  }

  return (
    <div className="mt-2">
      <div className="text-xs text-ink-400">Published {publishedCount} of {allowance}</div>

      <div className="mt-2 grid grid-cols-2 gap-3">
        {products.map((p) => (
          <div key={p.id} className="rounded-xl border border-ink-100 p-2">
            <div className="aspect-square bg-ink-50 rounded-md grid place-items-center text-xs text-ink-300">no image</div>
            <div className="mt-1 text-sm font-medium line-clamp-1">{p.name}</div>
            <div className="text-xs text-ink-400">£{(p.priceMinor/100).toFixed(2)} · {p.published ? 'published' : 'draft'}</div>
          </div>
        ))}
      </div>

      {!open && (
        <button onClick={() => setOpen(true)} className="mt-3 w-full rounded-xl border border-dashed border-ink-200 py-3 text-sm text-ink-400 hover:bg-ink-50">
          + New product
        </button>
      )}

      {open && (
        <form onSubmit={submit} className="mt-3 flex flex-col gap-2 rounded-xl border border-ink-100 p-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" required className="input" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Description" rows={2} className="input" />
          <div className="flex gap-2">
            <input value={price} onChange={(e) => setPrice(e.target.value)} placeholder="Price" required type="number" step="0.01" min="0" className="input flex-1" />
            <select value={currency} onChange={(e) => setCurrency(e.target.value as 'GBP' | 'USD' | 'IDR' | 'EUR')} className="input">
              <option value="GBP">GBP</option><option value="USD">USD</option><option value="IDR">IDR</option><option value="EUR">EUR</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm text-ink-700">
            <input type="checkbox" checked={published} onChange={(e) => setPublished(e.target.checked)} />
            Publish
            {atLimit && published && <span className="text-off text-xs">Free shops include 5 published products</span>}
          </label>
          {upgrade && (
            <div className="rounded-lg bg-warn/10 border border-warn/30 p-2 text-sm">
              <div className="font-semibold text-ink-900">Upgrade required</div>
              <div className="text-xs text-ink-700 mt-1">{upgrade.message}</div>
              <a href="/plans" className="mt-2 inline-block text-brand-500 text-sm font-medium">See Shop Plan</a>
            </div>
          )}
          {error && <div className="text-sm text-off">Error: {error}</div>}
          <div className="flex gap-2">
            <button type="submit" disabled={isPending} className="rounded-md bg-brand-500 text-white px-3 py-1 text-sm">Save</button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-md border border-ink-200 px-3 py-1 text-sm">Cancel</button>
          </div>
          <style>{`.input{border:1px solid #C7CAD3;border-radius:.5rem;padding:.4rem .6rem;font-size:.9rem;outline:none;background:#fff}
          .input:focus{border-color:#4F46E5}`}</style>
        </form>
      )}
    </div>
  );
}
