'use client';
import { useState, useTransition } from 'react';

export default function PlansClient({ isGuest }: { isGuest: boolean }) {
  const [state, setState] = useState<null | string>(null);
  const [isPending, startTransition] = useTransition();

  function subscribe(market: 'UK' | 'ASIA') {
    if (isGuest) {
      setState('Claim your NEX ID first.');
      return;
    }
    startTransition(async () => {
      const r = await fetch('/api/subscribe', {
        method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include',
        body: JSON.stringify({ market }),
      });
      if (!r.ok) {
        setState('Could not record subscription intent.');
        return;
      }
      setState(`Subscription intent recorded for ${market}. (Dev build — no charge taken.)`);
    });
  }

  return (
    <div className="mt-6 grid gap-3">
      <PlanCard
        title="UK Shop Plan"
        price="£9.99"
        period="/ month"
        onSubscribe={() => subscribe('UK')}
        description="Publish beyond the 5-product free allowance. Includes all personal NEX features."
      />
      <PlanCard
        title="Asia Shop Plan"
        price="£4.99"
        period="/ month"
        onSubscribe={() => subscribe('ASIA')}
        description="Market-specific pricing for Asia-based shop owners."
      />
      {isPending && <div className="text-xs text-ink-400">Working…</div>}
      {state && <div className="text-sm text-ink-700">{state}</div>}
    </div>
  );
}

function PlanCard({ title, price, period, onSubscribe, description }: { title: string; price: string; period: string; onSubscribe: () => void; description: string }) {
  return (
    <div className="rounded-xl border border-ink-100 p-4">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">{title}</h3>
        <div>
          <span className="text-2xl font-bold">{price}</span>
          <span className="text-xs text-ink-400">{period}</span>
        </div>
      </div>
      <p className="mt-1 text-sm text-ink-400">{description}</p>
      <button onClick={onSubscribe} className="mt-3 w-full rounded-md bg-brand-500 text-white py-2 text-sm font-medium">Upgrade</button>
    </div>
  );
}
