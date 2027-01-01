/**
 * NEX City route-group layout.
 *
 * Wraps every /nex-city/* page with the CompareProvider so the
 * comparison drawer state survives client-side navigation between
 * districts, streets and shop adapters. The CompareDrawer component
 * is mounted exactly once here — pages do NOT mount their own drawer.
 *
 * The provider hydrates from localStorage after mount (SSR-safe);
 * this layout itself is a plain server component.
 */
import type { ReactNode } from 'react';
import { CompareProvider } from '@/components/nex-city/CompareContext';
import CompareDrawer from '@/components/nex-city/CompareDrawer';

export default function NexCityLayout({ children }: { children: ReactNode }) {
  return (
    <CompareProvider>
      {children}
      <CompareDrawer />
    </CompareProvider>
  );
}
