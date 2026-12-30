/**
 * Sample 2 — client-side cart context with localStorage persistence.
 *
 * The sample has no backend. Cart lines survive page navigation and
 * browser reload, but are per-device and never leave the browser. The
 * "checkout" step writes the cart into the sample-2 chat page as a
 * composed message; see chat/page.tsx.
 */
'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useReducer,
  type ReactNode,
} from 'react';

export interface Sample2CartLine {
  slug: string;
  qty: number;
}

interface CartState {
  lines: readonly Sample2CartLine[];
  hydrated: boolean;
}

type CartAction =
  | { type: 'HYDRATE'; lines: readonly Sample2CartLine[] }
  | { type: 'ADD'; slug: string; qty: number }
  | { type: 'SET_QTY'; slug: string; qty: number }
  | { type: 'REMOVE'; slug: string }
  | { type: 'CLEAR' };

interface CartContextValue {
  lines: readonly Sample2CartLine[];
  hydrated: boolean;
  count: number;
  add: (slug: string, qty?: number) => void;
  setQty: (slug: string, qty: number) => void;
  remove: (slug: string) => void;
  clear: () => void;
}

const STORAGE_KEY = 'nex-sample-2-cart-v1';

function reducer(state: CartState, action: CartAction): CartState {
  switch (action.type) {
    case 'HYDRATE':
      return { lines: action.lines, hydrated: true };
    case 'ADD': {
      const existing = state.lines.find((l) => l.slug === action.slug);
      const next = existing
        ? state.lines.map((l) =>
            l.slug === action.slug ? { ...l, qty: l.qty + action.qty } : l,
          )
        : [...state.lines, { slug: action.slug, qty: action.qty }];
      return { ...state, lines: next };
    }
    case 'SET_QTY': {
      if (action.qty <= 0) {
        return {
          ...state,
          lines: state.lines.filter((l) => l.slug !== action.slug),
        };
      }
      return {
        ...state,
        lines: state.lines.map((l) =>
          l.slug === action.slug ? { ...l, qty: action.qty } : l,
        ),
      };
    }
    case 'REMOVE':
      return {
        ...state,
        lines: state.lines.filter((l) => l.slug !== action.slug),
      };
    case 'CLEAR':
      return { ...state, lines: [] };
  }
}

const CartContext = createContext<CartContextValue | null>(null);

export function Sample2CartProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(reducer, {
    lines: [],
    hydrated: false,
  });

  // Hydrate from localStorage once on mount.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) {
        dispatch({ type: 'HYDRATE', lines: [] });
        return;
      }
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const cleaned: Sample2CartLine[] = [];
        for (const row of parsed) {
          if (
            row &&
            typeof row === 'object' &&
            typeof row.slug === 'string' &&
            typeof row.qty === 'number' &&
            row.qty > 0
          ) {
            cleaned.push({ slug: row.slug, qty: Math.floor(row.qty) });
          }
        }
        dispatch({ type: 'HYDRATE', lines: cleaned });
      } else {
        dispatch({ type: 'HYDRATE', lines: [] });
      }
    } catch {
      dispatch({ type: 'HYDRATE', lines: [] });
    }
  }, []);

  // Persist to localStorage after each change (once hydrated).
  useEffect(() => {
    if (!state.hydrated) return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state.lines));
    } catch {
      /* quota / privacy mode — silently ignore */
    }
  }, [state.lines, state.hydrated]);

  const add = useCallback((slug: string, qty = 1) => {
    dispatch({ type: 'ADD', slug, qty });
  }, []);
  const setQty = useCallback((slug: string, qty: number) => {
    dispatch({ type: 'SET_QTY', slug, qty });
  }, []);
  const remove = useCallback((slug: string) => {
    dispatch({ type: 'REMOVE', slug });
  }, []);
  const clear = useCallback(() => {
    dispatch({ type: 'CLEAR' });
  }, []);

  const value = useMemo<CartContextValue>(() => {
    const count = state.lines.reduce((n, l) => n + l.qty, 0);
    return {
      lines: state.lines,
      hydrated: state.hydrated,
      count,
      add,
      setQty,
      remove,
      clear,
    };
  }, [state.lines, state.hydrated, add, setQty, remove, clear]);

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useSample2Cart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useSample2Cart must be used inside Sample2CartProvider');
  }
  return ctx;
}
