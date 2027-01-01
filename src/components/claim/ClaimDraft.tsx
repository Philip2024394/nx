'use client';

/**
 * Shared claim-page draft state.
 *
 * The /claim surface has two client-rendered consumers of the same
 * "what the user has typed so far" state:
 *
 *   1. The sticky identity header (ClaimLiveIdentity) — mirrors the
 *      display name live and shows the selected country under the
 *      name with a red map pin.
 *   2. The ClaimForm itself — the actual input fields.
 *
 * They live on opposite sides of the PageShell boundary, so we can't
 * simply hoist state to one of them. A tiny React context provider is
 * the smallest workable glue: it wraps both the header slot and the
 * form, so updates in either component re-render the other.
 *
 * The provider is OPTIONAL — ClaimForm falls back to local state when
 * no provider is mounted, keeping the component usable from the
 * MenuPage overlay path that does not render the sticky identity row.
 */
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

interface ClaimDraftState {
  displayName: string;
  country: string;
  setDisplayName: (v: string) => void;
  setCountry: (v: string) => void;
}

const Ctx = createContext<ClaimDraftState | null>(null);

export function ClaimDraftProvider({
  initialDisplayName,
  initialCountry = '',
  children,
}: {
  initialDisplayName: string;
  initialCountry?: string;
  children: ReactNode;
}) {
  const [displayName, setDisplayName] = useState(initialDisplayName);
  const [country, setCountry] = useState(initialCountry);
  // Memoise so consumers only re-render when draft values actually
  // change — setters are stable across renders, so the dependency
  // list is just the two values.
  const value = useMemo(
    () => ({ displayName, country, setDisplayName, setCountry }),
    [displayName, country],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/**
 * Returns the shared draft state when a `ClaimDraftProvider` is
 * mounted above the caller, or `null` otherwise. Callers should
 * degrade gracefully when the value is null (typically by falling
 * back to local component state).
 */
export function useClaimDraft(): ClaimDraftState | null {
  return useContext(Ctx);
}
