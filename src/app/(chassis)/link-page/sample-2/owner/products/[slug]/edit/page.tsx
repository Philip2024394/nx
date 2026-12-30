/**
 * Sample 2 — Owner: edit an existing product.
 */
'use client';

import { use } from 'react';
import { Sample2ProductForm } from '@/lib/sample-2/ProductForm';

export default function Sample2OwnerEditProductPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = use(params);
  return <Sample2ProductForm editSlug={slug} />;
}
