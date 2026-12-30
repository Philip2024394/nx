/**
 * Sample 2 — Add-to-Cart button + Qty stepper.
 */
'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Sample2Icon } from './Icons';
import { useSample2Cart } from './CartProvider';

export function Sample2QtyStepper({
  value,
  onChange,
  min = 1,
  max = 20,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
}) {
  return (
    <div className="inline-flex items-center rounded-full bg-black/60 ring-1 ring-inset ring-white/15">
      <button
        type="button"
        aria-label="Decrease quantity"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 disabled:text-white/25"
      >
        <span className="h-3 w-3">
          <Sample2Icon k="minus" />
        </span>
      </button>
      <span className="min-w-[1.75rem] text-center text-sm font-semibold tabular-nums text-white">
        {value}
      </span>
      <button
        type="button"
        aria-label="Increase quantity"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="flex h-8 w-8 items-center justify-center rounded-full text-white/85 disabled:text-white/25"
      >
        <span className="h-3 w-3">
          <Sample2Icon k="plus" />
        </span>
      </button>
    </div>
  );
}

export function Sample2AddToCartPanel({ slug }: { slug: string }) {
  const { add } = useSample2Cart();
  const router = useRouter();
  const [qty, setQty] = useState(1);
  const [feedback, setFeedback] = useState<'idle' | 'added'>('idle');

  function handleAdd() {
    add(slug, qty);
    setFeedback('added');
    window.setTimeout(() => setFeedback('idle'), 1200);
  }

  function handleBuyNow() {
    add(slug, qty);
    router.push('/link-page/sample-2/cart');
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
          Quantity
        </span>
        <Sample2QtyStepper value={qty} onChange={setQty} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center justify-center gap-1.5 rounded-full bg-black/60 px-4 py-3 text-[13px] font-semibold text-white ring-1 ring-inset ring-orange-400/50 transition-colors hover:bg-black/80"
        >
          <span className="h-3.5 w-3.5 text-orange-300">
            <Sample2Icon k={feedback === 'added' ? 'check' : 'cart'} />
          </span>
          {feedback === 'added' ? 'Added' : 'Add to cart'}
        </button>
        <button
          type="button"
          onClick={handleBuyNow}
          className="inline-flex items-center justify-center gap-1.5 rounded-full px-4 py-3 text-[13px] font-semibold text-white ring-1 ring-inset ring-orange-300/40 shadow-[0_8px_22px_rgba(255,120,30,0.45)] transition-transform active:scale-[0.98]"
          style={{
            backgroundImage: 'linear-gradient(90deg, #ff8a2a 0%, #ff5a00 100%)',
          }}
        >
          Buy via Chat
          <span className="h-3.5 w-3.5">
            <Sample2Icon k="arrowRight" />
          </span>
        </button>
      </div>
    </div>
  );
}
