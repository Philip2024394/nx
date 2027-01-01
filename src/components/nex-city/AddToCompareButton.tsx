'use client';
/**
 * AddToCompareButton — inline affordance shown next to product tiles.
 *
 * Renders "+ Compare" when the product is not in the set and "Added"
 * (disabled-looking but still clickable to remove) when it is. Once
 * the cap is reached adding a new one evicts the oldest, per
 * addToCompare() — we don't block the click.
 */
import { useCompare } from './CompareContext';
import type { CompareEntry } from '@/lib/nex-city/compare-store';

export interface AddToCompareButtonProps {
  /** Snapshot of the product at click-time. Prices must come from the
   *  real canonical product record; never invent them. */
  entry: Omit<CompareEntry, 'addedAt'>;
  className?: string;
}

export default function AddToCompareButton({
  entry,
  className,
}: AddToCompareButtonProps) {
  const { has, add, remove } = useCompare();
  const inSet = has(entry.productId);

  const onClick = () => {
    if (inSet) {
      remove(entry.productId);
    } else {
      add({ ...entry, addedAt: Date.now() });
    }
  };

  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={inSet}
      className={[
        'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 transition',
        inSet
          ? 'bg-emerald-500/20 text-emerald-100 ring-emerald-400/40 hover:bg-emerald-500/30'
          : 'bg-white/10 text-white/85 ring-white/20 hover:bg-white/20',
        className ?? '',
      ].join(' ')}
      aria-label={
        inSet
          ? `Remove ${entry.productName} from comparison`
          : `Add ${entry.productName} to comparison`
      }
    >
      {inSet ? <TickIcon /> : <PlusIcon />}
      <span>{inSet ? 'Added' : 'Compare'}</span>
    </button>
  );
}

function PlusIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

function TickIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M20 6L9 17l-5-5" />
    </svg>
  );
}
