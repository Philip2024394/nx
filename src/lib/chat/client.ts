/**
 * Thin client wrapper around the new chat API routes — /api/messages,
 * /api/conversations/:id/read, /api/reports, /api/giphy/search. Keeps the
 * fetch boilerplate out of the
 * React components so they can focus on state + rendering, and gives every
 * new chat action a single place to fail honestly when the server returns an
 * error code.
 *
 * All helpers return a discriminated result `{ ok: true, data } | { ok: false, code, status }`
 * so callers do not have to inspect `Response` themselves. Transport errors
 * (network throw) are normalised to `{ ok: false, code: 'network_error' }`.
 */

export type ChatResult<T> =
  | { ok: true; data: T }
  | { ok: false; code: string; status: number; detail?: string };

async function post<T>(path: string, body?: unknown): Promise<ChatResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch (err) {
    return { ok: false, code: 'network_error', status: 0, detail: err instanceof Error ? err.message : undefined };
  }
  let payload: unknown = null;
  try { payload = await res.json(); } catch { /* keep null */ }
  if (!res.ok) {
    const code = (payload && typeof payload === 'object' && 'error' in payload && typeof (payload as { error?: unknown }).error === 'string')
      ? (payload as { error: string }).error
      : 'request_failed';
    const detail = (payload && typeof payload === 'object' && 'detail' in payload && typeof (payload as { detail?: unknown }).detail === 'string')
      ? (payload as { detail: string }).detail
      : undefined;
    return { ok: false, code, status: res.status, detail };
  }
  return { ok: true, data: payload as T };
}

async function del<T>(path: string): Promise<ChatResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, { method: 'DELETE' });
  } catch (err) {
    return { ok: false, code: 'network_error', status: 0, detail: err instanceof Error ? err.message : undefined };
  }
  let payload: unknown = null;
  try { payload = await res.json(); } catch { /* keep null */ }
  if (!res.ok) {
    const code = (payload && typeof payload === 'object' && 'error' in payload)
      ? String((payload as { error: unknown }).error)
      : 'request_failed';
    return { ok: false, code, status: res.status };
  }
  return { ok: true, data: payload as T };
}

async function get<T>(path: string): Promise<ChatResult<T>> {
  let res: Response;
  try { res = await fetch(path); }
  catch (err) { return { ok: false, code: 'network_error', status: 0, detail: err instanceof Error ? err.message : undefined }; }
  let payload: unknown = null;
  try { payload = await res.json(); } catch { /* keep null */ }
  if (!res.ok) {
    const code = (payload && typeof payload === 'object' && 'error' in payload)
      ? String((payload as { error: unknown }).error)
      : 'request_failed';
    const detail = (payload && typeof payload === 'object' && 'detail' in payload && typeof (payload as { detail?: unknown }).detail === 'string')
      ? (payload as { detail: string }).detail
      : undefined;
    return { ok: false, code, status: res.status, detail };
  }
  return { ok: true, data: payload as T };
}

// Message-level actions
// ---------------------------------------------------------------------------
export function toggleReaction(messageId: string, emoji: string) {
  return post<{ message: unknown }>(`/api/messages/${encodeURIComponent(messageId)}/react`, { emoji });
}

export function replyToMessage(messageId: string, body: string) {
  return post<{ conversation: unknown; message: unknown }>(
    `/api/messages/${encodeURIComponent(messageId)}/reply`,
    { body },
  );
}

export function deleteMessage(messageId: string) {
  return del<{ message: unknown }>(`/api/messages/${encodeURIComponent(messageId)}`);
}

export function markConversationRead(conversationId: string) {
  return post<{ flipped: number }>(`/api/conversations/${encodeURIComponent(conversationId)}/read`);
}

// Moderation
// ---------------------------------------------------------------------------
export type AbuseReason = 'spam' | 'harassment' | 'inappropriate' | 'impersonation' | 'other';

export function submitReport(input: {
  subjectUserId: string;
  reason: AbuseReason;
  context: string;
  conversationId?: string | null;
}) {
  return post<{ report: { id: string } }>('/api/reports', input);
}

// Giphy — env-guarded. When GIPHY_API_KEY is not configured on the server
// the result is { ok: false, code: 'giphy_unconfigured', status: 503 }, which
// the picker UI translates into a documented fallback message.
// ---------------------------------------------------------------------------
export interface GiphyResult {
  id: string;
  title: string;
  url: string;
  width: number;
  height: number;
  previewUrl: string;
}

export function searchGiphy(q: string, opts: { limit?: number; rating?: 'g' | 'pg' | 'pg-13' | 'r' } = {}) {
  const params = new URLSearchParams();
  if (q) params.set('q', q);
  if (opts.limit) params.set('limit', String(opts.limit));
  if (opts.rating) params.set('rating', opts.rating);
  const qs = params.toString();
  return get<{ results: GiphyResult[]; q: string; rating: string; limit: number }>(
    `/api/giphy/search${qs ? `?${qs}` : ''}`,
  );
}
