/**
 * NEX Status — Owner Status Manager (dev-only).
 *
 * Owner directive (2026-12-20, Item 2): a development surface that lets
 * an owner inspect and delete their OWN statuses — active AND expired —
 * without weakening the normal viewer-side expiry restrictions. Normal
 * viewers continue to get `status_expired` through `statusAccess`
 * (verified by batch-2-evidence/verify_expired_access_policy.mjs); this
 * manager scopes strictly to the current visitor.
 *
 * Design notes
 * ─────────────
 * Server Component boundary. The page runs server-side, authenticates
 * the visitor via `getOrCreateVisitor()`, and reads the visitor's own
 * statuses via `listOwnStatuses(visitor.id)`. That store function
 * returns every non-deleted row for the owner (active + expired),
 * sorted most-recent-first.
 *
 * Why SSR and not a new HTTP endpoint:
 *   • Owner directive requires new files only. Adding a new API route
 *     under `src/app/api/` would also enlarge the attack surface Claude
 *     B is auditing for Batch 1.
 *   • SSR + `getOrCreateVisitor()` guarantees the visitor can never
 *     fetch another owner's rows — the visitor id is only ever derived
 *     from the server-side session cookie. There is no client-supplied
 *     owner parameter anywhere in this page.
 *   • Delete + viewer-list interactions reuse the EXISTING owner-guarded
 *     HTTP routes (`DELETE /api/statuses/:id` and `GET
 *     /api/statuses/:id/viewers`), both of which already enforce
 *     `ownerUserId === visitor.id`. Nothing in this page lowers those
 *     checks.
 *
 * Dynamic. Session-bound data must not be cached between visitors.
 */

import { getOrCreateVisitor } from '@/lib/session/session';
import { listOwnStatuses, getUser } from '@/lib/data/store';
import type { Status } from '@/lib/types';
import StatusManagerClient from './StatusManagerClient';

export const dynamic = 'force-dynamic';

export default async function StatusManagerPage() {
  // All failure modes converge here. Server-side errors become the
  // explicit error state passed down to the client renderer — no
  // Next-provided 500 overlay, no leaked stacks.
  try {
    const visitor = await getOrCreateVisitor();
    const user = await getUser(visitor.id);
    if (!user) {
      return (
        <StatusManagerClient
          initial={null}
          error={{ kind: 'user_not_found' }}
          viewerIdentity={null}
        />
      );
    }

    const all: Status[] = await listOwnStatuses(visitor.id);
    // listOwnStatuses already drops 'deleted' rows; partition the rest
    // by lifecycle for the two visual sections. `createStatus` is the
    // only place lifecycle='published' is set, and `sweepExpiredStatuses`
    // is the only place it flips to 'expired' — so these are the only
    // two states we expect here.
    const active = all.filter((s) => s.lifecycle === 'published');
    const expired = all.filter((s) => s.lifecycle === 'expired');

    return (
      <StatusManagerClient
        initial={{ active, expired }}
        error={null}
        viewerIdentity={{
          userId: user.id,
          nexId: user.nexId,
          displayName: user.displayName,
        }}
      />
    );
  } catch (e) {
    return (
      <StatusManagerClient
        initial={null}
        error={{ kind: 'load_failed', message: e instanceof Error ? e.message : 'unknown' }}
        viewerIdentity={null}
      />
    );
  }
}
