/**
 * OpenNext Cloudflare adapter configuration.
 *
 * Owner-authorised 2026-12-28 under the NX FINISH-AND-LAUNCH MODE
 * directive, item 5 ("Deployment"). Keeps the adapter at its
 * default Workers-friendly shape — no override wiring for incremental
 * cache / tag cache / queue at launch. Launch is "limited free",
 * ISR and tag-revalidation are not on the critical path.
 *
 * When persistent asset caching becomes a product requirement, swap
 * `incrementalCache` to the KV- or R2-backed override — see
 * https://opennext.js.org/cloudflare/caching for the shape.
 */
import { defineCloudflareConfig } from '@opennextjs/cloudflare';

export default defineCloudflareConfig({
  // No incremental cache override: launch is dynamic per-request only.
  // No tag cache override: no page revalidateTag/revalidatePath usage.
  // No queue override: no background revalidation yet.
});
