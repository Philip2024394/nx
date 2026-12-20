/**
 * NEX Daily Thought™ — client fetch wrappers.
 *
 * Mirrors the convention used in `src/lib/status/client.ts`:
 *   - Single consumption point for the Daily Thought HTTP surface.
 *   - Discriminated-union `Result<T>` shape so UI components branch
 *     on `ok` without catching thrown errors.
 *   - Browser sends `credentials: 'same-origin'`; CSRF-protected
 *     endpoints verify the Origin header server-side.
 */

import type {
  DailyThought,
  DailyThoughtCategory,
} from './catalog';
import type { DailyThoughtReaction } from './store';

/**
 * Server adds a presentation-ready `categoryLabel` so UI components do
 * not have to import the catalog label map. Keeping the server as the
 * label authority leaves translation / rebranding a single-file change
 * in `catalog.ts`.
 */
export type DailyThoughtView = DailyThought & { categoryLabel: string };

export type DailyThoughtPayload = {
  thought: DailyThoughtView;
  isoDate: string;
  viewer: {
    opened: boolean;
    reactions: DailyThoughtReaction[];
    firstSeenAt: string;
  };
};

export type DailyThoughtResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; code: string };

async function toResult<T>(resp: Response): Promise<DailyThoughtResult<T>> {
  const text = await resp.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    return { ok: false, status: resp.status, code: 'non_json_response' };
  }
  if (!resp.ok) {
    const code =
      body && typeof body === 'object' && 'error' in body && typeof (body as { error: unknown }).error === 'string'
        ? (body as { error: string }).error
        : 'request_failed';
    return { ok: false, status: resp.status, code };
  }
  return { ok: true, data: body as T };
}

export async function getDailyThought(): Promise<DailyThoughtResult<DailyThoughtPayload>> {
  const resp = await fetch('/api/daily-thought', { credentials: 'same-origin' });
  return toResult<DailyThoughtPayload>(resp);
}

export async function markDailyThoughtOpened(): Promise<DailyThoughtResult<DailyThoughtPayload>> {
  const resp = await fetch('/api/daily-thought/open', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
  });
  return toResult<DailyThoughtPayload>(resp);
}

export async function toggleDailyThoughtReaction(
  reaction: DailyThoughtReaction,
): Promise<DailyThoughtResult<DailyThoughtPayload>> {
  const resp = await fetch('/api/daily-thought/react', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reaction }),
  });
  return toResult<DailyThoughtPayload>(resp);
}

export type { DailyThought, DailyThoughtCategory, DailyThoughtReaction };
