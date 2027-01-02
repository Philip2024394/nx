/**
 * NEX City v3 — product-source registry bootstrap.
 *
 * Call `ensureProductSourcesRegistered()` before any read that resolves
 * a product source by id. The call is idempotent — safe under Next.js
 * server hot-reload and under test harnesses that pre-populate the
 * registry with fakes.
 *
 * We do NOT register adapters at module import time. Side effects on
 * import make partial bundles (client/server split, edge vs node)
 * fragile; an explicit call site is clearer and keeps the registry
 * reset-friendly in tests.
 */

import {
  registerProductSource,
  listRegisteredProductSourceIds,
} from '../product-source.ts';
import {
  libDataStoreProductSource,
  LIB_DATA_STORE_SOURCE_ID,
} from './lib-data-store-source.ts';
import {
  sample2ProductSource,
  SAMPLE_2_SOURCE_ID,
} from './sample-2-source.ts';

export { LIB_DATA_STORE_SOURCE_ID, SAMPLE_2_SOURCE_ID };

export function ensureProductSourcesRegistered(): void {
  const known = new Set(listRegisteredProductSourceIds());
  if (!known.has(LIB_DATA_STORE_SOURCE_ID)) {
    registerProductSource(libDataStoreProductSource);
  }
  if (!known.has(SAMPLE_2_SOURCE_ID)) {
    registerProductSource(sample2ProductSource);
  }
}
