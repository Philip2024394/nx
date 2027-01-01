'use client';
/**
 * CompareContext — client-only comparison-drawer state.
 *
 * Owner-sealed invariants (2027-01-01):
 *   • Comparisons are ephemeral. Persisted in localStorage, NEVER on
 *     the server, NEVER in any business record.
 *   • Cap at 4 real products. Adding a 5th shifts out the oldest.
 *   • Prices shown here are taken verbatim from the product snapshot
 *     the caller adds — the drawer does not invent a number.
 *
 * The provider is SSR-safe: it hydrates to an empty array and reads
 * localStorage only after mount so the server render matches the
 * first client render (no hydration mismatch).
 */
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  addToCompare,
  clearCompare,
  COMPARE_CAP,
  readCompare,
  removeFromCompare,
  writeCompare,
  type CompareEntry,
} from '@/lib/nex-city/compare-store';

export interface CompareContextValue {
  entries: CompareEntry[];
  has: (productId: string) => boolean;
  add: (entry: CompareEntry) => void;
  remove: (productId: string) => void;
  clear: () => void;
  open: () => void;
  close: () => void;
  isOpen: boolean;
  cap: number;
}

const CompareContext = createContext<CompareContextValue | null>(null);

export function useCompare(): CompareContextValue {
  const ctx = useContext(CompareContext);
  if (!ctx) {
    throw new Error(
      'useCompare must be used inside <CompareProvider> (wrap the nex-city layout).',
    );
  }
  return ctx;
}

export function CompareProvider({ children }: { children: ReactNode }) {
  const [entries, setEntries] = useState<CompareEntry[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const hydratedRef = useRef(false);

  // Hydrate from localStorage after mount only — keeps SSR and first
  // client render identical.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      setEntries(readCompare(window.localStorage));
    } catch {
      setEntries([]);
    } finally {
      hydratedRef.current = true;
    }
  }, []);

  // Persist on change — but ONLY after hydration. Otherwise the initial
  // empty array would overwrite saved state.
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (typeof window === 'undefined') return;
    try {
      writeCompare(window.localStorage, entries);
    } catch {
      // Storage full / disabled — keep the in-memory state, drop persistence.
    }
  }, [entries]);

  const add = useCallback((entry: CompareEntry) => {
    setEntries((prev) => addToCompare(prev, entry));
    setIsOpen(true);
  }, []);

  const remove = useCallback((productId: string) => {
    setEntries((prev) => removeFromCompare(prev, productId));
  }, []);

  const clear = useCallback(() => {
    setEntries(clearCompare());
  }, []);

  const has = useCallback(
    (productId: string) => entries.some((e) => e.productId === productId),
    [entries],
  );

  const open = useCallback(() => setIsOpen(true), []);
  const close = useCallback(() => setIsOpen(false), []);

  const value = useMemo<CompareContextValue>(
    () => ({
      entries,
      has,
      add,
      remove,
      clear,
      open,
      close,
      isOpen,
      cap: COMPARE_CAP,
    }),
    [entries, has, add, remove, clear, open, close, isOpen],
  );

  return (
    <CompareContext.Provider value={value}>{children}</CompareContext.Provider>
  );
}
