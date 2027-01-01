'use client';

/**
 * CityDisplayContext — the doctrine carrier.
 *
 * When a `<CityEnvironmentFrame>` wraps children, it publishes this
 * context so descendants can read `displayContext === 'nex_city'` and
 * refuse to paint a business-owned background. Components outside a
 * frame see `null` and behave as normal business surfaces.
 */
import { createContext, useContext, type ReactNode } from 'react';

export interface CityDisplayContext {
  displayContext: 'nex_city';
  environmentId: string;
  environmentSlug: string;
}

const Context = createContext<CityDisplayContext | null>(null);

export function CityDisplayContextProvider({
  value,
  children,
}: {
  value: CityDisplayContext;
  children: ReactNode;
}) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

/** null outside a CityEnvironmentFrame. */
export function useCityDisplayContext(): CityDisplayContext | null {
  return useContext(Context);
}

/** Convenience predicate — true iff rendered inside a city frame. */
export function useIsInNexCity(): boolean {
  return useContext(Context) !== null;
}
