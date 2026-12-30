/**
 * Sample 2 — route-group layout. Provides the cart context and the
 * chat-demo visitor identity for every sample-2 page (home, library,
 * detail, cart, chat, owner/*).
 */
import type { ReactNode } from 'react';
import { Sample2CartProvider } from '@/lib/sample-2/CartProvider';
import { Sample2VisitorProvider } from '@/lib/sample-2/VisitorProvider';

export default function Sample2Layout({ children }: { children: ReactNode }) {
  return (
    <Sample2CartProvider>
      <Sample2VisitorProvider>{children}</Sample2VisitorProvider>
    </Sample2CartProvider>
  );
}
