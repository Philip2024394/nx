'use client';
/**
 * ShopWorkspace — the seller's listing list.
 *
 * Shows every listing (draft, published, paused) the caller owns in a
 * single scrollable grid, with filter chips to narrow by lifecycle and
 * a 3-dot menu per card for Edit / Duplicate / Pause (or Resume) /
 * Delete. Deletion is confirmed in a sheet that shows the actual image
 * and title (no numbered-card typing pattern) and then committed with a
 * short Undo window so an accidental tap can be rolled back.
 *
 * Rationale for delete UX: the brief explicitly rejected numbered
 * cards + typed confirmation. The owner's identity principles ("simple
 * everyday language", "clean, compact") push toward a two-step: a
 * visual confirm + a reversible toast — the same shape a sender sees
 * when deleting a chat in modern messaging apps.
 */
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import type { Product } from '@/lib/types';
import ListingCard from './ListingCard';
import DeleteListingModal from './DeleteListingModal';

type Filter = 'all' | 'published' | 'draft' | 'paused';

interface Props {
  initialProducts: Product[];
  allowance: number;
}

export default function ShopWorkspace({ initialProducts, allowance }: Props) {
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [filter, setFilter] = useState<Filter>('all');
  const [menuFor, setMenuFor] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [undoFor, setUndoFor] = useState<Product | null>(null);
  const [error, setError] = useState<string | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const publishedCount = products.filter((p) => effectiveStatus(p) === 'published').length;
  const atLimit = publishedCount >= allowance;

  // Close the kebab menu on any outside click.
  useEffect(() => {
    if (!menuFor) return;
    function onDoc() { setMenuFor(null); }
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [menuFor]);

  // Clear the undo window if the component unmounts.
  useEffect(() => () => {
    if (undoTimer.current) clearTimeout(undoTimer.current);
  }, []);

  const visible = products.filter((p) => filter === 'all' || effectiveStatus(p) === filter);

  async function doDuplicate(p: Product) {
    setError(null);
    setMenuFor(null);
    const r = await fetch(`/api/products/${p.id}/duplicate`, {
      method: 'POST',
      credentials: 'include',
    });
    if (!r.ok) {
      const d = await r.json().catch(() => ({})) as { error?: string };
      setError(d.error ?? 'Could not duplicate');
      return;
    }
    const d = await r.json() as { product: Product };
    setProducts((prev) => [d.product, ...prev]);
  }

  async function doTogglePause(p: Product) {
    setError(null);
    setMenuFor(null);
    const current = effectiveStatus(p);
    const nextStatus: 'published' | 'paused' = current === 'paused' ? 'published' : 'paused';
    const r = await fetch(`/api/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ status: nextStatus }),
    });
    if (r.status === 402) {
      setError('Your free shop includes 5 published products. Upgrade to resume this one.');
      return;
    }
    if (!r.ok) {
      const d = await r.json().catch(() => ({})) as { error?: string };
      setError(d.error ?? 'Could not update');
      return;
    }
    const d = await r.json() as { product: Product };
    setProducts((prev) => prev.map((x) => (x.id === p.id ? d.product : x)));
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    const r = await fetch(`/api/products/${deleteTarget.id}`, {
      method: 'DELETE',
      credentials: 'include',
    });
    setDeleting(false);
    if (!r.ok) {
      const d = await r.json().catch(() => ({})) as { error?: string };
      setError(d.error ?? 'Could not delete');
      setDeleteTarget(null);
      return;
    }
    // Hard delete committed. Offer Undo by POSTing the saved snapshot back.
    const removed = deleteTarget;
    setProducts((prev) => prev.filter((x) => x.id !== removed.id));
    setDeleteTarget(null);
    setUndoFor(removed);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    undoTimer.current = setTimeout(() => setUndoFor(null), 6000);
  }

  async function doUndo() {
    if (!undoFor) return;
    const snap = undoFor;
    setUndoFor(null);
    if (undoTimer.current) clearTimeout(undoTimer.current);
    const r = await fetch('/api/products', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        name: snap.name,
        description: snap.description,
        priceMinor: snap.priceMinor,
        currency: snap.currency,
        images: snap.images,
        status: snap.status ?? (snap.published ? 'published' : 'draft'),
      }),
    });
    if (r.status === 402) {
      setError('Your free shop includes 5 published products. Restored as a draft instead.');
      // Retry as draft so the row returns without triggering the cap.
      const retry = await fetch('/api/products', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ ...snap, status: 'draft' }),
      });
      if (retry.ok) {
        const d = await retry.json() as { product: Product };
        setProducts((prev) => [d.product, ...prev]);
      }
      return;
    }
    if (!r.ok) {
      setError('Could not restore — the listing may already be gone.');
      return;
    }
    const d = await r.json() as { product: Product };
    setProducts((prev) => [d.product, ...prev]);
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <div className="text-xs text-ink-400">
          {publishedCount} of {allowance} published
        </div>
        <Link
          href="/me/shop/new"
          className="rounded-xl bg-brand-500 text-white text-sm font-semibold px-3 py-1.5 hover:bg-brand-600 shadow-[0_4px_12px_rgba(255,114,0,0.35)]"
        >
          + Add listing
        </Link>
      </div>

      {atLimit && (
        <div className="mt-3 rounded-xl border border-ink-100 bg-brand-500/5 px-3 py-2 text-[12px] text-ink-700">
          You&apos;ve filled your 5 free published slots.{' '}
          <Link href="/plans" className="font-semibold text-brand-500">See Shop Plan</Link>
        </div>
      )}

      <div className="mt-3 flex gap-2 flex-wrap text-xs">
        {(['all','published','draft','paused'] as Filter[]).map((f) => {
          const n = f === 'all' ? products.length : products.filter((p) => effectiveStatus(p) === f).length;
          const active = filter === f;
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={active
                ? 'rounded-full bg-ink-700 text-white px-3 py-1 font-semibold'
                : 'rounded-full border border-ink-100 text-ink-700 px-3 py-1 hover:bg-ink-50'}
            >
              {labelFor(f)} · {n}
            </button>
          );
        })}
      </div>

      {error && (
        <div className="mt-3 rounded-lg bg-warn/10 border border-warn/30 px-3 py-2 text-xs text-ink-700">
          {error}
        </div>
      )}

      {visible.length === 0 ? (
        <div className="mt-6 rounded-xl border border-dashed border-ink-200 p-8 text-center text-sm text-ink-400">
          {filter === 'all'
            ? <>No listings yet. <Link href="/me/shop/new" className="font-semibold text-brand-500">Add your first</Link>.</>
            : <>Nothing {labelFor(filter).toLowerCase()} right now.</>}
        </div>
      ) : (
        <div className="mt-4 grid grid-cols-2 gap-3">
          {visible.map((p) => (
            <div key={p.id} className="relative">
              <Link href={`/me/shop/${p.id}/edit`} className="block">
                <ListingCard product={p} showStatus />
              </Link>
              <button
                type="button"
                aria-label="Open listing menu"
                onClick={(e) => { e.stopPropagation(); setMenuFor((v) => (v === p.id ? null : p.id)); }}
                className="absolute top-2 right-2 w-7 h-7 grid place-items-center rounded-full bg-white/95 border border-ink-100 shadow-sm text-ink-700 hover:bg-white"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                  <circle cx="12" cy="5" r="2" />
                  <circle cx="12" cy="12" r="2" />
                  <circle cx="12" cy="19" r="2" />
                </svg>
              </button>
              {menuFor === p.id && (
                <div
                  role="menu"
                  className="absolute top-10 right-2 z-20 w-40 rounded-xl border border-ink-100 bg-white shadow-xl py-1"
                  onMouseDown={(e) => e.stopPropagation()}
                >
                  <Link
                    href={`/me/shop/${p.id}/edit`}
                    className="block px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                    onClick={() => setMenuFor(null)}
                  >
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => doDuplicate(p)}
                    className="w-full text-left px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    Duplicate
                  </button>
                  <button
                    type="button"
                    onClick={() => doTogglePause(p)}
                    className="w-full text-left px-3 py-2 text-sm text-ink-700 hover:bg-ink-50"
                  >
                    {effectiveStatus(p) === 'paused' ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setMenuFor(null); setDeleteTarget(p); }}
                    className="w-full text-left px-3 py-2 text-sm text-off hover:bg-ink-50"
                  >
                    Delete
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <DeleteListingModal
        product={deleteTarget}
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />

      {undoFor && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-6 z-50 flex items-center gap-3 bg-ink-700 text-white rounded-full pl-4 pr-1 py-1 shadow-xl">
          <span className="text-sm">Listing deleted</span>
          <button
            type="button"
            onClick={doUndo}
            className="text-xs font-semibold bg-white/10 hover:bg-white/20 rounded-full px-3 py-1.5"
          >
            Undo
          </button>
        </div>
      )}
    </div>
  );
}

function effectiveStatus(p: Product): 'draft' | 'published' | 'paused' {
  if (p.status) return p.status;
  return p.published ? 'published' : 'draft';
}

function labelFor(f: Filter): string {
  return f === 'all' ? 'All' : f === 'published' ? 'Published' : f === 'draft' ? 'Drafts' : 'Paused';
}
