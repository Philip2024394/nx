/**
 * NEX Status — client-side fetch wrappers for the Batch 1 routes.
 *
 * These are the SINGLE consumption point for the Status HTTP surface.
 * Every UI component in `src/components/status/` goes through the
 * functions here — no bare `fetch('/api/statuses')` calls scattered
 * through the tree. That keeps error handling, origin headers, and
 * response shaping in one place and lets Claude B audit a single file.
 *
 * Notes on contract:
 *  - All POST/PATCH/DELETE requests send `Content-Type: application/json`
 *    and rely on the browser's automatic same-origin `Origin` header.
 *    `src/lib/security/same-origin.ts` on the server side treats a
 *    same-origin request as allowed; CSRF-protected endpoints reject
 *    foreign origins with 403.
 *  - Responses are returned as the discriminated union
 *    `StatusResult<T> = { ok: true; data: T } | { ok: false; status: number; code: string }`
 *    so callers can branch on `ok` without throwing. Thrown errors are
 *    reserved for genuinely-unexpected (network-layer) failures.
 */

import type { Status, NexUser, StatusView } from '@/lib/types';

/** Minimal contributor summary attached per-contribution. */
export type StatusContributorSummary = Pick<
  NexUser,
  'id' | 'nexId' | 'displayName' | 'profileImage'
>;

/** Single-owner group as returned by GET /api/statuses. */
export type StatusFeedGroup = {
  owner: Pick<NexUser, 'id' | 'nexId' | 'displayName' | 'profileImage'>;
  statuses: Status[];
  unread: boolean;
  isSelf: boolean;
  /** Per-status: may the viewer contribute to this status right now?
   *  Computed server-side against the owner's contribution policy. */
  canContributeByStatusId: Record<string, boolean>;
  /** Per-status: for contribution rows, the contributor's identity.
   *  Null for own-rows (no contributor) and for contributions whose
   *  contributor user record is missing (shouldn't happen but kept
   *  typed-safe). */
  contributorByStatusId: Record<string, StatusContributorSummary | null>;
};

export type StatusFeed = { groups: StatusFeedGroup[] };

export type StatusViewerRow = {
  userId: string;
  nexId: string;
  displayName: string;
  profileImage: string | null;
  viewerState: 'guest' | 'claimed' | 'deleted';
  firstViewedAt: string;
  lastViewedAt: string;
};

export type StatusViewersPayload = { viewers: StatusViewerRow[]; count: number };

export type CreateStatusInput = {
  audience: 'private' | 'contacts' | 'selected';
  audienceUserIds: string[];
  media: Status['media'];
  caption: string | null;
  overlays: Status['overlays'];
  link: string | null;
  contributionPolicy: 'nobody' | 'contacts' | 'selected';
  contributionAllowlist: string[];
};

/** Narrower payload for POST /api/statuses/:id/contribute. The
 *  contributor cannot set audience / contributionPolicy / allowlist —
 *  the server inherits those from the parent and hard-codes the child
 *  to 'nobody'. */
export type ContributeStatusInput = {
  media: Status['media'];
  caption: string | null;
  overlays: Status['overlays'];
  link: string | null;
};

export type StatusResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string };

async function toResult<T>(resp: Response): Promise<StatusResult<T>> {
  const text = await resp.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    // Non-JSON body (e.g. upstream HTML error page) — surface the raw
    // status with a synthetic code so callers can still react.
    return { ok: false, status: resp.status, code: 'non_json_response' };
  }
  if (!resp.ok) {
    const code =
      (body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string'
        ? (body as { error: string }).error
        : 'request_failed') || 'request_failed';
    return { ok: false, status: resp.status, code };
  }
  return { ok: true, data: body as T };
}

export async function listStatusFeed(): Promise<StatusResult<StatusFeed>> {
  const resp = await fetch('/api/statuses', { credentials: 'same-origin' });
  return toResult<StatusFeed>(resp);
}

/**
 * Minimal contact row the strip needs. Mirrors the shape returned by
 * `GET /api/contacts` (src/app/api/contacts/route.ts:48). Kept local
 * so we don't couple the Status client to the contacts module's full
 * type surface.
 */
export type StatusContactRow = {
  userId: string;
  nexId: string;
  slug: string;
  displayName: string;
  profileImage: string | null;
};

export async function listStatusContacts(): Promise<StatusResult<{ contacts: StatusContactRow[] }>> {
  const resp = await fetch('/api/contacts', { credentials: 'same-origin' });
  const result = await toResult<{ contacts: StatusContactRow[] }>(resp);
  // The contacts endpoint returns more than we need (incoming/outgoing
  // too). Narrow to the fields the strip consumes.
  if (!result.ok) return result;
  return {
    ok: true,
    data: {
      contacts: result.data.contacts.map((c) => ({
        userId: c.userId,
        nexId: c.nexId,
        slug: c.slug,
        displayName: c.displayName,
        profileImage: c.profileImage,
      })),
    },
  };
}

export async function createStatus(
  input: CreateStatusInput,
): Promise<StatusResult<{ status: Status }>> {
  const resp = await fetch('/api/statuses', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  return toResult<{ status: Status }>(resp);
}

export async function getStatus(
  id: string,
): Promise<StatusResult<{ status: Status; owner: StatusFeedGroup['owner'] }>> {
  const resp = await fetch(`/api/statuses/${encodeURIComponent(id)}`, {
    credentials: 'same-origin',
  });
  return toResult<{ status: Status; owner: StatusFeedGroup['owner'] }>(resp);
}

export async function deleteStatus(
  id: string,
): Promise<StatusResult<{ deleted: boolean }>> {
  const resp = await fetch(`/api/statuses/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return toResult<{ deleted: boolean }>(resp);
}

export async function recordStatusView(
  id: string,
): Promise<StatusResult<{ view: StatusView | null; self?: boolean }>> {
  const resp = await fetch(`/api/statuses/${encodeURIComponent(id)}/view`, {
    method: 'POST',
    credentials: 'same-origin',
  });
  return toResult<{ view: StatusView | null; self?: boolean }>(resp);
}

export async function listStatusViewers(
  id: string,
): Promise<StatusResult<StatusViewersPayload>> {
  const resp = await fetch(`/api/statuses/${encodeURIComponent(id)}/viewers`, {
    credentials: 'same-origin',
  });
  return toResult<StatusViewersPayload>(resp);
}

/** Submit a contribution to another user's Status. The server verifies
 *  eligibility against the owner's contributionPolicy / allowlist and
 *  records the contributor identity separately from the owner. The
 *  contribution does NOT appear on the contributor's own feed. */
export async function contributeToStatus(
  id: string,
  input: ContributeStatusInput,
): Promise<StatusResult<{ status: Status }>> {
  const resp = await fetch(
    `/api/statuses/${encodeURIComponent(id)}/contribute`,
    {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    },
  );
  return toResult<{ status: Status }>(resp);
}
