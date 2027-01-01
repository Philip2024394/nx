'use client';
/**
 * ReturnToStreetBanner — the "← Back to street" affordance shown at
 * the top of the shop adapter when a matching sessionStorage memory
 * exists.
 *
 * Empty or mismatched memory → renders nothing. Never a crash,
 * never a fabricated link.
 */
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  readReturnToStreet,
  returnHref,
  validateForBusiness,
  type ReturnToStreetMemory,
} from '@/lib/nex-city/return-to-street';

export interface ReturnToStreetBannerProps {
  /** The business whose shop is currently rendered. We only show the
   *  banner if the stored memory was left by entering THIS shop. */
  businessId: string;
  /** Optional label overrides. Defaults are honest + locale-neutral. */
  districtLabel?: string;
  streetLabel?: string;
}

export default function ReturnToStreetBanner({
  businessId,
  districtLabel,
  streetLabel,
}: ReturnToStreetBannerProps) {
  const [memory, setMemory] = useState<ReturnToStreetMemory | null>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const m = readReturnToStreet(window.sessionStorage);
      setMemory(validateForBusiness(m, businessId));
    } catch {
      setMemory(null);
    }
  }, [businessId]);

  if (!memory) return null;

  const streetName = streetLabel ?? memory.streetSlug.replace(/-/g, ' ');
  const districtName = districtLabel ?? memory.districtSlug.replace(/-/g, ' ');

  return (
    <div className="mb-2">
      <Link
        href={returnHref(memory)}
        className="inline-flex items-center gap-1.5 rounded-full bg-black/55 px-3 py-1 text-[11px] font-medium text-white ring-1 ring-white/20 backdrop-blur hover:bg-black/70"
        aria-label={`Back to ${streetName} in ${districtName}`}
      >
        <BackIcon />
        <span className="capitalize">Back to {streetName}</span>
      </Link>
    </div>
  );
}

function BackIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-3 w-3"
      aria-hidden="true"
    >
      <path d="M19 12H5M12 19l-7-7 7-7" />
    </svg>
  );
}
