/**
 * Sample 2 — Owner: configure how a product is sold.
 *
 * Route: /link-page/sample-2/owner/products/[slug]/sales-modes
 *
 * Separate from the sealed 3-step ProductForm so the "one phone screen
 * per step" doctrine stays intact. Progressive-disclosure editor lives
 * at {@link Sample2SalesModesForm}.
 */
'use client';

import { use } from 'react';
import { Sample2SalesModesForm } from '@/lib/sample-2/SalesModesForm';

export default function Sample2OwnerSalesModesPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return <Sample2SalesModesForm slug={slug} />;
}
