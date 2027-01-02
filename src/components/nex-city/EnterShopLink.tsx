'use client';
/**
 * EnterShopLink — the ENTER SHOP anchor used inside StorefrontGrid.
 *
 * On click it writes the return-to-street memory to sessionStorage
 * BEFORE navigation so the target shop page can render a "Back to
 * street" affordance. Navigation then proceeds via the standard
 * <Link>. We don't preventDefault — fall-through to Next.js routing.
 */
import Link from 'next/link';
import type { ReactNode } from 'react';
import {
  writeReturnToStreet,
  type ReturnToStreetMemory,
} from '@/lib/nex-city/return-to-street';

export interface EnterShopLinkProps {
  href: string;
  businessId: string;
  /** v3 — placement id the visitor is entering FROM. Required so the
   *  return banner resolves to the correct street when a business
   *  appears on more than one. */
  placementId: string;
  slotIndex: number;
  /** Required context so we can take them back to the exact street. */
  districtSlug: string;
  streetSlug: string;
  className?: string;
  'aria-label'?: string;
  children: ReactNode;
}

export default function EnterShopLink({
  href,
  businessId,
  placementId,
  slotIndex,
  districtSlug,
  streetSlug,
  className,
  children,
  ...rest
}: EnterShopLinkProps) {
  const onClick = () => {
    if (typeof window === 'undefined') return;
    const memory: ReturnToStreetMemory = {
      districtSlug,
      streetSlug,
      slotIndex,
      businessId,
      placementId,
      enteredAt: Date.now(),
    };
    try {
      writeReturnToStreet(window.sessionStorage, memory);
    } catch {
      // sessionStorage disabled — drop silently, navigation still works.
    }
  };

  return (
    <Link
      href={href}
      onClick={onClick}
      className={className}
      aria-label={rest['aria-label']}
    >
      {children}
    </Link>
  );
}
